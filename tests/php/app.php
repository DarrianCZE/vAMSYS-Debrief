<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

use Debrief\Config\{Config, Defaults, Editor};
use Debrief\Consent\ConsentText;
use Debrief\Demo\{DemoPilots, DemoStory};
use Debrief\Slides\{Comparisons, Need, Order, Registry, SlideContext};
use Debrief\Stats\{Names, YearStats};
use Debrief\Text\Texts;
use Debrief\Tools\PrivacyTexts;
use Debrief\Web\{Calendar, ConsolePage, Page};

require_once DEBRIEF_ROOT . '/tools/PrivacyTexts.php';

$valid = ['va' => ['privacy_url' => 'https://example.com/privacy'], 'vamsys' => ['pilot_client_id' => 42, 'redirect_uri' => 'https://debrief.example.com/']];
$demo = Config::fromArray(DemoPilots::settings())->values;
$registry = Registry::standard();
$story = static fn (string $pilot, array $settings = []): array => array_column(DemoStory::build($pilot, 2026, $settings + $demo, $registry)['slides'], 'data', 'id');

test('a minimal configuration is valid and gets the defaults', function () use ($valid): void {
    $config = Config::fromArray($valid);
    same([], $config->errors());
    same(200, $config->values['queue']['max_waiting']);
    same(Defaults::all()['slides'], $config->values['slides']);
});
test('"Everyone else" is always the last title rule, also in config.php', function () use ($valid): void {
    $last = ['rule' => 'all_rounder', 'name' => null];
    $night = ['rule' => 'night', 'name' => null, 'percent' => 40];
    $errors = static fn (array $titles): array => Config::fromArray(['titles' => $titles] + $valid)->errors();
    same([], $errors([$night, $last]));
    same([], $errors([$last]));
    same([], $errors([$night, ['name' => 'Captain of Everything'] + $last]));
    foreach ([[], [$night], [$last, $night], [$last, $night, $last], ['x']] as $titles) {
        yes(str_contains(implode(' ', $errors($titles)), 'all_rounder') || $titles === ['x'] && $errors($titles) !== [], json_encode($titles));
    }
});
test('the demo has a pilot for each of the 20 titles, and the other slides say the same', function () use ($story): void {
    $rules = array_column(Defaults::all()['titles'], 'rule');
    same(array_map(static fn (string $rule): string => "title-$rule", $rules), array_keys(DemoPilots::forTitles()));
    foreach ([2025, 2026, 2028] as $year) {
        foreach ($rules as $rule) {
            $data = DemoPilots::get("title-$rule", $year);
            $s = new YearStats($data['pireps'], $year, $data['names'], new DateTimeZone('UTC'), Defaults::all());
            same($rule, $s->title()['rule'] ?? null, (string) $year);
        }
    }
    foreach ($rules as $rule) {
        $slides = $story("title-$rule");
        same($slides['title'], $slides['summary']['title'], $rule);
        if ($rule === 'globetrotter') {
            same((int) floor($slides['distance']['laps']), $slides['title']['count']);
        } elseif ($rule === 'streak') {
            same($slides['records']['run'], $slides['title']['count']);
        } elseif ($rule === 'one_month') {
            same($slides['month']['month'], $slides['title']['month']);
        } elseif ($rule === 'frequent') {
            same($slides['flights']['flights'], $slides['title']['count']);
        }
    }
    same(null, DemoPilots::get('title-nothing', 2026));
});
test('every limit of every title rule is checked, also in config.php', function () use ($valid): void {
    $standard = array_column(Defaults::all()['titles'], null, 'rule');
    $errors = static fn (array $title): array => Config::fromArray(['titles' => [$title, $standard['all_rounder']]] + $valid)->errors();
    $ranges = ['percent' => [1, 100], 'minutes' => [1, 2000], 'under' => [2, 2000], 'flights' => [1, 2000], 'per_day' => [2, 20], 'days' => [2, 366], 'laps' => [1, 100], 'types' => [2, 50], 'fpm' => [-500, -10], 'landings' => [1, 2000]];
    $seen = [];
    foreach ($standard as $rule => $title) {
        if ($rule === 'all_rounder') {
            continue;
        }
        same([], $errors($title), $rule);
        foreach (array_diff_key($title, ['rule' => 1, 'name' => 1]) as $limit => $value) {
            [$least, $most] = $ranges[$limit];
            $seen[$limit] = true;
            // Both times of Medium-Haul must fit together, which has its own test.
            $other = ['medium_haul.minutes' => ['under' => 2000], 'medium_haul.under' => ['minutes' => 1]]["$rule.$limit"] ?? [];
            if ("$rule.$limit" !== 'medium_haul.minutes') {
                same([], $errors([$limit => $most] + $other + $title), "$rule.$limit, largest");
            }
            same([], $errors([$limit => $least] + $other + $title), "$rule.$limit, smallest");
            foreach ([$least - 1, $most + 1, 0, null, (string) $value, $value + 0.5, [], true] as $wrong) {
                yes($errors([$limit => $wrong] + $other + $title) !== [], "$rule.$limit: " . json_encode($wrong));
            }
            $without = $title;
            unset($without[$limit]);
            yes($errors($without) !== [], "$rule without $limit");
        }
    }
    same([], array_diff_key($ranges, $seen));
    same([], $errors(['fpm' => 150] + $standard['soft_landing']), 'the landing rate can be written without the minus');
    yes($errors(['fpm' => 501] + $standard['soft_landing']) !== [], '501');
    same([], $errors(['minutes' => 359] + $standard['medium_haul']));
    foreach ([360, 361] as $minutes) {
        yes(str_contains(implode($errors(['minutes' => $minutes] + $standard['medium_haul'])), 'titles.medium_haul.minutes'), 'the first time must be lower than the second');
    }
});
test('a saved list of titles stays as it is, and without one the new standard applies', function () use ($valid): void {
    $seven = [
        ['rule' => 'long_haul', 'name' => null, 'percent' => 30, 'minutes' => 360], ['rule' => 'night', 'name' => 'Owl', 'percent' => 40], ['rule' => 'weekend', 'name' => null, 'percent' => 60],
        ['rule' => 'explorer', 'name' => null, 'percent' => 60, 'flights' => 10], ['rule' => 'specialist', 'name' => null, 'percent' => 80], ['rule' => 'short_haul', 'name' => null, 'percent' => 70, 'minutes' => 90], ['rule' => 'all_rounder', 'name' => null],
    ];
    $config = Config::load('nowhere.php', ['titles' => $seven] + $valid);
    same([[], $seven], [$config->errors(), $config->values['titles']]);
    same(20, count(Config::load('nowhere.php', $valid)->values['titles']));
    // What the page gets is the same list, so saving the landing limit beside it doesn't change it either.
    $page = ConsolePage::settings($config->values, [], 2026);
    same($seven, $page['settings']['titles']);
    same(20, count($page['standardTitles']));
    $store = temporaryStore();
    $store->write('settings', $valid);
    $config = Config::load('nowhere.php', $valid);
    $sent = json_decode(json_encode(ConsolePage::settings($config->values, [], 2026)['settings']), true);
    same(null, (new Editor($store, $config))->save('titles', ['titles' => $sent['titles'], 'stats.landing_above_fpm' => -50], false, false));
    same(false, isset($store->read('settings')['titles']), 'the standard list is not written down when only the landing limit changes');
});
test('landing rates without a minus in config.php are shown with one, and don\'t stop the console from saving the rest', function () use ($valid): void {
    $titles = Defaults::all()['titles'];
    $at = array_search('soft_landing', array_column($titles, 'rule'), true);
    $titles[$at]['fpm'] = 120;
    $config = Config::fromArray(['titles' => $titles, 'stats' => ['landing_above_fpm' => 60]] + $valid);
    same([-120, -60], [$config->values['titles'][$at]['fpm'], $config->values['stats']['landing_above_fpm']]);
    foreach ([['titles', 'stats.landing_above_fpm', -70], ['stats.landing_above_fpm', 'titles', [['rule' => 'all_rounder', 'name' => 'Ace']]]] as [$inFile, $path, $value]) {
        $config->inFile = [$inFile];
        $sent = json_decode(json_encode(ConsolePage::settings($config->values, [], 2026)['settings']), true);
        $store = temporaryStore();
        $store->write('settings', $valid);
        same(null, (new Editor($store, $config))->save('titles', [$path => $value] + ['titles' => $sent['titles'], 'stats.landing_above_fpm' => $sent['stats']['landing_above_fpm']], false, false), "$inFile is in the file");
    }
});
test('slides that are off keep their place', function () use ($registry): void {
    $place = static fn (array $active, array $saved = []): array => Order::complete($active, $saved, $registry->ids());
    $all = $place(Defaults::all()['slides']);
    same(21, count($all));
    same(['distance', 'passengers', 'cargo', 'airports'], array_slice($all, 2, 4), 'passengers and cargo after distance');
    same(['title', 'networks', 'badges', 'thanks'], array_slice($all, 16, 4), 'networks and badges after the title');
    same($all, $place(Defaults::all()['slides'], $all), 'a saved order stays');
    $moved = ['badges', ...array_diff($all, ['badges'])];
    same($moved, $place(Defaults::all()['slides'], array_values($moved)));
    same(['summary', 'welcome'], array_values(array_intersect($place(['summary', 'welcome'], $all), ['summary', 'welcome'])), 'what pilots see always wins');
    same(21, count($place([])));
    same(21, count($place(['welcome', 'gone'], ['gone', 'welcome', 'welcome'])), 'unknown and repeated slides');
});
test('comparisons with the airline are there for every VA, and off by default', function () use ($registry, $valid): void {
    same(['landing', 'airline', 'title'], array_slice(Order::complete([], [], $registry->ids()), 14, 3), 'right after the smoothest landing');
    same(['summary', 'landing', 'airline'], array_slice(Order::complete(['summary', 'landing'], ['summary', 'landing'], ['summary', 'landing', 'airline']), 0, 3), 'also in a list that staff have changed');
    same([false, true], [in_array('airline', Defaults::all()['slides'], true), in_array('airline', $registry->ids(), true)]);
    same(false, Comparisons::areIn($registry->needs(Defaults::all()['slides'])), 'an update changes neither the consent text nor what is loaded');
    $page = ConsolePage::settings(Config::fromArray($valid)->values, [], 2026);
    same(false, in_array('airline', $page['settings']['slides'], true));
    same(true, in_array('airline', $page['settings']['slide_order'], true), 'staff can switch it on');
    yes(isset($page['texts']['airline.heading'], $page['texts']['flights.compare'], $page['texts']['consent.compare'], $page['texts']['consent.compare.time']), 'and change its texts');
    $story = array_column($page['story']['slides'], 'data', 'id');
    yes($story['airline'] !== null && $story['flights']['longer'] !== null, 'the live preview has both, with made-up figures');
});
test('other slides compare the pilot with the airline only while the slide "You and the airline" is on', function () use ($demo): void {
    $registry = Registry::standard();
    $lines = ['flights' => 'longer', 'distance' => 'one_in', 'passengers' => 'more', 'cargo' => 'more', 'longest' => 'times'];
    $facts = static function (array $slides) use ($demo, $registry, $lines): array {
        $data = array_column(DemoStory::build('alex', 2026, ['slides' => $slides] + $demo, $registry)['slides'], 'data', 'id');
        return array_map(static fn (string $id, string $fact): bool => $data[$id][$fact] !== null, array_keys($lines), $lines);
    };
    $slides = array_keys($lines);
    same(array_fill(0, 5, false), $facts($slides));
    same(array_fill(0, 5, true), $facts([...$slides, 'airline']));
    same(array_fill(0, 5, true), $facts(['airline', ...$slides]), 'wherever it stands');
    same(false, Comparisons::areIn($registry->needs($slides)), 'so the consent text doesn\'t name a comparison');
    same([Need::AirlineTime, Need::AirlineDistance, Need::AirlinePassengers, Need::AirlineCargo, Need::AirlineTotals], array_values(array_filter($registry->needs([...$slides, 'airline']), static fn (Need $need): bool => Comparisons::areIn([$need]))));
});
test('a slide gets the airline\'s totals only if the consent text says so', function () use ($demo): void {
    $folder = sys_get_temp_dir() . '/debrief-slides-' . bin2hex(random_bytes(6));
    $make = static function (string $id, string $needs) use ($folder): void {
        mkdir("$folder/$id", recursive: true);
        file_put_contents("$folder/$id/Slide.php", "<?php use Debrief\\Slides\\{Need, Slide, SlideContext}; use Debrief\\Stats\\YearStats; return new class implements Slide { public function needs(): array { return [$needs]; } public function data(YearStats \$stats, SlideContext \$context): ?array { return ['knows' => \$context->airline !== null]; } };");
    };
    $make('honest', 'Need::Pireps, Need::AirlineTotals');
    $make('silent', 'Need::Pireps');
    try {
        $slides = DemoStory::build('alex', 2026, ['slides' => ['honest', 'silent']] + $demo, new Registry([$folder]))['slides'];
        same(['honest' => ['knows' => true], 'silent' => ['knows' => false]], array_column($slides, 'data', 'id'));
    } finally {
        array_map(unlink(...), glob("$folder/*/Slide.php"));
        array_map(rmdir(...), [...glob("$folder/*"), $folder]);
    }
});
test('the consent text mentions the comparison only while its slide is on', function (): void {
    $sentence = 'It also compares your flights and average landing rate with the totals of the whole airline.';
    $build = static fn (array $needs, array $own = []): ConsentText => ConsentText::build(Texts::load('en', $own), $needs, 'Example Virtual', 2026, 'https://example.com/privacy');
    [$without, $with] = [$build([Need::Pireps]), $build([Need::Pireps, Need::AirlineTotals])];
    same("{$without->paragraphs[0]} $sentence", $with->paragraphs[0], 'right after the first sentence');
    same(array_slice($without->paragraphs, 1), array_slice($with->paragraphs, 1));
    yes($without->version !== $with->version, 'pilots must agree again');
    yes(!str_contains(implode(' ', $build([Need::Pireps, Need::Bookings, Need::Activities, Need::Badges])->paragraphs), 'compares'), 'not for other slides');
    $compares = static fn (Need ...$needs): string => strstr($build([Need::Pireps, ...$needs])->paragraphs[0], 'It also compares') ?: '';
    same('It also compares your flight time with the totals of the whole airline.', $compares(Need::AirlineTime));
    same('It also compares your flights, flight time, distance and average landing rate with the totals of the whole airline.', $compares(Need::AirlineTotals, Need::AirlineDistance, Need::AirlineTime), 'as approved by the owner');
    same('It also compares your flights, flight time, distance, passengers, cargo and average landing rate with the totals of the whole airline.', $compares(Need::AirlineCargo, Need::AirlinePassengers, Need::AirlineTotals, Need::AirlineDistance, Need::AirlineTime));
    // VAs who don't use the slide keep the version their pilots know.
    same($without->version, $build([Need::Pireps], ['consent.compare' => 'x'])->version);
});
test('the consent text names everything the slide with all activities loads', function () use ($registry): void {
    $build = static fn (array $needs): string => ConsentText::build(Texts::load('en'), $needs, 'Example Virtual', 2026, 'https://example.com/privacy')->paragraphs[0];
    yes(str_contains($build([Need::Pireps, Need::Participation]), 'your first name, flights, activity progress, activity registrations and personal rosters from vAMSYS'), $build([Need::Pireps, Need::Participation]));
    same(1, substr_count($build([Need::Activities, Need::Participation]), 'activity progress'), 'named once');
    yes(!str_contains($build([Need::Activities]), 'personal rosters'), 'only with that slide');
    same(['activities', 'participation', 'month'], array_slice(Order::complete([], [], $registry->ids()), 9, 3));
    $page = ConsolePage::settings(Config::fromArray(['app' => ['demo' => true]])->values, [], 2026);
    yes(isset($page['texts']['participation.heading'], $page['texts']['consent.data.registrations'], $page['texts']['consent.data.rosters']), 'staff can change the texts');
    yes(!in_array('participation', $page['settings']['slides'] ?? Config::fromArray([])->values['slides'], true), 'off by default');
});
test('the comparison says "average" and never ranks anybody', function (): void {
    $texts = Texts::load('en')->all();
    foreach (['airline.landings', 'flights.compare', 'passengers.compare', 'cargo.compare'] as $key) {
        yes(str_contains($texts[$key], 'average'), $texts[$key]);
    }
    foreach (preg_grep('/^airline\.(landings|share)$|^(?!consent).*\.compare$/', array_keys($texts)) as $key) {
        yes(str_contains(implode(' ', (array) $texts[$key]), '{va_name}'), "$key names the VA");
    }
    same(['one', 'other'], array_keys($texts['airline.share']));
    foreach ($texts as $key => $text) {
        yes(preg_match('/better than|top \d|\{percent\} of (all )?(the )?(other )?pilots|percentile|\brank/i', implode(' ', (array) $text)) === 0, $key);
    }
});
test('the name of the airline is in the title of the tab', function (): void {
    same('Your 2026 Debrief – Example Virtual', Page::title('Your {year} Debrief', 2026, 'Example Virtual'));
    same('EXAMPLE VIRTUAL 2026', Page::title('EXAMPLE VIRTUAL {year}', 2026, 'Example Virtual'), 'not twice');
    same('Example Virtual: 2026', Page::title('{va_name}: {year}', 2026, 'Example Virtual'), 'staff can choose the place');
    same('Your 2026 Debrief', Page::title('Your {year} Debrief', 2026, ''), 'before the airline has a name');
    same('Example Virtual', Page::title(' ', 2026, 'Example Virtual'));
});
test('a text with a plural can be replaced, with both forms', function () use ($valid): void {
    $errors = static fn (mixed $text): array => Config::fromArray(['texts' => ['flights.hours' => $text]] + $valid)->errors();
    same([], $errors(['one' => 'hour', 'other' => 'hours']));
    foreach ([['one' => 'hour'], ['hour', 'hours'], ['one' => 1, 'other' => 'hours'], 5, null] as $wrong) {
        yes($errors($wrong) !== [], json_encode($wrong));
    }
    // The text "map.look" is gone since zooming came. A VA's own version of it is no mistake, and changes nothing.
    same([], Config::fromArray(['texts' => ['map.look' => 'Spin me']] + $valid)->errors());
    $own = Texts::load('en', ['map.look' => 'Spin me']);
    same(['Drag to look around, pinch to zoom', 'Drag to look around, scroll to zoom'], [$own->get('map.look.pinch'), $own->get('map.look.scroll')]);
    same('hours aloft', Texts::load('en', ['flights.hours' => ['one' => 'hour aloft', 'other' => 'hours aloft']])->get('flights.hours'));
    same([], Config::fromArray(['thanks' => ['message' => str_repeat('ž', 400)]] + $valid)->errors());
    yes(Config::fromArray(['thanks' => ['message' => str_repeat('ž', 401)]] + $valid)->errors() !== [], '401 characters');
});
test('required settings are needed, except in demo mode', function (): void {
    same(3, count(Config::fromArray([])->errors()));
    same([], Config::fromArray(['app' => ['demo' => true]])->errors());
});
test('wrong settings give a clear error and never show the value', function () use ($valid): void {
    foreach ([
        ['va', 'privacy_url', 'http://secret-value.example'], ['va', 'privacy_url', 'javascript:secret-value'], ['va', 'timezone', 'secret-value'], ['app', 'language', 'secret-value'], ['app', 'distance', 'secret-value'],
        ['app', 'demo', 'secret-value'], ['vamsys', 'pilot_client_id', 'secret-value'], ['vamsys', 'ops_client_secret', 'secret-value'], ['vamsys', 'rate_reserve', -1],
        ['queue', 'max_waiting', 0], ['stats', 'statuses', []], ['stats', 'landing_above_fpm', -501], ['stats', 'landing_above_fpm', 501], ['stats', 'landing_above_fpm', 'secret-value'], ['stats', 'unknown', 'secret-value'], ['button', 'url', 'secret-value'],
    ] as [$section, $key, $value]) {
        $errors = Config::fromArray(array_replace_recursive($valid, [$section => [$key => $value]]))->errors();
        yes($errors !== [], "$section.$key");
        yes(!str_contains(implode(' ', $errors), 'secret-value'), "$section.$key shows the value");
    }
    foreach (['staff' => ['name'], 'slides' => [], 'titles' => [['rule' => 'night']], 'activities' => [['id' => 'x', 'name' => 'y']], 'texts' => [1 => 'x'], 'nonsense' => [], 'va' => 'x'] as $section => $value) {
        yes(Config::fromArray([$section => $value] + $valid)->errors() !== [], $section);
    }
    yes(Config::fromArray(['slides' => ['welcome', 'welcome']] + $valid)->errors() !== [], 'a slide twice');
    yes(Config::fromArray(['activities' => array_fill(0, 11, ['id' => 1, 'name' => 'x'])] + $valid)->errors() !== [], '11 activities');
});
test('the landing limit can be written with or without a minus', function () use ($valid): void {
    foreach ([-500, -50, 0, 50, 500] as $limit) {
        same([], Config::fromArray(['stats' => ['landing_above_fpm' => $limit]] + $valid)->errors());
    }
});
test('a missing or broken file is no crash', function (): void {
    same(null, Config::load(__DIR__ . '/missing.php'));
    foreach (["<?php\nreturn [", "<?php\nreturn 5;", 'no php', "<?php\nthrow new Exception('x');"] as $content) {
        $file = (string) tempnam(sys_get_temp_dir(), 'cfg');
        file_put_contents($file, $content);
        ob_start();
        $errors = Config::load($file)?->errors();
        ob_end_clean();
        unlink($file);
        same(1, count($errors ?? []), $content);
    }
});
test('the year shown follows the time zone of the VA', function (): void {
    $year = static fn (string $time, string $zone): int => Calendar::yearShown(new DateTimeImmutable($time), $zone);
    same(2025, $year('2026-12-31T23:59:59Z', 'UTC'));
    same(2026, $year('2027-01-01T00:00:00Z', 'UTC'));
    same(2026, $year('2026-12-31T11:00:00Z', 'Pacific/Auckland'), 'UTC+13');
    same(2025, $year('2027-01-01T09:59:59Z', 'Pacific/Honolulu'), 'UTC-10');
});
test('every slide works, and knows its needs', function () use ($registry, $story): void {
    same(21, count($registry->ids()));
    foreach ($registry->ids() as $id) {
        yes(is_file(DEBRIEF_ROOT . "/public/assets/slides/$id.js"), "$id has no drawing");
    }
    same([], array_diff($registry->ids(), array_keys($story('alex', ['slides' => $registry->ids()]))));
    same(null, $registry->get('../welcome'));
    same(null, $registry->get('missing'));
});
test('the default slides need no bookings and no badges', function () use ($registry): void {
    $needs = $registry->needs(Defaults::all()['slides']);
    yes(!in_array(Need::Bookings, $needs, true) && !in_array(Need::Badges, $needs, true), 'too much data');
    yes(in_array(Need::Bookings, $registry->needs(['passengers']), true), 'passengers need bookings');
});
test('pilots with few flights get a short story', function () use ($story): void {
    same(['welcome', 'flights', 'distance', 'map', 'longest', 'thanks', 'summary'], array_keys($story('sam')));
    same([], $story('kim'));
    yes(!isset($story('robin')['landing']), 'no landing data, no landing slide');
});
test('without airline data, slides are skipped or show less', function () use ($story): void {
    $slides = $story('jo');
    yes(!isset($slides['guess']) && !isset($slides['aircraft']), 'aircraft slides');
    same([null, []], [$slides['airports']['base'], $slides['airports']['top']]);
    same([null, null], [$slides['longest']['from'], $slides['landing']['airport']]);
    same(null, $slides['summary']['aircraft']);
});
test('an aircraft is only an "office", and a month only the busiest, with at least 2 flights', function () use ($registry, $demo): void {
    $alex = DemoPilots::get('alex', 2026);
    $flight = (static fn (array $all): array => array_values(array_filter($all, static fn (array $p): bool => $p['status'] === 'accepted' && $p['type'] === 'scheduled' && $p['deleted_at'] === null && str_starts_with((string) $p['departure_time'], '2026') && $p['flight_time'] !== null && $p['departure_id'] !== null && $p['arrival_id'] !== null))[0])($alex['pireps']);
    // One aircraft of each type
    $ids = [];
    foreach (array_unique(array_filter(array_column($alex['pireps'], 'aircraft_id'))) as $id) {
        $ids[$alex['names']->fleet($id) ?? 0] ??= $id;
    }
    [$a, $b, $c] = array_values($ids);
    $slides = static function (array $flights, int $coverage = 90) use ($registry, $demo, $alex, $flight): array {
        $demo['stats']['min_coverage'] = $coverage;
        $pireps = array_map(static fn (array $f, int $i): array => ['id' => 5000 + $i, 'aircraft_id' => $f[0], 'departure_time' => "2026-$f[1]T10:00:00+00:00", 'arrival_time' => "2026-$f[1]T12:00:00+00:00"] + $flight, $flights, array_keys($flights));
        $stats = new YearStats($pireps, 2026, $alex['names'], new DateTimeZone('UTC'), $demo, [], [], []);
        $story = Debrief\Slides\Story::build($registry, ['aircraft', 'month', 'summary'], $stats, new SlideContext('Alex', 2026, $demo, $alex['names'], static fn (array $items): array => $items));
        return array_column($story, 'id');
    };
    same(['summary'], $slides([[$a, '01-05'], [$b, '03-05'], [$c, '05-05']]), 'every type and every month once');
    same(['aircraft', 'summary'], $slides([[$a, '01-05'], [$a, '03-05'], [$c, '05-05']]), 'one type twice');
    same(['month', 'summary'], $slides([[$a, '01-05'], [$b, '01-09'], [$c, '05-05']]), 'two flights in one month');
    same(['aircraft', 'month', 'summary'], $slides([[$a, '01-05'], [$a, '01-09'], [$a, '05-05']]), 'only one type');
    same(['month', 'summary'], $slides([[null, '01-05'], [null, '01-09'], [null, '05-05']], 0), 'no known type, and no limit for the coverage');
});
test('the guess has the right answer, and no tie', function () use ($story): void {
    $slides = $story('alex');
    same(['A20N', 'A20N', 'A20N'], [$slides['aircraft']['types'][0]['name'], $slides['guess']['options'][$slides['guess']['answer']], $slides['summary']['aircraft']], 'all three agree');
});
test('there is a finished privacy policy text for every combination of slides that load something', function () use ($registry): void {
    $read = static fn (string $file): string => str_replace("\r\n", "\n", (string) file_get_contents(DEBRIEF_ROOT . "/docs/$file"));
    $files = PrivacyTexts::files();
    $there = array_map('basename', glob(DEBRIEF_ROOT . '/docs/privacy-policy/*') ?: []);
    sort($there);
    $names = array_keys($files);
    sort($names);
    same([33, $names], [count($files), $there], 'run "php tools/privacy-texts.php"');
    foreach ($files as $name => $content) {
        same($content, $read("privacy-policy/$name"), "$name is out of date, run \"php tools/privacy-texts.php\"");
    }
    // Every slide of the app, alone: its text has exactly the point that belongs to what it loads.
    $points = ['Activities' => 'Activities', 'Participation' => 'All activities', 'Bookings' => 'Bookings', 'Badges' => 'Badges', 'AirlineTotals' => 'Comparison'];
    $guide = $read('PRIVACY-POLICY.md');
    $titles = ['activities' => 'Activities', 'participation' => 'All activities', 'passengers' => 'Passengers', 'cargo' => 'Cargo', 'badges' => 'Badges', 'airline' => 'You and the airline'];
    foreach ($registry->ids() as $id) {
        $needs = $registry->get($id)->needs();
        $parts = array_values(array_filter(array_map(PrivacyTexts::part(...), $needs)));
        $expected = array_values(array_intersect_key($points, array_flip(array_column($needs, 'name'))));
        same($expected, array_values(array_intersect(array_column(PrivacyTexts::points($parts), 0), $points)), $id);
        if ($parts !== []) {
            yes(isset($titles[$id]) && str_contains(implode(', ', array_intersect_key(PrivacyTexts::PARTS, array_flip($parts))), $titles[$id]), "the overview doesn't name the slide $id");
            yes(str_contains($guide, "**$titles[$id]"), "the slide $id is missing in docs/PRIVACY-POLICY.md");
        }
    }
    // Nothing may be left out because somebody forgot a new kind of data.
    array_map(PrivacyTexts::part(...), Need::cases());
    $all = PrivacyTexts::points(array_keys(PrivacyTexts::PARTS));
    foreach (['from vAMSYS' => 'the source, Article 14(2)(f)', 'you can object at any time' => 'Article 21(4)', 'complain to a data protection authority' => 'Article 13(2)(d)', 'Art. 6(1)(a) GDPR' => 'the lawful basis', 'Withdrawing your consent' => 'Article 7(3)'] as $needed => $why) {
        yes(str_contains($files['standard.md'], $needed), $why);
    }
    yes(str_contains($all[0][1], 'first name') && str_contains($all[0][1], 'flights (PIREPs)'), 'what every visit loads');
    same([16, 11], [count($all), count(PrivacyTexts::points([]))]);
    preg_match_all('/\[[^\]]+\]/', implode(' ', array_column($all, 1)), $open);
    foreach ($open[0] as $bracket) {
        yes(str_contains($files['standard.md'], "- `$bracket`: "), "nobody says what $bracket is");
    }
    yes(!preg_match('/[<>&]/', json_encode($all, JSON_UNESCAPED_UNICODE)), 'the HTML version would break');
});
test('no thank-you message, no slide; no button, no button', function () use ($story): void {
    $slides = $story('alex', ['thanks' => ['message' => ' ', 'signed' => 'x'], 'button' => ['label' => 'x', 'url' => '']]);
    yes(!isset($slides['thanks']), 'thanks');
    same(null, $slides['summary']['button']);
});
test('the browser gets finished numbers, no flight list and no IDs', function () use ($registry, $demo): void {
    $json = json_encode(DemoStory::build('alex', 2026, ['slides' => $registry->ids()] + $demo, $registry));
    foreach (['booking_id', 'aircraft_id', 'departure_time', '900001', 'pirep'] as $raw) {
        yes(!str_contains($json, $raw), $raw);
    }
    yes(strlen($json) < 6000, 'suspiciously large');
});
test('the consent text lists exactly the data in use', function () use ($registry): void {
    $texts = Texts::load('en');
    $build = static fn (array $slides, string $va = 'Example Virtual', bool $staff = false): ConsentText => ConsentText::build($texts, $registry->needs($slides), $va, 2026, 'https://example.com/privacy', $staff);
    $all = static fn (ConsentText $c): string => implode(' ', $c->paragraphs);
    $default = $build(Defaults::all()['slides']);
    yes(str_contains($all($default), 'will load your first name, flights and activity progress from vAMSYS'), $all($default));
    yes(!str_contains($all($default), 'bookings') && !str_contains($all($default), 'badges'), 'too much');
    yes(str_contains($all($build(['flights'])), 'your first name and flights from'), 'only flights');
    yes(str_contains($all($build(['passengers', 'badges'])), 'flights, bookings and pilot profile and badges'), $all($build(['passengers', 'badges'])));
    yes(str_contains($all($build(['flights'], staff: true)), 'you are staff'), 'staff');
    same(64, strlen($default->version));
    yes($default->version !== $build(['flights'])->version && $default->version !== $build(Defaults::all()['slides'], 'Other VA')->version, 'the version must change with the text');
});
test('texts can be replaced and fall back to English', function (): void {
    same('Hi Alex', Texts::load('en', ['welcome.heading' => 'Hi {first_name}'])->get('welcome.heading', ['first_name' => 'Alex']));
    same('Agree and continue', Texts::load('xx')->get('consent.agree'));
    same('Agree and continue', Texts::load('../../custom/config')->get('consent.agree'));
});
test('HTML in any value stays text', function (): void {
    same('&lt;script&gt;&quot;&apos;', Page::e('<script>"\''));
    yes(!str_contains(Page::json('</script><script>alert(1)</script>'), '<'), 'JSON in the page');
});
test('the map is skipped when it would be wrong', function () use ($registry): void {
    $place = static fn (int $id, ?float $lat = 50.0): array => ['icao' => "XX$id", 'iata' => null, 'name' => "N$id", 'lat' => $lat, 'lon' => (float) $id];
    $map = static function (array $pairs, array $airports) use ($registry): ?array {
        $pireps = [];
        foreach ($pairs as $i => [$from, $to]) {
            $pireps[] = ['id' => $i + 1, 'departure_id' => $from, 'arrival_id' => $to, 'departure_time' => '2026-05-05T10:00:00Z', 'flight_time' => 60, 'status' => 'accepted', 'type' => 'scheduled'];
        }
        $names = new Names($airports);
        $settings = Defaults::all();
        $stats = new YearStats($pireps, 2026, $names, new DateTimeZone('UTC'), $settings);
        return $registry->get('map')->data($stats, new SlideContext('Alex', 2026, $settings, $names, static fn (array $x): array => $x));
    };
    $all = [1 => $place(1), 2 => $place(2), 3 => $place(3)];
    $one = $map([[2, 1]], $all);
    same([['XX1', 'XX2'], [[0, 1, 1]], 1], [array_column($one['airports'], 'code'), $one['routes'], $one['number']]);
    same(null, $map([[1, 2]], []), 'no airline data');
    same(null, $map([[1, 1]], $all), 'one airport');
    $flights = [...array_fill(0, 9, [1, 2]), [1, 3]];
    same([2, 1], [$map($flights, [3 => $place(3, null)] + $all)['number'], count($map($flights, [3 => $place(3, null)] + $all)['routes'])], 'exactly 90%: shown, and the missing route still counts');
    same(null, $map([...$flights, [1, 3]], [3 => $place(3, null)] + $all), 'just below the limit');
    same(null, $map($flights, [1 => $place(1, null)] + $all), 'no position for the main base');
    yes(!preg_match('/2026|"N\d|minutes|day/', json_encode($map($flights, $all))), 'only codes, positions and counts');
});
test('aircraft names always come from the VA\'s own fleets, in the guess too', function () use ($registry): void {
    $settings = Defaults::all();
    $fleets = [1 => ['name' => 'Zeppelin NT', 'code' => 'ZEPP'], 2 => ['name' => 'Flying Boat', 'code' => 'BOAT'], 3 => ['name' => 'Never Flown', 'code' => 'NONE']];
    $names = new Names([], $fleets, [10 => ['fleet_id' => 1, 'registration' => 'EX-AAA'], 20 => ['fleet_id' => 2, 'registration' => 'EX-BBB'], 30 => ['fleet_id' => 3, 'registration' => 'EX-CCC']]);
    $pireps = array_map(static fn (int $i): array => ['id' => $i, 'aircraft_id' => $i < 4 ? 10 : 20, 'departure_id' => 1, 'arrival_id' => 2, 'departure_time' => '2026-05-05T10:00:00Z', 'flight_time' => 60, 'status' => 'accepted'], range(1, 5));
    $stats = new YearStats($pireps, 2026, $names, new DateTimeZone('UTC'), $settings);
    $context = new SlideContext('Alex', 2026, $settings, $names, static fn (array $x): array => $x);
    same(['ZEPP', 'BOAT'], $registry->get('guess')->data($stats, $context)['options'], 'only types the pilot flew, as ICAO codes');
    same(['ZEPP', 'BOAT'], array_column($registry->get('aircraft')->data($stats, $context)['types'], 'name'));
    // Without codes, two fleets are still two types, and are shown by their names.
    $fleets[1]['code'] = $fleets[2]['code'] = '';
    $names = new Names([], $fleets, [10 => ['fleet_id' => 1, 'registration' => 'EX-AAA'], 20 => ['fleet_id' => 2, 'registration' => 'EX-BBB']]);
    $data = $registry->get('guess')->data(new YearStats($pireps, 2026, $names, new DateTimeZone('UTC'), $settings), $context);
    same([['Zeppelin NT', 'Flying Boat'], 0, 3], [$data['options'], $data['answer'], $data['count']]);
    foreach (['lang/en.php', 'slides/guess/Slide.php', 'slides/aircraft/Slide.php', 'public/assets/slides/guess.js', 'public/assets/slides/aircraft.js'] as $file) {
        yes(!preg_match('/A3\d0|A2\d0|7\d7-|Boeing|Airbus/', (string) file_get_contents(DEBRIEF_ROOT . "/$file")), "$file contains a fixed aircraft name");
    }
});
