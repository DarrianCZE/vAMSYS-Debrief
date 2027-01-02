<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

// Storage, queue, opening times, settings from the browser, setup code and login tickets.

use Debrief\Config\{Config, Defaults, Editor, Secret};
use Debrief\Queue\Queue;
use Debrief\Setup\{Checks, SetupCode};
use Debrief\Store\Store;
use Debrief\Web\{Logins, Opening, Session};

$lastFolder = static fn (): string => end($GLOBALS['folders']);

test('stored files never show or run anything, whatever is in them', function () use ($lastFolder): void {
    $store = temporaryStore();
    $nasty = ['text' => '<?php echo "RUN"; ?> ?> <script> */ \\ "quotes" čeština', 'number' => 1.0, 'list' => [1, null, true]];
    $store->write('example', $nasty);
    same(['format' => 1] + $nasty, $store->read('example'));
    // Run it like a web server would, in a PHP of its own.
    exec(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($lastFolder() . '/example.php'), $output);
    same([], $output);
    same(null, $store->read('missing'));
    foreach (['', '{"a":1}', '<?php echo 1; ?>{"a":1}', '<?php exit; ?>{broken', '<?php exit; ?>5'] as $damaged) {
        file_put_contents($lastFolder() . '/damaged.php', $damaged);
        same(null, $store->read('damaged'), $damaged);
    }
    foreach (['../outside', 'a/b', 'A', ''] as $name) {
        try {
            $store->write($name, []);
            yes(false, "wrote to $name");
        } catch (RuntimeException) {
        }
    }
});
test('a file that can\'t be written is reported, and the old one stays', function (): void {
    $store = new Store(sys_get_temp_dir() . '/debrief-nowhere-' . bin2hex(random_bytes(4)));
    yes(!$store->canWrite(), 'a missing folder');
    $failed = false;
    try {
        @$store->change('queue', static fn (?array $d): array => [['x' => 1], null]);
    } catch (RuntimeException) {
        $failed = true;
    }
    yes($failed, 'no exception');
});

