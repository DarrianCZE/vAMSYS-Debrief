<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

// Loading a pilot's year and the airline data, against made-up answers. Never the real vAMSYS.

use Debrief\Demo\DemoPilots;
use Debrief\Names\{ActivitiesFile, Download, FiguresFile, NamesFile};
use Debrief\Slides\Need;
use Debrief\Stats\AirlineYear;
use Debrief\Vamsys\{Client, Failure, PilotApi, Request, Response};
use Debrief\Visit\Loader;

require_once dirname(__DIR__) . '/FakeHttp.php';

/** Pages of a list. The cursor is the number of the first entry. */
$pages = static fn (array $list, int $most = 100): Closure => static function (Request $r) use ($list, $most): array {
    $size = min($most, (int) $r->query['page[size]']);
    $from = (int) ($r->query['page[cursor]'] ?? 0);
    return ['data' => array_slice($list, $from, $size), 'meta' => ['next_cursor' => $from + $size < count($list) ? (string) ($from + $size) : null]];
};
$flight = static fn (int $id, ?string $created, array $more = []): array => $more + ['id' => $id, 'created_at' => $created, 'booking_id' => $id + 5000];
$user = ['data' => ['first_name' => ' Alex ', 'last_name' => 'SURNAME', 'email' => 'EMAIL', 'pilot' => ['id' => 1001]]];
$token = ['access_token' => 'TOKEN', 'refresh_token' => 'REFRESH'];

/** @return array{array<string, mixed>|string, FakeHttp} what was loaded, or the reason why not */
$load = static function (array $answers, array $needs = [], array|Closure $activities = [], ?array $staff = null, int $remaining = 90, ?Closure $stop = null) use ($user, $token): array {
    $http = new FakeHttp($answers + ['/oauth/token' => $token, '/user' => $user, '/pireps' => ['data' => []]], $remaining);
    $client = new Client($http, Loader::REQUESTS, microtime(true) + 60, $stop ?? static fn (): ?string => null, static function (): void {});
    try {
        $api = new PilotApi($client);
        $api->signIn(42, 'https://debrief.example.com/', 'CODE', 'VERIFIER');
        return [(new Loader($client, $api, $needs, $activities instanceof Closure ? $activities : static fn (): array => ['featured' => $activities, 'all' => []], 2026, 20))->load($staff, static function (): void {}), $http];
    } catch (Failure $failure) {
        return [$failure->reason, $http];
    }
};

