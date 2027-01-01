<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

// Loading a pilot's year and the airline data, against made-up answers. Never the real vAMSYS.

use Debrief\Demo\DemoPilots;
use Debrief\Names\{Download, NamesFile};
use Debrief\Slides\Need;
use Debrief\Vamsys\{Client, Failure, Http, PilotApi, Request, Response};
use Debrief\Visit\Loader;

/** Answers from a list of functions by path, and remembers every request. */
final class FakeHttp implements Http
{
    /** @var list<Request> */
    public array $asked = [];

    /** @param array<string, mixed> $answers path => data, a Response, or a function that gets the request */
    public function __construct(public array $answers, public int $remaining = 90)
    {
    }

    public function send(array $requests): array
    {
        $responses = [];
        foreach ($requests as $key => $request) {
            $this->asked[] = $request;
            $answer = $this->answers[preg_replace('~^/api/v3/(pilot|operations)~', '', $request->path)] ?? new Response(404, self::json());
            $answer = $answer instanceof Closure ? $answer($request) : $answer;
            $responses[$key] = $answer instanceof Response ? $answer : new Response(200, self::json() + ['x-ratelimit-remaining' => (string) $this->remaining], json_encode($answer));
        }
        return $responses;
    }

    /** @return array<string, string> */
    public static function json(): array
    {
        return ['content-type' => 'application/json; charset=utf-8'];
    }

    public function count(string $path): int
    {
        return count(array_filter($this->asked, static fn (Request $r): bool => str_ends_with($r->path, $path)));
    }
}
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
$load = static function (array $answers, array $needs = [], array $activities = [], ?array $staff = null, int $remaining = 90, ?Closure $stop = null) use ($user, $token): array {
    $http = new FakeHttp($answers + ['/oauth/token' => $token, '/user' => $user, '/pireps' => ['data' => []]], $remaining);
    $client = new Client($http, Loader::REQUESTS, microtime(true) + 60, $stop ?? static fn (): ?string => null, static function (): void {});
    try {
        $api = new PilotApi($client);
        $api->signIn(42, 'https://debrief.example.com/', 'CODE', 'VERIFIER');
        return [(new Loader($client, $api, $needs, $activities, 2026, 20))->load($staff, static function (): void {}), $http];
    } catch (Failure $failure) {
        return [$failure->reason, $http];
    }
};

test('a visit keeps the first name only, and loads nothing extra', function () use ($load): void {
    [$data, $http] = $load([]);
    same(['first_name' => 'Alex', 'pireps' => [], 'bookings' => [], 'progress' => [], 'badges' => []], $data);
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
    same([], $load(['/activities/1/progress' => $done, '/activities/2/progress' => new Response(500)], [Need::Activities], [1, 2])[0]['progress']);
    same([], $load(['/activities/1/progress' => $done], [], [1, 2])[0]['progress'], 'the slide is off');
    same(3, count($load(['/activities/1/progress' => $done], [Need::Activities], [1, 2], remaining: 21)[1]->asked), 'few requests left: extras are skipped');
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
$step = static fn (Debrief\Store\Store $store, FakeHttp $http): array => (new Download($store, 20))->step(Download::client($http, static function (): void {}), 7, 'SECRET', '2027-01-05');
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
        yes($request->path === '/oauth/token' || preg_match('~^/api/v3/operations/(airports|fleet|fleet/\d+/aircraft)$~', $request->path) === 1, $request->path);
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