$queue = static fn (Store $store, int $cost = 10, int $most = 200, int $reserve = 20): Queue => new Queue($store, $reserve, $cost, $most);
test('with room, everybody continues at once; then they wait in order', function () use ($queue): void {
    $q = $queue(temporaryStore());
    // 100 - 20 reserve = 80, so 8 visits of 10 requests fit.
    $places = array_map(static fn (): array => $q->join(1000), range(1, 11));
    same(array_fill(0, 8, 'admitted'), array_column(array_slice($places, 0, 8), 'status'));
    same([180, 0, 1, 2], [$places[0]['seconds'], $places[8]['ahead'], $places[9]['ahead'], $places[10]['ahead']]);
    yes($places[8]['next'] >= 4.5 && $places[8]['next'] <= 5.5, 'the first ask again after about 5 seconds');
    // Somebody in the middle leaves, and the order is kept.
    $q->leave($places[9]['ticket'], 1001);
    same(1, $q->check($places[10]['ticket'], 1001)['ahead']);
    // A visit ends: its place goes to the next one.
    $q->leave($places[0]['ticket'], 1002);
    same('admitted', $q->check($places[8]['ticket'], 1002)['status']);
    same(0, $q->check($places[10]['ticket'], 1002)['ahead']);
    same(11, count(array_unique(array_column($places, 'ticket'))));
});
test('a place is only for the time the data is made', function () use ($queue): void {
    $q = $queue(temporaryStore(), cost: 80); // one at a time
    $first = $q->join(1000)['ticket'];
    $second = $q->join(1000)['ticket'];
    same('pilot', $q->begin($first, 1001));
    same('waiting', $q->check($second, 1002)['status']);
    // The slides are ready. The first pilot may look at them for an hour, without a place.
    $q->leave($first, 1010);
    same('admitted', $q->check($second, 1010)['status']);
    same(1, $q->busy(1010));
});
test('tickets work once, and only when it is their turn', function () use ($queue): void {
    $q = $queue(temporaryStore(), cost: 80);
    $first = $q->join(1000)['ticket'];
    $waiting = $q->join(1000)['ticket'];
    same([null, null], [$q->begin($waiting, 1001), $q->begin(str_repeat('a', 40), 1001)]);
    same(['pilot', null], [$q->begin($first, 1001), $q->begin($first, 1001)]);
    same('gone', $q->check($first, 1001)['status']);
});
test('tickets expire: waiting after 2 minutes, admitted after 3, loading after 2', function () use ($queue): void {
    $store = temporaryStore();
    $q = $queue($store, cost: 80);
    $admitted = $q->join(1000)['ticket'];
    $waiting = $q->join(1000)['ticket'];
    $quiet = $q->join(1000)['ticket'];
    same('waiting', $q->check($waiting, 1119)['status'], 'one check a minute keeps the place');
    same('gone', $q->check($quiet, 1121)['status']);
    same('admitted', $q->check($admitted, 1179)['status']);
    same(null, $q->begin($admitted, 1180), 'the turn is over');
    same('admitted', $q->check($waiting, 1181)['status'], 'and goes to the next pilot');
    $q->begin($waiting, 1182);
    same([1, 0], [$q->busy(1301), $q->busy(1302)]);
});
test('a turn that nobody picks up goes on after 75 seconds, and the next pilot still gets the full time', function () use ($queue): void {
    $q = $queue(temporaryStore(), cost: 80);
    $first = $q->join(1000)['ticket'];
    $closed = $q->join(1000)['ticket'];
    $next = $q->join(1001)['ticket'];
    $q->check($closed, 1095); // its page is closed after this
    $q->leave($first, 1100);
    same('waiting', $q->check($next, 1101)['status'], 'the closed one is in front');
    same('waiting', $q->check($next, 1175)['status']);
    same(['admitted', 180], array_values(array_intersect_key($q->check($next, 1177), ['status' => 1, 'seconds' => 1])));
    same('gone', $q->check($closed, 1178)['status']);
    // A page in the background asks once a minute. It picks its turn up late, and has the full time from then on.
    $slow = $q->join(1180)['ticket'];
    $q->check($slow, 1240);
    $q->leave($next, 1245);
    $q->busy(1245);
    $q->check($q->join(1246)['ticket'], 1246);
    same(180, $q->check($slow, 1300)['seconds']);
    same(120, $q->check($slow, 1360)['seconds'], 'asking again adds no time');
});
test('a closed page gives up its place within seconds, and a reload keeps it', function () use ($queue): void {
    $q = $queue(temporaryStore(), cost: 80);
    $first = $q->join(1000)['ticket'];
    [$closed, $reloaded, $last] = array_map(static fn (): string => $q->join(1000)['ticket'], range(1, 3));
    $q->away($closed, 1010);
    $q->away($reloaded, 1010);
    same(1, $q->check($reloaded, 1013)['ahead'], 'back after a reload, still behind the other one');
    same(2, $q->check($last, 1029)['ahead']);
    same([0, 1], [$q->check($reloaded, 1031)['ahead'], $q->check($last, 1031)['ahead']]);
    // The same goes for somebody whose turn it is, but not for a visit that is loading.
    $q->away($first, 1040);
    same('admitted', $q->check($reloaded, 1061)['status']);
    $q->begin($reloaded, 1062);
    $q->away($reloaded, 1063);
    same('waiting', $q->check($last, 1090)['status']);
    $q->away(str_repeat('a', 40), 1090);
    same(2, $q->busy(1090), 'an unknown ticket changes nothing');
});
test('the queue follows what vAMSYS says about the limit', function () use ($queue): void {
    $q = $queue(temporaryStore());
    $q->report(25, 1000);
    same('waiting', $q->join(1001)['status'], '25 left minus 20 reserve is too little for 10');
    $ticket = $q->join(1002)['ticket'];
    $q->report(30, 1003);
    same('waiting', $q->check($ticket, 1004)['status'], 'the first one in line gets this turn');
    same([30, 100], [$q->remaining(1062), $q->remaining(1063)], 'old values stop counting after a minute');
    $strange = $queue(temporaryStore(), cost: 90);
    same('admitted', $strange->join(1000)['status'], 'a visit that never fits still gets a turn when nobody else is there');
    same('waiting', $strange->join(1000)['status']);
});
test('a full queue says so, and staff tests go ahead', function () use ($queue): void {
    $q = $queue(temporaryStore(), cost: 80, most: 2);
    $inside = $q->join(1000)['ticket'];
    $q->join(1000);
    $second = $q->join(1000)['ticket'];
    same('full', $q->join(1000)['status']);
    $test = $q->join(1001, true);
    same(['waiting', 0], [$test['status'], $test['ahead']]);
    same(2, $q->check($second, 1001)['ahead']);
    yes($q->isTest($test['ticket']) && !$q->isTest($second), 'kind');
    $q->leave($inside, 1002);
    same('admitted', $q->check($test['ticket'], 1002)['status']);
    same('test', $q->begin($test['ticket'], 1003));
});
test('the queue survives a damaged file, and never stores anything about pilots', function () use ($queue, $lastFolder): void {
    $q = $queue(temporaryStore());
    file_put_contents($lastFolder() . '/queue.php', 'rubbish');
    $ticket = $q->join(1000)['ticket'];
    yes(preg_match('/^[0-9a-f]{40}$/', $ticket) === 1, 'at least 128 random bits');
    $data = json_decode(explode('?>', (string) file_get_contents($lastFolder() . '/queue.php'))[1], true);
    same(['format', 'tickets', 'last'], array_keys($data));
    same(['seen', 'status', 'order', 'first'], array_keys($data['tickets'][$ticket]));
});
test('visitors at exactly the same time never get the same place, and never more than the limit', function () use ($lastFolder): void {
    temporaryStore();
    $folder = $lastFolder();
    $code = 'require ' . var_export(DEBRIEF_ROOT . '/src/bootstrap.php', true) . '; $q = new Debrief\\Queue\\Queue(new Debrief\\Store\\Store(' . var_export($folder, true) . '), 20, 10, 200); for ($i = 0; $i < 10; $i++) { $p = $q->join(1000); echo $p["ticket"], " ", $p["status"], "\n"; }';
    file_put_contents("$folder/join.php", "<?php $code");
    $all = array_map(static function () use ($folder): array {
        $process = proc_open([PHP_BINARY, "$folder/join.php"], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        return [$process, $pipes];
    }, range(1, 6));
    $lines = [];
    foreach ($all as [$process, $pipes]) {
        $lines = [...$lines, ...array_filter(explode("\n", (string) stream_get_contents($pipes[1])))];
        same('', stream_get_contents($pipes[2]));
        proc_close($process);
    }
    same([60, 60, 8], [count($lines), count(array_unique($lines)), count(array_filter($lines, static fn (string $line): bool => str_ends_with($line, 'admitted')))]);
});
test('the next check is after 5, 15 or 30 seconds', function () use ($queue): void {
    $q = $queue(temporaryStore(), cost: 80);
    $next = [];
    for ($i = 0; $i < 60; $i++) {
        $next[] = $q->join(1000)['next'] ?? null;
    }
    foreach ([1 => 5, 10 => 5, 11 => 15, 50 => 15, 51 => 30, 59 => 30] as $i => $seconds) {
        yes(abs($next[$i] - $seconds) <= $seconds * 0.1 + 0.1, "$i: $next[$i]");
    }
});

test('the opening times, in every time zone', function (): void {
    $store = temporaryStore();
    $at = static fn (string $time, string $zone = 'UTC'): string => Opening::read($store)->phase(new DateTimeImmutable($time), $zone);
    same('off', $at('2027-01-10T12:00:00Z'), 'without a file');
    $store->write('status', ['on' => false, 'opens' => '2027-01-05', 'closes' => '2027-01-31']);
    same('off', $at('2027-01-10T12:00:00Z'), 'off overrules the dates');
    $store->write('status', ['on' => true, 'opens' => '2027-01-05', 'closes' => '2027-01-31']);
    same(['before', 'open', 'open', 'after'], [$at('2027-01-04T23:59:59Z'), $at('2027-01-05T00:00:00Z'), $at('2027-01-31T23:59:59Z'), $at('2027-02-01T00:00:00Z')]);
    same(['open', 'before'], [$at('2027-01-04T11:00:00Z', 'Pacific/Tongatapu'), $at('2027-01-05T09:59:00Z', 'Pacific/Honolulu')]);
    foreach ([['on' => 1], ['on' => 'true'], ['opens' => '2027-01-05'], ['on' => true, 'opens' => 'soon']] as $i => $wrong) {
        $store->write('status', $wrong);
        same($i === 3 ? 'open' : 'off', $at('2027-01-10T12:00:00Z'));
    }
    $store->delete('status');
    same('off', $at('2027-01-10T12:00:00Z'), 'the emergency way');
});
test('dates are checked, and sensible ones are used if there are none', function (): void {
    $none = Opening::read(temporaryStore());
    $turned = static fn (string $today): array => [($o = $none->turn(true, $today))->opens, $o->closes];
    same(['2027-01-10', '2027-01-31'], $turned('2027-01-10'));
    same(['2027-02-10', '2027-03-12'], $turned('2027-02-10'));
    same(['2027-12-20', '2027-12-31'], $turned('2027-12-20'), 'never into the next year');
    foreach ([['2027-01-05', '2027-01-04'], ['2026-12-20', '2027-01-05'], ['2027-02-30', '2027-03-01'], ['', ''], [null, '2027-01-01'], [['x'], 5]] as [$opens, $closes]) {
        same(null, $none->dates($opens, $closes), json_encode([$opens, $closes]));
    }
    same('2027-01-05', $none->dates('2027-01-05', '2027-01-05')?->closes);
});

$base = ['va' => ['privacy_url' => 'https://example.com/privacy', 'timezone' => 'UTC'], 'vamsys' => ['pilot_client_id' => 42, 'redirect_uri' => 'https://debrief.example.com/'], 'staff' => [1001]];
$editor = static function (array $inFile = []) use ($base): array {
    $store = temporaryStore();
    $store->write('settings', $base);
    $config = Config::fromArray($base);
    $config->inFile = $inFile;
    return [$store, new Editor($store, $config)];
};
test('settings from the browser are checked as a whole, and nothing else is written', function () use ($editor): void {
    [$store, $edit] = $editor();
    same(null, $edit->save('more', ['queue.max_waiting' => 150], false, false));
    same(150, $store->read('settings')['queue']['max_waiting']);
    $before = $store->read('settings');
    foreach ([
        ['more', ['queue.max_waiting' => 900]], ['more', ['queue.max_waiting' => '150']], ['more', ['staff' => [5]]], ['nothing', []], ['activities', ['activities' => [['id' => 1]]]],
        ['slides', ['slides' => []]], ['titles', ['titles' => [['rule' => 'night', 'name' => null, 'percent' => 40]]]], ['messages', ['button' => ['label' => 'x', 'url' => 'javascript:alert(1)']]],
        ['texts', ['texts' => 'x']], ['texts', ['texts' => ['a' => 5]]], ['language', ['va.timezone' => 'Moon/Base']],
    ] as [$section, $values]) {
        same('wrong', $edit->save($section, $values, false, false), json_encode($values));
    }
    same($before, $store->read('settings'), 'nothing was changed');
});
test('protected settings need a setup code, and some can\'t change while Debrief is on', function () use ($editor, $base): void {
    [$store, $edit] = $editor();
    foreach (['vamsys.pilot_client_id' => 43, 'vamsys.redirect_uri' => 'https://evil.example/', 'va.privacy_url' => 'https://evil.example/', 'staff' => [1001, 6666], 'app.updates' => false] as $path => $value) {
        same('code', $edit->save('protected', [$path => $value], false, false), $path);
    }
    same('code', $edit->save('staff', ['staff' => [6666]], false, false));
    same('code', $edit->save('texts', ['texts' => ['consent.agree' => 'Ok']], false, false));
    same('on', $edit->save('texts', ['texts' => ['consent.agree' => 'Ok']], true, true));
    same('on', $edit->save('slides', ['slides' => ['welcome']], true, false));
    same('on', $edit->save('language', ['app.language' => 'de'], true, false));
    same('code', $edit->save('texts', ['texts' => ['list.and' => 'x']], false, false), 'it is part of the consent text, too');
    same('on', $edit->save('activities', ['activities' => [['id' => 5, 'name' => 'x']]], true, false));
    same('on', $edit->save('protected', ['va.privacy_url' => 'https://example.com/new'], true, true));
    same('wrong', $edit->save('protected', ['va.privacy_url' => ''], false, true), 'it is required');
    same(['format' => 1] + $base, $store->read('settings'), 'nothing was changed');
    same(null, $edit->save('protected', ['staff' => [1001, 1002]], true, true));
    same(null, $edit->save('texts', ['texts' => ['welcome.hello' => 'Hi', 'consent.agree' => 'Ok']], false, true));
    same(null, $edit->save('slides', ['slides' => Defaults::all()['slides'], 'slide_order' => ['welcome']], true, false), 'the same slides in another order of the list');
});
test('what config.php sets can\'t be changed in the browser, and unknown fields are kept', function () use ($editor): void {
    [$store, $edit] = $editor(['app.title', 'slides', 'texts.welcome.hello']);
    same('file', $edit->save('language', ['app.title' => 'Mine'], false, false));
    same('file', $edit->save('slides', ['slides' => ['welcome']], false, false));
    $store->write('settings', ['app' => ['from_the_future' => 5], 'future' => ['x' => 1]] + $store->read('settings'));
    same(null, $edit->save('language', ['app.weight' => 'lbs'], false, false));
    same([5, 'lbs', ['x' => 1]], [$store->read('settings')['app']['from_the_future'], $store->read('settings')['app']['weight'], $store->read('settings')['future']]);
});
test('the values of config.php win over those from the browser', function () use ($base): void {
    $file = (string) tempnam(sys_get_temp_dir(), 'cfg');
    file_put_contents($file, "<?php return ['app' => ['title' => 'From the file'], 'slides' => ['welcome'], 'texts' => ['a.b' => 'x']];");
    $config = Config::load($file, ['app' => ['title' => 'From the browser', 'weight' => 'lbs'], 'slides' => ['flights']] + $base);
    unlink($file);
    same(['From the file', 'lbs', ['welcome'], 42], [$config->values['app']['title'], $config->values['app']['weight'], $config->values['slides'], $config->values['vamsys']['pilot_client_id']]);
    same(['app.title', 'slides', 'texts.a.b'], $config->inFile);
    same([[], true], [$config->errors(), Config::fromArray([])->onlyMissing()]);
    yes(!Config::fromArray(['app' => ['weight' => 'stones']])->onlyMissing(), 'a mistake isn\'t just missing');
});

test('several visitors can check at the same time whether files can be saved', function () use ($lastFolder): void {
    temporaryStore();
    $folder = $lastFolder();
    // Each one is a PHP of its own, like on a real server, and says how often it was told "no".
    file_put_contents("$folder/check.php", '<?php require $argv[1]; $no = 0; for ($i = 0; $i < 100; $i++) { $no += (new Debrief\\Store\\Store($argv[2]))->canWrite() ? 0 : 1; } echo $no;');
    $runs = [];
    foreach (range(1, 4) as $i) {
        $runs[] = [proc_open([PHP_BINARY, "$folder/check.php", DEBRIEF_ROOT . '/src/bootstrap.php', $folder], [1 => ['pipe', 'w']], $pipes), $pipes[1]];
    }
    $answers = array_map(static function (array $run): string {
        $said = (string) stream_get_contents($run[1]);
        proc_close($run[0]);
        return $said;
    }, $runs);
    same(['0', '0', '0', '0'], $answers);
    same(["$folder/check.php"], glob("$folder/*"), 'nothing stays');
});
test('a file is private from the moment it exists, not only after it was written', function () use ($lastFolder): void {
    temporaryStore();
    $folder = $lastFolder();
    // Windows has no such rights. So this PHP writes down which ones would be taken away while a file is made.
    file_put_contents("$folder/check.php", '<?php namespace Debrief\\Store;
        function umask(?int $mask = null): int { static $now = 0022; $before = $now; $now = $mask ?? $now; return $before; }
        function file_put_contents(string $file, string $text): int|false { echo decoct(umask()), " "; return \\file_put_contents($file, $text); }
        require $argv[1]; $store = new Store($argv[2]); $store->write("secret", ["a" => 1]); echo decoct(umask()), " ";
        try { (new Store("$argv[2]/missing"))->write("secret", []); } catch (\\RuntimeException) { echo decoct(umask()); }');
    exec(escapeshellarg(PHP_BINARY) . ' -d display_errors=0 ' . escapeshellarg("$folder/check.php") . ' ' . escapeshellarg(DEBRIEF_ROOT . '/src/bootstrap.php') . ' ' . escapeshellarg($folder), $said);
    same('77 22 77 22', implode('', $said), 'while writing, afterwards, and the same when it fails');
});
test('the setup code: once, for a day, in any spelling, and nobody can lock the owner out', function (): void {
    $store = temporaryStore();
    $codes = new SetupCode($store);
    same('wrong', $codes->check('', 1000), 'before there is one');
    same(null, $store->read('setup-code'), 'a wrong code writes none: nobody has looked yet whether private files are closed');
    $codes->prepare(1000);
    $code = $store->read('setup-code')['setup_code'];
    yes(preg_match('/^([A-HJ-NP-Z2-9]{4}-){7}[A-HJ-NP-Z2-9]{4}$/', $code) === 1, $code);
    $codes->prepare(2000);
    same($code, $store->read('setup-code')['setup_code'], 'it stays while it is valid');
    for ($i = 0; $i < 30; $i++) {
        same('wrong', $codes->check("GUESS-$i", 2000));
    }
    same('many', $codes->check('GUESS', 2001));
    same('fine', $codes->check(strtolower(str_replace('-', ' ', $code)) . "\n", 2002), 'the right one still works');
    same('wrong', $codes->check($code, 2100), 'but only once');
    $codes->prepare(3000);
    $old = $store->read('setup-code')['setup_code'];
    same('expired', $codes->check($old, 3000 + 86401));
    same($old, $store->read('setup-code')['setup_code'], 'only a check of the private files brings a new one');
    $codes->prepare(3000 + 86401);
    yes($store->read('setup-code')['setup_code'] !== $old, 'a new one is written');
});
test('private files: our server looks itself, and otherwise the browser has to', function () use ($lastFolder): void {
    $store = temporaryStore();
    $folder = $lastFolder();
    $icon = [200, '', '<svg></svg>'];
    $check = static fn (Closure $answer): array => (new Checks($store, static fn (string $origin, string $path): ?array => str_ends_with($path, 'icon.svg') ? $answer($path, true) : $answer($path, false)))->privateFiles(1000, true);
    same(['fine', true], [$check(static fn (string $p, bool $known): array => $known ? $icon : [404, '', 'Not found'])['result'], (new Checks($store))->privateFilesFine(1001)]);
    $open = $check(static fn (string $p, bool $known): array => $known ? $icon : [200, '', (string) file_get_contents("$folder/" . basename($p))]);
    same(['open', false], [$open['result'], (new Checks($store))->privateFilesFine(1001)]);
    // No answer, or a firewall that turns every request of ours away
    foreach ([null, [466, '', 'Access Forbidden'], [403, '', ''], [200, '', 'Please wait']] as $blocked) {
        $asked = $check(static fn (): ?array => $blocked);
        same('ask', $asked['result']);
        same('fine', (new Checks($store))->browserSaw($asked['id'], '', 1000, true));
    }
    $asked = $check(static fn (): ?array => null);
    same('open', (new Checks($store))->browserSaw($asked['id'], (string) file_get_contents("$folder/probe-$asked[id].txt"), 1000, true));
    same('open', (new Checks($store))->browserSaw($asked['id'], '', 1000, true), 'an answer to a question that is over');
});
test('what a visitor finds out about private files never counts for the security check', function (): void {
    $store = temporaryStore();
    $checks = new Checks($store, static fn (string $origin, string $path): array => str_ends_with($path, 'icon.svg') ? [200, '', '<svg></svg>'] : [404, '', '']);
    same('fine', $checks->privateFiles(1000, false)['result']);
    same([true, false], [$checks->privateFilesFine(1001, false), $checks->privateFilesFine(1001)], 'good for a setup code, and for nothing else');
    $checks->privateFiles(1000, true);
    same(true, $checks->privateFilesFine(1001));
    $checks->browserSaw('x', '', 1001, false);
    $checks->browserSaw('x', '', 1001, true);
    same([true, true], [$checks->privateFilesFine(1002, false), $checks->privateFilesFine(1002)], 'an answer that nobody asked for changes nothing');
});
test('a stranger who keeps asking can\'t take the test file of an owner without a login away', function () use ($lastFolder): void {
    $store = temporaryStore();
    $folder = $lastFolder();
    $blocked = new Checks($store, static fn (): ?array => null);
    $files = static fn (): int => count(glob("$folder/probe-*") ?: []);
    $owner = $blocked->privateFiles(1000, false);
    for ($i = 0; $i < 200; $i++) {
        $blocked->browserSaw($blocked->privateFiles(1000 + $i, false)['id'], '', 1000 + $i, false);
    }
    same(['fine', true, 1], [$blocked->browserSaw($owner['id'], '', 1200, false), $blocked->privateFilesFine(1200, false), $files()]);
    // Everybody has at least five minutes to answer, and old files don't stay.
    $late = $blocked->privateFiles(1299, false);
    same($owner['id'], $late['id']);
    $next = $blocked->privateFiles(1300, false);
    yes($next['id'] !== $late['id'], 'a new one in time');
    same(['fine', 2], [$blocked->browserSaw($late['id'], '', 1598, false), $files()]);
    $blocked->privateFiles(1601, false);
    same('open', $blocked->browserSaw($late['id'], '', 1601, false), 'this one is gone');
    yes($files() <= 2, 'nobody can fill the disk');
    // If one was really open, the next look has another name, so that nothing between can answer from its memory.
    $open = $blocked->privateFiles(1602, false);
    same('open', $blocked->browserSaw($open['id'], (string) file_get_contents("$folder/probe-visitor-$open[id].txt"), 1602, false));
    yes($blocked->privateFiles(1603, false)['id'] !== $open['id'], 'the same name again');
    // While our server looks itself, others don't take its file away either.
    $busy = new Checks($store, static function (string $origin, string $path) use ($blocked, $folder): array {
        for ($i = 0; $i < 60; $i++) {
            $blocked->privateFiles(1604, false);
        }
        $file = "$folder/" . basename($path);
        return str_ends_with($path, 'icon.svg') ? [200, '', '<svg></svg>'] : (is_file($file) ? [200, '', (string) file_get_contents($file)] : [404, '', '']);
    });
    same('open', $busy->privateFiles(1604, false)['result']);
    // A damaged file is never used.
    array_map('unlink', glob("$folder/probe-*") ?: []);
    file_put_contents("$folder/probe-visitor-" . str_repeat('a', 16) . '.txt', 'Debrief test file');
    yes($blocked->privateFiles(time(), false)['id'] !== str_repeat('a', 16), 'without its text, an open file would look closed');
});
test('our server calls the address in the settings, and before there is one, only a plain one', function (): void {
    $before = $_SERVER;
    $asked = [];
    $get = static function (string $origin, string $path) use (&$asked): ?array {
        $asked[$origin] = true;
        return null;
    };
    try {
        foreach ([['evil.example', 'https://debrief.example.com'], ['evil.example:22', 'https://debrief.example.com'], ['debrief.example.com', ''], ['debrief.example.com:22', '']] as [$host, $own]) {
            $_SERVER = ['HTTP_HOST' => $host, 'HTTPS' => 'on'] + $before;
            same('ask', (new Checks(temporaryStore(), $get, $own))->privateFiles(1000, false)['result']);
            $all[] = array_keys($asked);
            $asked = [];
        }
    } finally {
        $_SERVER = $before;
    }
    same([['https://debrief.example.com'], ['https://debrief.example.com'], ['https://debrief.example.com'], []], $all);
});
test('the owner can open the setup code, and it stays private wherever that is possible', function (): void {
    same([0600, 0644, 0644], [Store::ownerMode(1000, 1000), Store::ownerMode(33, 1000), Store::ownerMode(false, false)]);
});
test('login tickets work once, for 10 minutes, and only for their own purpose', function (): void {
    $logins = new Logins(temporaryStore());
    $staff = $logins->ticket('staff', 1000);
    $test = $logins->ticket('test', 1000);
    yes(!$logins->accept($staff, 'test', 1001) && !$logins->accept($test, 'staff', 1001) && !$logins->accept($staff, 'setup', 1001), 'another purpose');
    yes($logins->accept($test, 'test', 1002, keep: true) && $logins->accept($test, 'test', 1003) && !$logins->accept($test, 'test', 1004), 'once');
    yes(!$logins->accept($staff, 'staff', 1600), 'after 10 minutes');
    foreach ([null, '', [], 'x', str_repeat('0', 48)] as $wrong) {
        yes(!$logins->accept($wrong, 'staff', 1001), json_encode($wrong));
    }
    $other = new Logins(temporaryStore());
    $tickets = array_map(static fn (): ?string => $other->ticket('staff', 1000), range(1, 12));
    same(10, count(array_filter($tickets)), 'not more than 10 a minute');
    yes($other->ticket('staff', 1061) !== null, 'a minute later');
});
test('sessions end after 30 minutes, on sign-out, and when the staff list changes', function () use ($lastFolder): void {
    $store = temporaryStore();
    $session = Session::start($store, 'staff', 1000, 'list-a');
    $text = (string) file_get_contents($lastFolder() . '/sessions.php');
    $id = (new ReflectionProperty($session, 'id'))->getValue($session);
    yes(!str_contains($text, $id) && str_contains($text, hash('sha256', $id)), 'only a hash is saved');
    $_COOKIE['debrief_staff'] = $_COOKIE['debrief_setup'] = $_COOKIE['debrief_recover'] = $id;
    $now = static fn (int $time, string $people = 'list-a', string $kind = 'staff'): bool => Session::current($store, $kind, $time, $people) !== null;
    same([true, false, false, false, false], [$now(2799), $now(2800), $now(1001, 'list-b'), $now(1001, 'list-a', 'setup'), $now(1001, 'list-a', 'recover')]);
    yes(!$session->protectedOpen(1001) && Session::start($store, 'staff', 1000, 'list-a', true)->protectedOpen(2799), 'protected settings');
    $session->end(1001);
    yes(!$now(1002), 'signed out');
    $first = Session::start($store, 'setup', 1000);
    Session::start($store, 'setup', 1001);
    $_COOKIE['debrief_setup'] = (new ReflectionProperty($first, 'id'))->getValue($first);
    yes(Session::current($store, 'setup', 1002) === null, 'two people can\'t set up at once');
    $_COOKIE = [];
});
test('the secret can be used and removed, and its status never contains it', function () use ($base): void {
    $store = temporaryStore();
    $secret = new Secret($store, Config::fromArray($base));
    same([['client' => null, 'saved' => null], null], [$secret->status(), $secret->reveal()]);
    $secret->save(57, 'SECRET-VALUE', '2027-01-05');
    same(['client' => 57, 'saved' => '2027-01-05'], $secret->status());
    same([57, 'SECRET-VALUE'], $secret->reveal());
    $secret->remove();
    same([['client' => 57, 'saved' => null], null], [$secret->status(), $secret->reveal()]);
    $file = new Secret($store, Config::fromArray(['vamsys' => ['ops_client_id' => 7, 'ops_client_secret' => 'FILE-VALUE'] + $base['vamsys']] + $base));
    same([['client' => 7, 'saved' => 'file'], [7, 'FILE-VALUE']], [$file->status(), $file->reveal()]);
});