test('a visit keeps the first name only, and loads nothing extra', function () use ($load): void {
    [$data, $http] = $load([]);
    same(['first_name' => 'Alex', 'pireps' => [], 'bookings' => [], 'progress' => [], 'answers' => [], 'registered' => null, 'rosters' => [], 'badges' => []], $data);
    yes(!str_contains(serialize($data), 'SURNAME') && !str_contains(serialize($data), 'EMAIL') && !str_contains(serialize($data), 'REFRESH'), 'something else was kept');
    same(['/oauth/token', '/api/v3/pilot/user', '/api/v3/pilot/pireps'], array_map(static fn (Request $r): string => $r->path, $http->asked));
    same(['page[size]' => 100, 'sort' => '-id'], $http->asked[2]->query);
});
test('flights are loaded page by page, until two days before the year', function () use ($load, $pages, $flight): void {
    $list = [$flight(900, '2027-01-03T10:00:00Z'), $flight(899, null), ...array_map(static fn (int $i): array => $flight(898 - $i, '2026-05-01T00:00:00+02:00'), range(0, 247)), $flight(600, '2025-12-30T00:00:01Z'), $flight(599, '2025-12-29T23:59:59Z'), $flight(598, '2026-06-01T00:00:00Z')];
    foreach ([100 => 3, 15 => 17] as $size => $requests) {
        [$data, $http] = $load(['/pireps' => $pages($list, $size)]);
        same([900, 600, 251], [$data['pireps'][0]['id'], end($data['pireps'])['id'], count($data['pireps'])], "pages of $size");
        same($requests, $http->count('/pireps'));
    }
    same(1, $load(['/pireps' => $pages([])])[1]->count('/pireps'));
});
test('never a part as the whole: too many flights, or the same page again and again', function () use ($load, $pages, $flight): void {
    $many = array_map(static fn (int $i): array => $flight(99999 - $i, '2026-05-01T00:00:00Z'), range(0, 6500));
    [$reason, $http] = $load(['/pireps' => $pages($many)]);
    same(['too_many', true], [$reason, count($http->asked) <= 60]);
    same('error', $load(['/pireps' => ['data' => [$flight(1, '2026-05-01T00:00:00Z')], 'meta' => ['next_cursor' => 'again']]])[0]);
    same('busy', $load(['/pireps' => static fn (Request $r): mixed => isset($r->query['page[cursor]']) ? new Response(429, FakeHttp::json(), '{}') : ['data' => [$flight(1, null)], 'meta' => ['next_cursor' => 'x']]])[0]);
});
test('bookings are loaded only for their slides, and only as far as needed', function () use ($load, $pages, $flight): void {
    $flights = array_map(static fn (int $i): array => $flight(900 - $i, '2026-05-01T00:00:00Z'), range(0, 149));
    $bookings = array_map(static fn (int $id): array => ['id' => $id, 'passengers' => 1], range(6400, 5000, -1));
    same([0, []], [($r = $load(['/pireps' => $pages($flights), '/bookings' => $pages($bookings)]))[1]->count('/bookings'), $r[0]['bookings']]);
    [$data, $http] = $load(['/pireps' => $pages($flights), '/bookings' => $pages($bookings)], [Need::Bookings]);
    same([150, 7], [count($data['bookings']), $http->count('/bookings')], 'from 6400 down to 5751');
    same('completed', end($http->asked)->query['filter[status]']);
    same([], $load(['/pireps' => $pages($flights), '/bookings' => new Response(500)], [Need::Bookings])[0]['bookings'], 'a mistake there leaves the slides out');
    same(0, $load(['/pireps' => $pages($flights), '/bookings' => $pages($bookings)], [Need::Bookings], remaining: 15)[1]->count('/bookings'), 'few requests left');
});
test('activities: 404 is normal, and anything unclear leaves the slide out', function () use ($load): void {
    $done = ['data' => ['status' => 'completed', 'created_at' => '2026-05-01T00:00:00Z']];
    [$data, $http] = $load(['/activities/1/progress' => $done], [Need::Activities], [1, 2]);
    same([1 => $done['data']], $data['progress']);
    same(5, count($http->asked));
    same(null, $load(['/activities/1/progress' => $done, '/activities/2/progress' => new Response(500)], [Need::Activities], [1, 2])[0]['progress'], 'one that is missing would make the number wrong');
    same([], $load(['/activities/1/progress' => $done], [], [1, 2])[0]['progress'], 'the slide is off');
    [$data, $http] = $load(['/activities/1/progress' => $done], [Need::Activities], [1, 2], remaining: 21);
    same([3, null], [count($http->asked), $data['progress']], 'few requests left: extras are skipped');
});
test('only the questions that the flights leave open are asked, each once', function () use ($load, $flight): void {
    $done = ['data' => ['status' => 'completed', 'created_at' => '2026-05-01T00:00:00Z']];
    $seen = null;
    $plan = static function (array $pireps, ?array $registered) use (&$seen): array {
        $seen = [count($pireps), $registered];
        return ['featured' => [1, 2], 'all' => [2, 3, 4]];
    };
    $answers = ['/pireps' => ['data' => [$flight(900, '2026-05-01T00:00:00Z')]], '/activities/registrations' => ['data' => [['id' => 9, 'activity_id' => 3, 'created_at' => 'x'], ['id' => 8, 'activity_id' => 'x']]], '/rosters/personal' => ['data' => [['id' => 5, 'details' => [], 'created_at' => '2026-04-01T00:00:00Z']]],
        '/activities/1/progress' => $done, '/activities/2/progress' => $done, '/activities/4/progress' => new Response(500)];
    [$data, $http] = $load($answers, [Need::Activities, Need::Participation], $plan);
    same([1, [3]], $seen, 'the questions depend on the flights and the registrations');
    same([[1, 2], [2, 3], null], [array_keys($data['progress']), array_keys($data['answers']), $data['answers'][3]], 'no progress is an answer, and an error is none');
    same([1, 1, 1, 1], array_map($http->count(...), ['/activities/2/progress', '/activities/4/progress', '/activities/registrations', '/rosters/personal']));
    same([5], array_column($data['rosters'], 'id'));
    // Nothing of it without the slides.
    [$data, $http] = $load($answers, [], $plan);
    same([3, null, [], []], [count($http->asked), $data['registered'], $data['rosters'], $data['answers']]);
    [$data] = $load(['/activities/registrations' => new Response(500), '/rosters/personal' => new Response(500)] + $answers, [Need::Participation], $plan);
    same([null, []], [$data['registered'], $data['rosters']], 'the other numbers can still be shown');
    same('stopped', $load($answers, [Need::Participation], $plan, stop: (static function (): Closure { $n = 0; return static function () use (&$n): ?string { return ++$n > 2 ? 'stopped' : null; }; })())[0], 'turned off before the questions');
});
test('personal rosters are loaded until the year before', function () use ($load, $pages): void {
    $made = static fn (int $id, string $day): array => ['id' => $id, 'details' => [], 'created_at' => "{$day}T00:00:00Z"];
    $list = [...array_map(static fn (int $i): array => $made(999 - $i, '2026-05-01'), range(0, 149)), ...array_map(static fn (int $i): array => $made(800 - $i, '2025-05-01'), range(0, 299))];
    [$data, $http] = $load(['/rosters/personal' => $pages($list)], [Need::Participation]);
    same([150, 2], [count($data['rosters']), $http->count('/rosters/personal')]);
});
test('every strange answer ends with a friendly reason', function () use ($load, $token): void {
    $json = static fn (int $status, mixed $data): Response => new Response($status, FakeHttp::json(), json_encode($data));
    foreach ([
        ['/oauth/token', $json(400, ['error' => 'invalid_grant']), 'expired'], ['/oauth/token', $json(400, ['error' => 'invalid_client']), 'client'], ['/oauth/token', $json(429, []), 'busy'],
        ['/oauth/token', $json(200, ['access_token' => "a\r\nX: y"]), 'error'], ['/oauth/token', $json(200, []), 'error'], ['/oauth/token', new Response(0), 'error'],
        ['/user', $json(403, ['error' => ['code' => 'no_pilot']]), 'no_pilot'], ['/user', $json(403, ['message' => 'account_banned']), 'banned'], ['/user', $json(401, ['error' => 'account_banned']), 'banned'],
        ['/user', $json(401, []), 'error'], ['/user', $json(429, []), 'busy'], ['/user', $json(500, []), 'error'], ['/user', new Response(200, ['content-type' => 'text/html'], '<html>'), 'error'],
        ['/user', new Response(200, FakeHttp::json(), '{broken'), 'error'], ['/user', $json(200, ['data' => [1, 2]]), 'error'], ['/user', $json(302, []), 'error'],
        ['/pireps', $json(200, ['data' => 'x']), 'error'], ['/pireps', $json(500, []), 'error'], ['/pireps', new Response(0), 'error'],
    ] as [$path, $answer, $reason]) {
        same($reason, $load([$path => $answer])[0], "$path $answer->status $answer->body");
    }
    same([], $load(['/pireps' => ['data' => ['x', 5, null], 'extra' => ['y']]])[0]['pireps'], 'unknown parts are ignored');
});
test('a visit stops before its next call when Debrief is turned off', function () use ($load, $pages, $flight): void {
    $calls = 0;
    $list = array_map(static fn (int $i): array => $flight(900 - $i, '2026-05-01T00:00:00Z'), range(0, 299));
    [$reason, $http] = $load(['/pireps' => $pages($list)], stop: static function () use (&$calls): ?string {
        return ++$calls > 2 ? 'stopped' : null;
    });
    same(['stopped', 1], [$reason, $http->count('/pireps')]);
    same(['stopped', 0], [($r = $load([], stop: static fn (): string => 'stopped'))[0], count($r[1]->asked)]);
});
test('a staff test checks the person before any flight is loaded', function () use ($load): void {
    same(['Alex', 1], [($r = $load([], staff: [1001]))[0]['first_name'], $r[1]->count('/pireps')]);
    foreach ([[1002], []] as $staff) {
        [$reason, $http] = $load([], staff: $staff);
        same(['not_staff', 0], [$reason, $http->count('/pireps')]);
    }
    same('not_staff', $load(['/user' => ['data' => ['first_name' => 'Alex']]], staff: [1001])[0], 'without a pilot ID');
});

$airline = static function () use ($pages): array {
    $names = DemoPilots::names();
    $own = static fn (string $property): array => (new ReflectionProperty($names, $property))->getValue($names);
    $answers = ['/oauth/token' => ['access_token' => 'OPS']];
    $answers['/airports'] = $pages(array_map(static fn (array $a, int $id): array => ['id' => $id, 'icao' => $a['icao'], 'iata' => $a['iata'], 'name' => $a['name'], 'latitude' => $a['lat'], 'longitude' => $a['lon'], 'phone' => 'EXTRA'], $own('airports'), array_keys($own('airports'))), 5);
    $answers['/fleet'] = $pages(array_map(static fn (array $f, int $id): array => ['id' => $id, 'extra' => 'EXTRA'] + $f, $own('fleets'), array_keys($own('fleets'))));
    foreach (array_keys($own('fleets')) as $fleet) {
        $planes = array_filter($own('aircraft'), static fn (array $a): bool => $a['fleet_id'] === $fleet);
        $answers["/fleet/$fleet/aircraft"] = $pages(array_map(static fn (array $a, int $id): array => ['id' => $id, 'pilot' => 'EXTRA'] + $a, $planes, array_keys($planes)));
    }
    return $answers;
};
$step = static fn (Debrief\Store\Store $store, FakeHttp $http): array => (new Download($store, 20, new FakePictures()))->step(Download::client($http, static function (): void {}), 7, 'SECRET', '2027-01-05', 2026);
test('the airline data: complete lists, only the fields we need, read-only', function () use ($airline, $step): void {
    $store = temporaryStore();
    $http = new FakeHttp($airline());
    same(['done' => true], $step($store, $http));
    $names = NamesFile::read($store);
    same([['code' => 'QEX', 'name' => 'Example Central International'], 'EX-NTA', ['code' => 'A20N', 'name' => 'A320neo'], true], [$names->airport(501), $names->registration(601), $names->type(601), $names->hasPositions()]);
    same([12, 12, '2027-01-05', null], array_values(array_intersect_key(NamesFile::status($store), ['airports' => 1, 'aircraft' => 1, 'downloaded' => 1, 'state' => 1])));
    yes(!str_contains(serialize($store->read('names')), 'EXTRA'), 'other fields were kept');
    same('ops:read', $http->asked[0]->form['scope']);
    foreach ($http->asked as $request) {
        yes($request->path === '/oauth/token' || preg_match('~^/api/v3/operations/(airports|fleet|fleet/\d+/aircraft|statistics/(airline|general)|activities/[a-z-]+)$~', $request->path) === 1, $request->path);
    }
    same(null, $store->read('names-download'));
});
test('a download continues after an interruption, and the old file stays until then', function () use ($airline, $step): void {
    $store = temporaryStore();
    $store->write('names', ['downloaded' => '2026-02-02', 'airports' => [999 => ['icao' => 'XOLD', 'iata' => null, 'name' => 'Closed Airport', 'lat' => 1, 'lon' => 1]], 'fleets' => [], 'aircraft' => [888 => ['fleet_id' => 1, 'registration' => 'EX-OLD']]]);
    $answers = $airline();
    $broken = new FakeHttp(['/fleet/3/aircraft' => new Response(500)] + $answers);
    $reason = '';
    try {
        $step($store, $broken);
    } catch (Failure $failure) {
        $reason = $failure->reason;
    }
    same(['silent', '2026-02-02'], [$reason, $store->read('names')['downloaded']]);
    $slow = new FakeHttp($answers, remaining: 15); // less than the reserve
    $answer = $step($store, $slow);
    same([false, 20, 1], [$answer['done'], $answer['wait'], count($slow->asked)], 'it waits instead of using up the limit');
    same('stopped', NamesFile::status($store)['state']);
    while (!$step($store, $fast = new FakeHttp($answers))['done']) {
    }
    yes($fast->asked[0]->path === '/oauth/token', 'every step gets its own token');
    $names = NamesFile::read($store);
    same(['XOLD', 'EX-OLD', 'EX-TEX'], [$names->airport(999)['code'], $names->registration(888), $names->registration(612)], 'entries vAMSYS no longer returns stay');
    yes(!str_contains(serialize($store->read('names')), 'OPS'), 'a token was saved');
});
test('a refused secret stops at once, and a test never claims too much', function () use ($airline, $step): void {
    $json = static fn (int $status): Response => new Response($status, FakeHttp::json(), '{"error":"invalid_scope"}');
    $result = static fn (array $answers): string => Download::test(Download::client(new FakeHttp($answers + $airline()), static function (): void {}), 7, 'SECRET');
    same(['fine', 'refused', 'refused', 'silent', 'silent', 'silent'], [$result([]), $result(['/oauth/token' => $json(400)]), $result(['/airports' => $json(403)]), $result(['/airports' => $json(500)]), $result(['/oauth/token' => new Response(0)]), $result(['/oauth/token' => $json(429)])]);
    $http = new FakeHttp(['/oauth/token' => $json(400)] + $airline());
    try {
        $step(temporaryStore(), $http);
        yes(false, 'it went on');
    } catch (Failure $failure) {
        same(['refused', 1], [$failure->reason, count($http->asked)], 'never another scope');
    }
});
test('a names file from before the map still works', function (): void {
    $store = temporaryStore();
    $store->write('names', ['downloaded' => '2026-02-02', 'airports' => [1 => ['icao' => 'XAAA', 'iata' => null, 'name' => 'Old'], 2 => 'x', 'a' => []], 'fleets' => 'x', 'aircraft' => [3 => ['fleet_id' => '1']]]);
    same(['code' => 'XAAA', 'name' => 'Old'], NamesFile::read($store)->airport(1));
    same('positions', NamesFile::status($store)['state']);
    same(null, NamesFile::status(temporaryStore())['downloaded']);
});

$totals = static fn (array $pireps = [], array $period = [], array $pilots = []): array => [
    '/statistics/airline' => ['data' => ['period' => $period + ['from' => '2026-01-01', 'to' => '2026-12-31'], 'pireps' => $pireps + ['accepted' => 9120, 'rejected' => 31, 'total' => 9151, 'averageLandingRate' => -201.5, 'averageLandingG' => 'EXTRA'], 'points' => ['total' => 'EXTRA'], 'flightTime' => ['seconds' => 3600, 'formatted' => 'EXTRA'], 'transport' => ['distanceFlown' => 900, 'passengers' => 80, 'cargo' => 700, 'fuelUsed' => 51515]]],
    '/statistics/general' => ['data' => ['period' => ['from' => '2010-01-01', 'to' => '2027-01-05'], 'pilots' => $pilots + ['current' => 77, 'registrations' => 4321, 'deletions' => 4244], 'pireps' => ['accepted' => 99999]]],
];
$figures = static function (array $answers) use ($airline, $step): array {
    $store = temporaryStore();
    $http = new FakeHttp($answers + $airline());
    $answer = $step($store, $http);
    // After "too many requests", it waits and tries again a few times.
    for ($try = 1; !$answer['done'] && $try < 10; $try++) {
        same(20, $answer['wait']);
        $answer = $step($store, $http);
    }
    return [$answer, FiguresFile::read($store, 2026), $store, $http];
};
test('the totals of the airline come with the download: 2 more requests, and only the fields we need', function () use ($figures, $totals, $airline, $step): void {
    [$answer, $year, $store, $http] = $figures($totals());
    same(['done' => true], $answer);
    same([2026, 9120, -201.5, true], [$year->year, $year->accepted, $year->landingRate, $year->enoughPilots]);
    $saved = $store->read('airline');
    same([3600, 900, 80, 700], [$year->seconds, $year->distance, $year->passengers, $year->cargo]);
    same(['format', 'year', 'accepted', 'landing_rate', 'enough_pilots', 'seconds', 'distance', 'passengers', 'cargo', 'downloaded'], array_keys($saved));
    yes(preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/', $saved['downloaded']) === 1, 'the time of the download');
    yes(!preg_match('/EXTRA|51515|77|4321|4244|99999|9151|OPS/', preg_replace('/"downloaded.*/', '', json_encode($saved))), 'something else was kept');
    same([1, 1], [$http->count('/statistics/airline'), $http->count('/statistics/general')]);
    $asked = array_values(array_filter($http->asked, static fn (Request $r): bool => str_contains($r->path, '/statistics/')));
    same([['from' => '2026-01-01', 'to' => '2026-12-31'], []], array_column($asked, 'query'), 'the whole year');
    // Everything else is as before: one token, 3 pages of airports, one of fleets, and 4 fleets.
    same(9 + 2 + 7, count($http->asked), 'and one page of each kind of activity');
    yes(!str_contains(json_encode($store->read('names')), '9120'), 'they have their own file');
});
test('strange and empty totals are left out, and files from before the lines ask for a new download', function () use ($totals): void {
    $json = static fn (array $body): Response => new Response(200, FakeHttp::json(), json_encode($body));
    $answers = static function (array $more) use ($totals, $json): array {
        [$airline, $general] = array_values($totals());
        return ['airline' => $json(['data' => $more + $airline['data']]), 'general' => $json($general)];
    };
    $of = static fn (?AirlineYear $year): array => [$year->seconds, $year->distance, $year->passengers, $year->cargo];
    same([null, null, null, 700], $of(FiguresFile::fromAnswers(2026, $answers(['flightTime' => 'x', 'transport' => ['distanceFlown' => '900', 'passengers' => 0, 'cargo' => 700]]))));
    $store = temporaryStore();
    // What versions 0.10.0 to 0.11.0 saved.
    $store->write('airline', ['year' => 2026, 'accepted' => 9120, 'landing_rate' => -201.5, 'enough_pilots' => true, 'downloaded' => '2027-01-05T10:00:00Z']);
    same([true, 9120, [null, null, null, null]], [FiguresFile::isMissing($store, 2026), FiguresFile::read($store, 2026)->accepted, $of(FiguresFile::read($store, 2026))], 'still good for the slide');
    FiguresFile::write($store, FiguresFile::fromAnswers(2026, $answers([])), '2027-01-05T10:00:00Z');
    same([false, [3600, 900, 80, 700]], [FiguresFile::isMissing($store, 2026), $of(FiguresFile::read($store, 2026))]);
    FiguresFile::write($store, FiguresFile::fromAnswers(2026, $answers(['flightTime' => null, 'transport' => null])), '2027-01-05T10:00:00Z');
    same(false, FiguresFile::isMissing($store, 2026), 'if vAMSYS has none, another download would change nothing');
});
test('20 pilots are enough, and the number itself is never saved', function () use ($figures, $totals): void {
    foreach ([[20, true], [19, false], [0, false]] as [$pilots, $enough]) {
        [, $year, $store] = $figures($totals(pilots: ['current' => $pilots]));
        same($enough, $year->enoughPilots, (string) $pilots);
        yes(!in_array($pilots, $store->read('airline'), true), 'the number was saved');
    }
});
test('totals of another or an unclear period are not used', function () use ($figures, $totals): void {
    foreach ([['from' => '2026-01-01T00:00:00+00:00', 'to' => '2026-12-31T23:59:59+00:00'], ['from' => '2026-01-01T00:00:00.000000Z', 'to' => '2026-12-31T23:59:59.999999Z']] as $fine) {
        yes($figures($totals(period: $fine))[1] !== null, json_encode($fine));
    }
    foreach ([['from' => '2025-01-01', 'to' => '2025-12-31'], ['to' => '2026-12-30'], ['to' => '2027-01-01'], ['from' => '2026-01-02'], ['to' => '2026-12-31T00:00:00+00:00'], ['from' => '2026-01-01T12:00:00Z'], ['to' => '2026-12-31T23:59:59+02:00'],
        ['from' => '2026-01-01T00:00:00+01:00'], ['from' => null], ['to' => '31.12.2026'], ['to' => 20261231], ['to' => '2026-12-31 or so'], ['from' => ['2026-01-01']]] as $wrong) {
        [$answer, $year] = $figures($totals(period: $wrong));
        same([['done' => true], null], [$answer, $year], json_encode($wrong));
    }
});
test('if the totals fail, the names are downloaded all the same, and older totals stay', function () use ($figures, $totals, $airline, $step): void {
    $json = static fn (int $status): Response => new Response($status, FakeHttp::json(), '{}');
    $broken = ['pireps' => 'x'];
    foreach ([['/statistics/airline' => $json(403)], ['/statistics/general' => $json(403)], ['/statistics/airline' => $json(422)], ['/statistics/general' => $json(429)], ['/statistics/airline' => $json(500)], ['/statistics/airline' => new Response(0)],
        ['/statistics/airline' => new Response(200, ['content-type' => 'text/html'], '<html>')], ['/statistics/airline' => ['data' => []]], ['/statistics/airline' => ['data' => $broken]], ['/statistics/general' => ['data' => ['pilots' => ['current' => '77']]]], ['/statistics/general' => ['x' => 1]],
        $totals(['accepted' => null]), $totals(['accepted' => '9120']), $totals(['accepted' => -1])] as $problem) {
        [$answer, $year, $store, $http] = $figures($problem + $totals());
        same([['done' => true], null, 12, false], [$answer, $year, NamesFile::status($store)['airports'], $store->exists('names-download')], json_encode($problem));
        FiguresFile::write($store, new AirlineYear(2026, 800, -180.0, true), '2027-01-02T10:00:00Z');
        $step($store, new FakeHttp($problem + $totals() + $airline()));
        $store->delete('names-download');
        same(800, FiguresFile::read($store, 2026)->accepted, 'the older ones stay');
    }
    // vAMSYS may leave out the average, or send 0. Only the landings are then not compared.
    foreach ([null, 0, 0.0, 12.5, '-200', 'x'] as $rate) {
        same([9120, null], [($year = $figures($totals(['averageLandingRate' => $rate]))[1])->accepted, $year->landingRate], json_encode($rate));
    }
    same(-150.0, $figures($totals(['averageLandingRate' => -150]))[1]->landingRate, 'a whole number is fine');
});
test('with too few requests left, the totals wait, and the names are already saved', function () use ($airline, $totals, $step): void {
    $store = temporaryStore();
    $http = new FakeHttp($totals() + $airline());
    $http->answers['/fleet/4/aircraft'] = static function (Request $r) use ($http, $airline): array {
        $http->remaining = 21; // the last page before the totals
        return $airline()['/fleet/4/aircraft']($r);
    };
    $answer = $step($store, $http);
    same([false, 20, 0], [$answer['done'], $answer['wait'], $http->count('/statistics/airline')]);
    same([12, null], [NamesFile::status($store)['airports'], FiguresFile::read($store, 2026)]);
    $next = new FakeHttp($totals() + $airline());
    same(['done' => true], $step($store, $next));
    same([3 + 7, 9120, false], [count($next->asked), FiguresFile::read($store, 2026)->accepted, $store->exists('names-download')], 'a token, the two totals and the activities');
});
/** The lists of activities, in the form that the owner's check showed on 2 January 2027. */
$lists = static function (array $more = []): array {
    $entry = static fn (int $id, string $type, array $more = []): array => $more + ['id' => $id, 'type' => $type, 'subtype' => 'airports', 'name' => "Made-up $type", 'description' => 'EXTRA', 'image' => 'https://cdn.vamsys.xyz/activities/a.jpg', 'image_dark' => null, 'start' => '2026-03-01T00:00:00+00:00', 'end' => '2026-03-09T23:59:59+00:00',
        'time_leeway' => null, 'registration_required' => false, 'restrictions' => ['networks' => null, 'fleet_ids' => null, 'callsign_ids' => null, 'rank_ids' => null, 'landing_rate' => null], 'completion_count' => 4321];
    $airports = ['departure_airport_ids' => [501, 502], 'operator' => 'OR', 'arrival_airport_ids' => [503]];
    $leg = static fn (int $from, int $to, array $more = []): array => $more + ['departure_airport_id' => $from, 'arrival_airport_id' => $to, 'route_id' => 5];
    return [$entry, array_map(static fn (array $entries): array => ['data' => $entries, 'meta' => ['next_cursor' => null]], $more + [
        '/activities/events' => [$entry(1, 'Event', ['criteria' => $airports]), $entry(2, 'Event', ['criteria' => ['routes' => [$leg(501, 502), $leg(502, 503)]], 'time_leeway' => 30]), $entry(3, 'Event', ['criteria' => $airports, 'start' => '2025-01-01T00:00:00+00:00', 'end' => '2025-02-01T00:00:00+00:00'])],
        '/activities/focus-airports' => [$entry(4, 'FocusAirport', ['airport_id' => 505, 'image' => 'https://placehold.co/600x400'])],
        '/activities/rosters' => [$entry(5, 'Roster', ['registration_required' => true, 'legs' => [$leg(501, 502, ['aircraft_id' => 601, 'fleet_id' => 1])]]), $entry(6, 'CuratedRoster', ['legs' => [$leg(501, 502, ['aircraft_id' => null, 'fleet_id' => 2])]])],
        '/activities/tours' => [$entry(7, 'Tour', ['legs' => [$leg(501, 502, ['show_from' => null]), $leg(502, 501, ['show_from' => '2026-03-05T00:00:00+00:00'])], 'restrictions' => ['networks' => ['vatsim'], 'fleet_ids' => [1], 'rank_ids' => null, 'landing_rate' => null, 'award_per_leg' => true]])],
        '/activities/slotted-events' => [],
        '/activities/community-goals' => [$entry(8, 'CommunityGoal', ['filters' => []]), $entry(9, 'CommunityGoal', ['filters' => [['type' => 'networks', 'data' => ['networks' => ['VATSIM']]], ['type' => 'distance_range', 'data' => ['min_nm' => 100, 'max_nm' => 900]]]]), $entry(10, 'CommunityGoal', ['filters' => [['type' => 'night_takeoff', 'data' => ['required' => true]]]])],
        '/activities/community-challenges' => [$entry(11, 'CommunityChallenge', ['teams' => [['id' => 'a', 'name' => 'A']]])],
    ])];
};
test('the activities of the year come with the download, with only what is needed to compare flights', function () use ($airline, $totals, $lists, $step): void {
    $store = temporaryStore();
    $http = new FakeHttp($lists()[1] + $totals() + $airline());
    same(['done' => true], $step($store, $http));
    $all = ActivitiesFile::read($store, 2026);
    same([1, 2, 4, 5, 6, 7, 8, 9, 10, 11], array_keys($all), 'not of another year');
    same([10, 11], array_keys(array_filter($all, static fn (array $a): bool => $a['rules'][0]['ask'])), 'a night flight, and teams without their conditions');
    same(['event', 'focus_airport', 'roster', 'curated_roster', 'tour', 'community_goal', 'community_challenge'], array_values(array_unique(array_column($all, 'kind'))));
    same([['from' => [501, 502], 'to' => [503], 'or' => true]], $all[1]['rules'][0]['legs']);
    same([30, false, 2], [$all[2]['leeway'], $all[2]['every_leg'], count($all[2]['rules'][0]['legs'])], 'one route of an event is enough');
    same([['from' => [505], 'to' => [505], 'or' => true]], $all[4]['rules'][0]['legs']);
    same([null, 'https://cdn.vamsys.xyz/activities/a.jpg'], [$all[4]['picture'], $all[1]['picture']], 'a placeholder is no picture');
    same([true, 601, 2], [$all[5]['registration'], $all[5]['rules'][0]['legs'][0]['aircraft'], $all[6]['rules'][0]['legs'][0]['fleet']]);
    same([true, '2026-03-05T00:00:00+00:00', ['vatsim'], [1]], [$all[7]['every_leg'], $all[7]['rules'][0]['legs'][1]['opens'], $all[7]['rules'][0]['networks'], $all[7]['rules'][0]['fleets']]);
    same([['vatsim'], [100, 900]], [$all[9]['rules'][0]['networks'], $all[9]['rules'][0]['distance']]);
    yes(!preg_match('/EXTRA|4321|OPS/', json_encode($store->read('activities'))), 'something else was kept');
    same(0, $http->count('/operations/activities'), 'the general list has the personal rosters of other pilots');
    same(9 + 2 + 7, count($http->asked));
    same(null, ActivitiesFile::read($store, 2025), 'only for their year');
    same([[1, 2, 4, 6, 7, 8, 9], 3], ActivitiesFile::costs($store, 2026), 'those that flights answer alone, and how many others');
    same([[], 0], ActivitiesFile::costs($store, 2025));
});
test('the console gets the names and dates of the activities, and nothing else', function () use ($airline, $lists, $step): void {
    $store = temporaryStore();
    same(null, ActivitiesFile::forConsole($store, 2026), 'no airline data');
    $store->write('names', ['downloaded' => '2026-02-02', 'airports' => [], 'fleets' => [], 'aircraft' => []]);
    same(null, ActivitiesFile::forConsole($store, 2026), 'a download from before activities were part of it');
    [$entry] = $lists();
    $evil = '<img src=x onerror=alert(1)>';
    $step($store, new FakeHttp($lists(['/activities/events' => [$entry(1, 'Event', ['name' => $evil]), $entry(2, 'Event', ['end' => null])]])[1] + $airline()));
    $list = ActivitiesFile::forConsole($store, 2026);
    same(true, array_is_list($list));
    same(['id' => 1, 'kind' => 'event', 'name' => $evil, 'start' => '2026-03-01T00:00:00+00:00', 'end' => '2026-03-09T23:59:59+00:00'], $list[0]);
    same(null, $list[1]['end']);
    same(null, ActivitiesFile::forConsole($store, 2027), 'another year');
});
test('where a flight can\'t answer a condition, the activity is marked, and what is known still narrows it down', function () use ($airline, $lists, $step): void {
    [$entry] = $lists();
    $airports = ['departure_airport_ids' => [1], 'operator' => 'AND', 'arrival_airport_ids' => [2]];
    $event = static function (array $more, string $list = 'events', string $type = 'Event') use ($airline, $lists, $step, $entry, $airports): ?array {
        $store = temporaryStore();
        $step($store, new FakeHttp($lists(["/activities/$list" => [$entry(1, $type, $more + ['criteria' => $airports])]])[1] + $airline()));
        return ActivitiesFile::read($store, 2026)[1] ?? null;
    };
    same(false, $event([])['rules'][0]['ask']);
    $rule = $event(['restrictions' => ['rank_ids' => [], 'landing_rate' => ['min' => -500, 'max' => -100]]])['rules'][0];
    same([false, [-500, -100]], [$rule['ask'], $rule['landing']]);
    $known = [['from' => [1], 'to' => [2], 'or' => false]];
    foreach ([['rank_ids' => [5]], ['callsign_ids' => [5]], ['landing_rate' => 'soft'], ['weather' => ['fog']], ['networks' => 'vatsim'], ['fleet_ids' => ['x']]] as $limits) {
        $rule = $event(['restrictions' => $limits])['rules'][0];
        same([true, $known], [$rule['ask'], $rule['legs']], json_encode($limits));
    }
    $rule = $event(['restrictions' => ['rank_ids' => [5], 'networks' => ['ivao'], 'fleet_ids' => [3]]])['rules'][0];
    same([true, ['ivao'], [3]], [$rule['ask'], $rule['networks'], $rule['fleets']], 'the other conditions still help');
    $open = [['from' => [], 'to' => [], 'or' => false]];
    foreach ([null, ['something' => 1], ['departure_airport_ids' => [], 'operator' => 'AND', 'arrival_airport_ids' => []], ['departure_airport_ids' => ['x'], 'operator' => 'AND', 'arrival_airport_ids' => [2]], ['operator' => 'XOR'] + $airports, ['routes' => []]] as $criteria) {
        $rule = $event(['criteria' => $criteria])['rules'][0];
        same([true, $open], [$rule['ask'], $rule['legs']], json_encode($criteria));
    }
    same([true, [100, 900]], [($rule = $event(['filters' => [['type' => 'ranks', 'data' => ['rank_ids' => [1]]], ['type' => 'distance_range', 'data' => ['min_nm' => 100, 'max_nm' => 900]]]], 'community-goals', 'CommunityGoal')['rules'][0])['ask'], $rule['distance']]);
    foreach ([['start' => 'soon'], ['name' => ' ']] as $broken) {
        same(null, $event($broken), json_encode($broken));
    }
    same(null, $event([], 'events', 'AirRace'), 'a kind that Debrief has no name for');
});
test('activities come from several pages, and older ones stay if a list fails', function () use ($airline, $lists, $step, $pages): void {
    [$entry, $answers] = $lists();
    $many = array_map(static fn (int $id): array => $entry($id, 'Event', ['criteria' => ['departure_airport_ids' => [1], 'operator' => 'AND', 'arrival_airport_ids' => [2]]]), range(100, 349));
    $store = temporaryStore();
    $step($store, $http = new FakeHttp(['/activities/events' => $pages($many)] + $answers + $airline()));
    same([3, 250 + 8], [$http->count('/activities/events'), count(ActivitiesFile::read($store, 2026))]);
    foreach ([new Response(403, FakeHttp::json(), '{}'), new Response(0), new Response(200, ['content-type' => 'text/html'], '<html>'), ['x' => 1]] as $problem) {
        same(['done' => true], $step($store, new FakeHttp(['/activities/tours' => $problem] + $answers + $airline())));
        same(258, count(ActivitiesFile::read($store, 2026)), 'never a part as the whole');
    }
    $endless = static fn (Request $r): array => ['data' => [$entry(1, 'Event')], 'meta' => ['next_cursor' => 'x' . random_int(0, 99999999)]];
    $step($store, $http = new FakeHttp(['/activities/events' => $endless] + $answers + $airline()));
    yes($http->count('/activities/events') <= 30, 'it never ends');
    $store->write('activities', ['year' => 2026, 'activities' => 'x']);
    same(null, ActivitiesFile::read($store, 2026));
});
test('a large airline gets its activities, too: the download waits for free requests and starts the lists again', function () use ($airline, $totals, $lists, $pages): void {
    [$entry, $answers] = $lists();
    $many = array_map(static fn (int $id): array => $entry($id, 'Event', ['criteria' => ['departure_airport_ids' => [1], 'operator' => 'AND', 'arrival_airport_ids' => [2]]]), range(100, 1499));
    $store = temporaryStore();
    $run = static function (int $remaining) use ($store, $answers, $many, $pages, $totals, $airline): array {
        $http = new FakeHttp(['/activities/events' => $pages($many)] + $answers + $totals() + $airline());
        $list = $http->answers['/activities/events'];
        // After the first round, other tools have used up the minute.
        $http->answers['/activities/events'] = static function (Request $r) use ($http, $list, $remaining): array {
            $http->remaining = $remaining;
            return $list($r);
        };
        return (new Download($store, 20, new FakePictures()))->step(Download::client($http, static function (): void {}), 7, 'SECRET', '2027-01-05', 2026);
    };
    $answer = $run(20);
    same([false, 20, null], [$answer['done'], $answer['wait'], ActivitiesFile::read($store, 2026)]);
    yes(FiguresFile::read($store, 2026) !== null, 'the totals are saved already');
    same(['done' => true], $run(90));
    same(1408, count(ActivitiesFile::read($store, 2026)));
    // It doesn't wait forever. The names are complete anyway.
    $store->delete('activities');
    for ($try = 1; !$run(20)['done']; $try++) {
        yes($try < 10, 'it never gives up');
    }
    same([null, false], [ActivitiesFile::read($store, 2026), $store->exists('names-download')]);
});
test('the console suggests a download for missing totals only when they are needed', function () use ($airline, $totals, $step): void {
    $store = temporaryStore();
    same(null, NamesFile::status($store, 2026)['state'], 'nothing was downloaded yet, which the console says anyway');
    $step($store, new FakeHttp($airline()));
    same([null, 'figures'], [NamesFile::status($store)['state'], NamesFile::status($store, 2026)['state']]);
    $step($store, new FakeHttp($totals() + $airline()));
    same([null, 'figures'], [NamesFile::status($store, 2026)['state'], NamesFile::status($store, 2027)['state']], 'a new year needs new totals');
    $store->write('airline', ['year' => 2026, 'accepted' => 5, 'landing_rate' => null, 'enough_pilots' => false, 'seconds' => null, 'distance' => null, 'passengers' => null, 'cargo' => null, 'downloaded' => 'x']);
    same(null, NamesFile::status($store, 2026)['state'], 'in a small airline, another download would change nothing');
    $store->write('names-download', ['stage' => 'airports']);
    same('stopped', NamesFile::status($store, 2027)['state'], 'first things first');
});
test('older and damaged files have no totals', function () use ($airline, $step): void {
    $store = temporaryStore();
    same(null, FiguresFile::read($store, 2026), 'from before the comparison');
    $fine = ['year' => 2026, 'accepted' => 900, 'landing_rate' => -200.5, 'enough_pilots' => true, 'downloaded' => '2027-01-05T10:00:00Z'];
    $store->write('airline', $fine);
    yes(FiguresFile::read($store, 2026) !== null, 'complete');
    foreach ([2025, 2027] as $year) {
        same(null, FiguresFile::read($store, $year), "the figures of 2026 are not used for $year");
    }
    foreach ([['year' => '2026'], ['accepted' => '900'], ['accepted' => null], ['enough_pilots' => 1], ['landing_rate' => 'x'], ['landing_rate' => 5]] as $wrong) {
        $store->write('airline', $wrong + $fine);
        same(null, FiguresFile::read($store, 2026), json_encode($wrong));
    }
    $store->write('airline', ['landing_rate' => null] + $fine);
    same(null, FiguresFile::read($store, 2026)->landingRate);
});
test('the owner\'s check answers the open questions with the airline\'s figures only', function (): void {
    require_once DEBRIEF_ROOT . '/tools/AirlineCheck.php';
    /** A made-up airline with 2 flights a day, and 3 on 14 March. $last: whether the last day counts. $offset: hours its days are off from UTC */
    $vamsys = static function (bool $last = true, bool $times = true, int $offset = 0): FakeHttp {
        $flights = [];
        for ($day = new DateTimeImmutable('2025-12-30T00:00:00Z'); $day->format('Y-m-d') < '2027-01-03'; $day = $day->modify('+1 day')) {
            foreach (['06:30', '23:30', ...($day->format('m-d') === '03-14' ? ['12:30'] : [])] as $time) {
                $flights[] = strtotime($day->format('Y-m-d') . "T$time:00Z");
            }
        }
        $statistics = static function (Request $r) use ($flights, $last, $times, $offset): array {
            [$from, $to] = [$r->query['from'], $r->query['to']];
            $day = static fn (string $text): int => strtotime(substr($text, 0, 10) . 'T00:00:00Z') - $offset * 3600;
            $start = $times && strlen($from) > 10 ? strtotime($from) : $day($from);
            $end = $times && strlen($to) > 10 ? strtotime($to) + 1 : $day($to) + ($last ? 86400 : 0);
            $flown = array_filter($flights, static fn (int $at): bool => $at >= $start && $at < $end);
            $count = count($flown);
            return ['data' => ['period' => ['from' => $from, 'to' => $to], 'pireps' => ['accepted' => $count, 'rejected' => 4, 'invalidated' => 1, 'manual' => 2, 'total' => $count + 5, 'averageLandingRate' => -187.25], 'transport' => ['distanceFlown' => 5400, 'passengers' => 310, 'cargo' => 41000], 'flightTime' => ['seconds' => array_sum(array_map(static fn (int $at): int => $at % 7919, $flown))], 'note' => 'SECRET-NOTE']];
        };
        return new FakeHttp(['/oauth/token' => ['access_token' => 'OPS-TOKEN'], '/statistics/airline' => $statistics, '/statistics/general' => ['data' => ['pilots' => ['current' => 64, 'registrations' => 4321]]]]);
    };
    $run = static fn (FakeHttp $http, ?string $day = '2026-03-14'): string => implode("\n", Debrief\Tools\AirlineCheck::run(Download::client($http, static function (): void {}), 57, 'THE-SECRET', 2026, $day));
    $has = static function (string $text, string ...$parts): void {
        foreach ($parts as $part) {
            yes(str_contains($text, $part), "\"$part\" is missing in:\n$text");
        }
    };
    $fine = $run($http = $vamsys());
    $has($fine, 'ops:read is enough for both calls', '"2026-01-01" to "2026-12-31"', 'Debrief accepts this period: yes', 'Accepted: 731', '-187.25', 'Flight time: ', 'distance: 5400 NM', 'Passengers: 310, cargo: 41000 (kg or lbs', 'Current pilots: 64', 'Both days are included', 'The days are in UTC', 'Accepted: 3');
    yes(!preg_match('/THE-SECRET|OPS-TOKEN|SECRET-NOTE|4321/', $fine), 'it shows something it must not');
    same(8, count($http->asked));
    same('ops:read', $http->asked[0]->form['scope']);
    $has($run($vamsys(last: false)), 'The last day is missing');
    $has($run($vamsys(offset: 2)), 'The days are not in UTC');
    $has($run($vamsys(times: false)), 'This can\'t be told');
    $has($run($vamsys(), null), 'Run it again with a day');
    same(5, count((static function () use ($vamsys, $run): array { $http = $vamsys(); $run($http, null); return $http->asked; })()));
    // Refusals are an answer, too.
    $refused = $vamsys();
    $refused->answers['/statistics/airline'] = new Response(403, FakeHttp::json(), '{"message":"SECRET-NOTE"}');
    $has($no = $run($refused), 'ops:read is not enough', '/statistics/airline: HTTP 403', '/statistics/general: works');
    yes(!str_contains($no, 'SECRET-NOTE'), 'the text of an answer is never shown');
    $has($run(new FakeHttp(['/oauth/token' => new Response(401, FakeHttp::json(), '{}')])), 'vAMSYS refused the client');
    $strange = $vamsys();
    $strange->answers['/statistics/airline'] = ['data' => ['period' => ['from' => "\e[2J<script>", 'to' => ['x']], 'pireps' => ['accepted' => 'many']]];
    $has($text = $run($strange), 'Debrief accepts this period: no', 'something unexpected');
    yes(!preg_match('/\e|script|many/', $text), 'strange text is never shown');
});
test('no other call of vAMSYS is possible, above all none that reads single pilots', function (): void {
    $ask = static function (string $path): bool {
        $http = new FakeHttp([]);
        try {
            Download::client($http, static function (): void {})->send([new Request('/api/v3/operations/airports'), new Request($path)]);
        } catch (Failure) {
            same([], $http->asked, "$path: nothing may be sent");
            return false;
        }
        return true;
    };
    $all = json_decode((string) @file_get_contents(DEBRIEF_ROOT . '/docs/vendor/operations-api.json'), true)['paths'] ?? [];
    $allowed = ['/airports', '/fleet', '/fleet/7/aircraft', '/statistics/airline', '/statistics/general', '/activities', '/activities/events', '/activities/focus-airports', '/activities/rosters', '/activities/tours', '/activities/slotted-events', '/activities/community-goals', '/activities/community-challenges'];
    // With the vAMSYS files in docs/vendor, this tries every path there is. They aren't in the repository.
    foreach ([...array_keys($all), '/pilots', '/pilots/5', '/pireps', '/pireps/5', '/bookings', '/statistics/pilot', '/statistics/pilot/5', '/statistics/route/5', '/statistics/aircraft/5', '/statistics/fleet/5', '/statistics', '/transfers', '/activities/registrations/5', '/activities/logbooks/5', '/activities/5', ''] as $path) {
        $path = preg_replace('/\{\w+\}/', '7', $path);
        same(in_array($path, $allowed, true), $ask("/api/v3/operations$path"), $path);
    }
    foreach (['/statistics/airline/../pilot/5', '/statistics/general?x=/pilots', "/airports\n", '/airports/', '//pilots', '/Pilots', '/%70ilots', '/fleet/7/aircraft/5', '/fleet/x/aircraft'] as $path) {
        same(false, $ask("/api/v3/operations$path"), json_encode($path));
    }
    foreach (['/api/v3/pilot/../operations/pilots', '/api/v3//operations/pilots', '/api/v3/Operations/pilots', '/api/v3/pilot/statistics', '/api/v3/pilot/pireps/5', '/', 'x', '@evil.example/'] as $path) {
        same(false, $ask($path), $path);
    }
    foreach (['/oauth/token', '/api/v3/pilot/user', '/api/v3/pilot/profile', '/api/v3/pilot/pireps', '/api/v3/pilot/bookings', '/api/v3/pilot/badges', '/api/v3/pilot/activities/101/progress', '/api/v3/pilot/activities/registrations', '/api/v3/pilot/rosters/personal'] as $path) {
        same(true, $ask($path), $path);
    }
});
