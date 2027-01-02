<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

// The check that notices when vAMSYS changes its API, against made-up answers.

use Debrief\Check\{ApiCheck, Expected, Shape};
use Debrief\Names\Download;
use Debrief\Vamsys\{PilotApi, Response};

require_once dirname(__DIR__) . '/FakeHttp.php';

test('a shape has the names and types of all fields, and never a value', function (): void {
    $shape = Shape::of([
        ['id' => 5, 'name' => 'SECRET NAME', 'start' => '2026-01-01T10:00:00+00:00', 'image' => null, 'legs' => [['from' => 1], ['from' => null, 'to' => 2]], 'rewards' => ['unit' => 'nm', 'multiplier' => 1.5]],
        ['id' => 6, 'name' => '', 'start' => null, 'image' => 'https://cdn.example.com/SECRET.jpg', 'legs' => [], 'rewards' => ['unit' => 'nm', 'multiplier' => 2], 'frozen' => true],
    ]);
    same(['int' => 2], $shape['id']);
    same(['empty' => 1, 'text' => 1], $shape['name']);
    same(['null' => 1, 'time' => 1], $shape['start']);
    same(['bool' => 1, 'missing' => 1], $shape['frozen']);
    same(['int' => 1, 'null' => 1], $shape['legs[].from']);
    same(['int' => 1, 'missing' => 1], $shape['legs[].to']);
    same(['int' => 1, 'num' => 1], $shape['rewards.multiplier']);
    yes(!str_contains(json_encode($shape), 'SECRET'), 'a value is in the shape');
    // Names of fields are only trusted if they look like one. Numbers as names are IDs, not fields.
    same(['*', '(unknown name)'], array_keys(Shape::of([['12' => 1, "<b>x\n" => 2]])));
    same([], Shape::of([]));
});
test('a name or an ID in the place of a field name is only counted', function (): void {
    $shape = Shape::of([['id' => 1, 'John_Smith' => 5, 'a3f1c2d4-1111-4222-8333-444455556666' => 'x', 'contribution_data' => ['Jane' => 3, 'jane.roe' => 4, '77' => 1]]]);
    same(['id', '(unknown name)', 'contribution_data', 'contribution_data.(unknown name)', 'contribution_data.*'], array_keys($shape));
    same([['int' => 1, 'text' => 1], ['int' => 2]], [$shape['(unknown name)'], $shape['contribution_data.(unknown name)']]);
    yes(!preg_match('/john|smith|jane|roe|a3f1/i', json_encode($shape)), json_encode($shape));
    foreach (Expected::NEEDS as $calls) {
        foreach ($calls as $call => $needs) {
            foreach (array_keys($needs) as $field) {
                same($field, Shape::safe($field), "$call needs it");
            }
        }
    }
    // What an older version has saved is cleaned before it is compared, so nothing looks gone.
    same(['legs[].id' => ['int' => 1], 'legs[].(unknown name)' => ['int' => 1, 'text' => 1]], Shape::clean(['legs[].id' => ['int' => 1], 'legs[].John' => ['int' => 1], 'legs[].Jane' => ['text' => 1]]));
});
test('a field Debrief needs is a problem when it is gone or has another type', function (): void {
    $needs = ['id' => 'int', 'start' => 'time null', 'score' => 'int null'];
    $problems = static fn (array $entries): array => Shape::problems(Shape::of($entries), $needs);
    same([], $problems([['id' => 1, 'start' => '2026-01-01T10:00:00Z', 'score' => null], ['id' => 2, 'start' => null, 'score' => -5]]));
    same(['"score" is missing.'], $problems([['id' => 1, 'start' => null]]));
    same(['"score" is missing in 1 of 2 entries.'], $problems([['id' => 1, 'start' => null, 'score' => 1], ['id' => 1, 'start' => null]]));
    same(['"id" is now text, and Debrief needs int.'], $problems([['id' => '1', 'start' => null, 'score' => 1]]));
    same(['"start" is now text, and Debrief needs time or null.'], $problems([['id' => 1, 'start' => '5 May', 'score' => 1]]));
    same([], $problems([]), 'without entries, nothing can be said');
});
test('changes since the last check', function (): void {
    $changes = static fn (array $old, array $new): array => Shape::changes(Shape::of($old), Shape::of($new));
    same([], $changes([['id' => 1, 'end' => null]], [['id' => 2, 'end' => null], ['id' => 3, 'end' => null]]));
    same(['"name" is new (text).'], $changes([['id' => 1]], [['id' => 1, 'name' => 'x']]));
    same(['"(unknown name)" is new (text).'], $changes([['id' => 1]], [['id' => 1, 'something' => 'x']]));
    same(['"end" is gone.'], $changes([['id' => 1, 'end' => 2]], [['id' => 1]]));
    same(['"id" can now be text.'], $changes([['id' => 1]], [['id' => 1], ['id' => 'x']]));
    same([], $changes([['id' => 1], ['id' => null]], [['id' => 1]]), 'one type less is no news, the sample is small');
    same([], $changes([], [['id' => 1]]), 'the first check has nothing to compare');
    same([], $changes([['id' => 1]], []), 'no entries this time');
});

$activity = static fn (int $id, string $type, array $more = []): array => $more + ['id' => $id, 'type' => $type, 'subtype' => null, 'name' => 'SECRET NAME', 'description' => 'SECRET TEXT', 'image' => 'https://cdn.example.com/a/SECRET.jpg', 'image_dark' => null, 'start' => '2026-03-01T00:00:00+00:00', 'end' => '2026-03-09T00:00:00+00:00', 'detail_url' => '/x'];
$operations = static function (array $more = []) use ($activity): FakeHttp {
    $list = static fn (array ...$entries): array => ['data' => $entries, 'meta' => ['next_cursor' => null, 'per_page' => 100]];
    return new FakeHttp($more + [
        '/oauth/token' => ['access_token' => 'OPS-TOKEN', 'token_type' => 'Bearer', 'expires_in' => 86400],
        '/airports' => $list(['id' => 1, 'icao' => 'XAAA', 'iata' => null, 'name' => 'SECRET NAME', 'latitude' => 1.5, 'longitude' => 2]),
        '/fleet' => $list(['id' => 2, 'name' => 'SECRET NAME', 'code' => 'B738'], ['id' => 3, 'name' => 'SECRET NAME', 'code' => 'B738']),
        '/fleet/2/aircraft' => $list(),
        '/fleet/3/aircraft' => $list(['id' => 9, 'fleet_id' => 3, 'registration' => 'EX-SECRET']),
        '/statistics/airline' => ['data' => ['period' => ['from' => '2026-01-01', 'to' => '2026-12-31'], 'pireps' => ['accepted' => 7654, 'averageLandingRate' => -187.5], 'flightTime' => ['seconds' => 3600], 'transport' => ['distanceFlown' => 900, 'passengers' => 80, 'cargo' => 700]]],
        '/statistics/general' => ['data' => ['pilots' => ['current' => 4321]]],
        '/activities' => $list($activity(101, 'Event'), $activity(105, 'PersonalRoster', ['name' => 'SECRET ROSTER'])),
        '/activities/events' => $list($activity(101, 'Event', ['criteria' => [['departure_airport_id' => 1, 'arrival_airport_id' => 2]]]), $activity(103, 'Event', ['start' => '2020-01-01T00:00:00+00:00', 'end' => null])),
        '/activities/focus-airports' => $list(), '/activities/rosters' => $list(), '/activities/tours' => $list($activity(102, 'Tour', ['image' => null, 'legs' => [['departure_airport_id' => 1]]])), '/activities/slotted-events' => $list(), '/activities/community-goals' => $list($activity(104, 'CommunityGoal', ['count_type' => 'distance', 'filters' => [['type' => 'ranks', 'data' => ['rank_ids' => [5]]], ['type' => 'networks']]])), '/activities/community-challenges' => $list(),
    ]);
};
$checkOperations = static fn (FakeHttp $http, ?Debrief\Store\Store $store = null): array => (new ApiCheck($store ?? temporaryStore(), '2027-01-05', 2026))->operations(Download::client($http, static function (): void {}), 57, 'THE-SECRET');
$has = static function (string $text, string ...$parts): void {
    foreach ($parts as $part) {
        yes(str_contains($text, $part), "\"$part\" is missing in:\n$text");
    }
};
test('the check of the Operations API: a text report without a value, a secret or a name', function () use ($operations, $checkOperations, $has): void {
    $answer = $checkOperations($http = $operations());
    same('fine', $answer['state']);
    $has($answer['report'], 'Debrief ' . DEBRIEF_VERSION, '2027-01-05', 'GET /airports', 'Everything Debrief needs is there.', 'registration: text 1', 'Event: 2', 'Tour: 1', 'without a picture: 1', 'in 2026: 3', 'Pictures come from: 1 other server', 'criteria[].departure_airport_id', 'legs[].departure_airport_id', 'Values of filters[].type: networks, ranks', 'First check');
    yes(!preg_match('/SECRET|OPS-TOKEN|XAAA|B738|7654|187|4321|example\.com/', $answer['report']), $answer['report']);
    yes(count($http->asked) <= 20, count($http->asked) . ' requests');
    same([], array_filter($http->asked, static fn ($r): bool => str_contains($r->path, 'registrations') || str_contains($r->path, 'logbooks') || str_contains($r->path, 'pilots')));
});
test('the general list, which has the personal rosters of other pilots, is never loaded', function () use ($operations, $checkOperations): void {
    $store = temporaryStore();
    $report = $checkOperations($http = $operations(), $store)['report'];
    same([], array_values(array_filter($http->asked, static fn ($r): bool => str_ends_with($r->path, '/activities'))));
    yes(!str_contains($report, 'PersonalRoster'), $report);
    yes(!Debrief\Vamsys\Address::isAllowed('/api/v3/operations/activities'), 'nothing in Debrief may ask for it');
    same([101 => 'Event', 102 => 'Tour', 104 => 'CommunityGoal'], $store->read('api-shape')['activities']);
});
test('pictures: only servers that every airline uses are named, because another one could say which airline this is', function () use ($operations, $checkOperations, $activity, $has): void {
    $pictures = static fn (?string ...$all): string => $checkOperations($operations(['/activities/events' => ['data' => array_map(static fn (?string $picture, int $i): array => $activity($i, 'Event', ['image' => $picture]), $all, array_keys($all)), 'meta' => []], '/activities/tours' => ['data' => []], '/activities/community-goals' => ['data' => []]]))['report'];
    $has($pictures('https://cdn.vamsys.xyz/a.jpg', 'https://PLACEHOLD.co/600x400', 'https://our-airline.example/a.jpg', 'https://our-airline.example/b.jpg', 'https://jane.example/c.jpg'), "Pictures come from: cdn.vamsys.xyz, placehold.co, 2 other servers\n");
    $has($pictures('https://cdn.vamsys.xyz/a.jpg'), "Pictures come from: cdn.vamsys.xyz\n");
    $has($pictures(null, 'x'), "Pictures come from: nowhere\n");
    yes(!preg_match('/our-airline|jane/', $pictures('https://our-airline.example/a.jpg', 'https://jane.example/c.jpg')), 'the name of a server');
});
test('names that an older version saved don\'t stay, also of lists that are no longer checked', function () use ($operations, $checkOperations): void {
    $store = temporaryStore();
    $old = ['id' => ['int' => 1], 'John_Smith' => ['int' => 1]];
    $store->write('api-shape', ['checked' => ['operations' => '2026-12-01', 'pilot' => '2026-12-02'], 'operations' => ['/activities' => $old, '/airports' => $old, '/fleet' => 'damaged'], 'pilot' => ['/badges' => $old, '/activities/{id}/progress' => $old]]);
    same('2026-12-01', $checkOperations($operations(['/airports' => new Response(500)]), $store)['since']);
    $saved = $store->read('api-shape');
    yes(!str_contains(json_encode($saved), 'John'), json_encode($saved));
    $clean = ['id' => ['int' => 1], '(unknown name)' => ['int' => 1]];
    same([false, $clean, $clean, $clean, '2026-12-02'], [isset($saved['operations']['/activities']), $saved['operations']['/airports'], $saved['pilot']['/badges'], $saved['pilot']['/activities/{id}/progress'], $saved['checked']['pilot']]);
});
test('the check notices what changed, and says it first', function () use ($operations, $checkOperations, $has): void {
    $store = temporaryStore();
    same('fine', $checkOperations($operations(), $store)['state']);
    $again = $checkOperations($operations(), $store);
    same('fine', $again['state']);
    $has($again['report'], 'Nothing has changed since');
    $new = $checkOperations($operations(['/fleet' => ['data' => [['id' => 3, 'name' => 'x', 'code' => 'B738', 'wingspan' => 35]], 'meta' => ['next_cursor' => null]]]), $store);
    same('changed', $new['state']);
    $has($new['report'], 'GET /fleet: "(unknown name)" is new (int).');
    yes(!str_contains($new['report'] . json_encode($store->read('api-shape')), 'wingspan'), 'a name that vAMSYS never documented could be anything');
    same('fine', $checkOperations($operations(['/fleet' => ['data' => [['id' => 3, 'name' => 'x', 'code' => 'B738', 'wingspan' => 35]], 'meta' => ['next_cursor' => null]]]), $store)['state'], 'reported once');
    $broken = $checkOperations($operations(['/airports' => ['data' => [['id' => 1, 'name' => 'x', 'code' => 'XAAA']], 'meta' => []]]), $store);
    same('problem', $broken['state']);
    $has($broken['report'], 'GET /airports: "icao" is missing.');
    yes(strpos($broken['report'], '"icao" is missing') < strpos($broken['report'], 'criteria[]'), 'problems come first');
    yes(!preg_match('/SECRET|THE-|TOKEN|XAAA|B738/', json_encode($store->read('api-shape'))), 'the saved shape has values');
    // A new kind of activity is news, too.
    $http = $operations();
    $http->answers['/activities/events']['data'][] = ['type' => 'AirRace'] + $http->answers['/activities/events']['data'][0];
    $has($checkOperations($http, $store)['report'], '"type" has a new value: AirRace');
});
test('calls that fail are in the report, and the others go on', function () use ($operations, $checkOperations, $has): void {
    $json = static fn (int $status): Response => new Response($status, FakeHttp::json(), '{"message":"SECRET"}');
    $answer = $checkOperations($operations(['/activities/tours' => $json(403), '/fleet' => $json(500), '/statistics/airline' => new Response(200, ['content-type' => 'text/html'], '<b>SECRET</b>')]));
    same('problem', $answer['state']);
    $has($answer['report'], 'GET /activities/tours: HTTP 403', 'GET /fleet: HTTP 500', 'GET /statistics/airline: no JSON');
    yes(!str_contains($answer['report'], 'SECRET'), 'the text of an answer');
    same('refused', $checkOperations($operations(['/oauth/token' => $json(401)]))['state']);
    same('silent', $checkOperations($operations(['/oauth/token' => new Response(0)]))['state']);
});
test('too many requests of other tools are no problem of the API', function () use ($operations, $checkOperations): void {
    foreach (['/fleet', '/statistics/general', '/activities/tours', '/fleet/3/aircraft'] as $path) {
        $store = temporaryStore();
        $answer = $checkOperations($operations([$path => new Response(429, FakeHttp::json(), '{}')]), $store);
        same(['silent', null], [$answer['state'], $store->read('api-shape')], $path);
    }
});
test('the console gets every finding with its list, and the day of the last check', function () use ($operations, $checkOperations): void {
    $store = temporaryStore();
    same(null, ApiCheck::last($store));
    $first = $checkOperations($operations(), $store);
    same([12, null, [], []], [$first['lists'], $first['since'], $first['problems'], $first['changes']]);
    same('2027-01-05', ApiCheck::last($store));
    $new = $checkOperations($operations(['/airports' => new Response(500), '/fleet' => ['data' => [['id' => 3, 'name' => 'x', 'code' => 'B738', 'wingspan' => 35]], 'meta' => []]]), $store);
    same([12, '2027-01-05', [['/airports', 'HTTP 500']], [['/fleet', '"(unknown name)" is new (int).']]], [$new['lists'], $new['since'], $new['problems'], $new['changes']]);
    yes($store->read('api-shape')['operations']['/airports'] !== [], 'a list that failed keeps what is known about it');
});
test('nothing is loaded for somebody who is not on the staff list', function (): void {
    $http = new FakeHttp(['/oauth/token' => ['access_token' => 'PILOT-TOKEN'], '/profile' => ['data' => ['id' => 77123, 'banned' => false]]]);
    $client = Download::client($http, static function (): void {});
    $api = new PilotApi($client);
    $api->signIn(42, 'https://debrief.example.com/', 'CODE', 'VERIFIER');
    same('refused', (new ApiCheck(temporaryStore(), '2027-01-05', 2026))->pilot($client, $api, [1, 2])['state']);
    same(2, count($http->asked), 'the login and the profile');
});
test('the check of the Pilot API says nothing about the person', function () use ($activity, $has): void {
    $list = static fn (array ...$entries): array => ['data' => $entries, 'meta' => ['next_cursor' => null]];
    $pirep = static fn (?int $rate): array => ['id' => 900001, 'booking_id' => 1, 'aircraft_id' => 2, 'departure_id' => 3, 'arrival_id' => 4, 'departure_time' => '2026-07-14T08:12:00+00:00', 'flight_time' => 139, 'credits' => 158, 'distance' => 912, 'landing_rate' => $rate, 'network' => 'VATSIM', 'type' => 'scheduled', 'status' => 'accepted', 'created_at' => '2026-07-14T10:45:00+00:00', 'deleted_at' => null, 'callsign' => 'SECRET1'];
    $http = new FakeHttp([
        '/oauth/token' => ['access_token' => 'PILOT-TOKEN'], '/user' => ['data' => ['id' => 5, 'first_name' => 'SECRETNAME', 'last_name' => 'SECRETSURNAME', 'email' => 'SECRET@example.com', 'pilot' => ['id' => 77123]]],
        '/profile' => ['data' => ['id' => 77123, 'banned' => false, 'username' => 'SECRET9']], '/pireps' => $list($pirep(-142), $pirep(-90), $pirep(0), $pirep(null)),
        '/bookings' => $list(['id' => 1, 'passengers' => 180, 'cargo' => 5000]), '/badges' => $list(['id' => 1, 'name' => 'SECRET', 'earned_at' => '2026-01-01T00:00:00+00:00']),
        '/activities/registrations' => $list(['id' => 1, 'activity_id' => 101, 'created_at' => '2026-02-01T00:00:00+00:00']), '/rosters/personal' => $list(['id' => 1, 'name' => 'SECRET ROUTE', 'details' => [['departure' => ['airport_id' => 1, 'route_id' => null], 'arrival' => ['airport_id' => 2]]], 'created_at' => '2026-02-01T00:00:00+00:00', 'updated_at' => '2026-02-01T00:00:00+00:00']),
        '/activities/101/progress' => ['data' => ['id' => 1, 'activity_id' => 101, 'status' => 'Complete', 'leg_status' => [['pirep_id' => 900001, 'completed' => true, 'timestamp' => '2026-03-02T00:00:00+00:00']], 'contribution_data' => null, 'created_at' => '2026-03-02T00:00:00+00:00', 'updated_at' => '2026-03-03T00:00:00+00:00']],
    ]);
    $store = temporaryStore();
    $store->write('api-shape', ['activities' => [101 => 'Event', 102 => 'Tour']]);
    $client = Download::client($http, static function (): void {});
    $api = new PilotApi($client);
    $api->signIn(42, 'https://debrief.example.com/', 'CODE', 'VERIFIER');
    $answer = (new ApiCheck($store, '2027-01-05', 2026))->pilot($client, $api, [77123]);
    same('fine', $answer['state'], $answer['report']);
    $has($answer['report'], 'GET /pireps', 'landing_rate: 2 negative, 1 zero, 0 positive, 1 empty', 'status: accepted', 'network: VATSIM', 'type: scheduled', 'Event: 1 with progress', 'Tour: 1 without', 'details[].departure.airport_id', 'status: Complete', 'leg_status[].completed: bool 1');
    same([], $answer['changes'], 'the real spelling is no news');
    yes(!preg_match('/SECRET|TOKEN|77123|900001|139|912|142|2026-07|180|5000/', $answer['report']), $answer['report']);
    yes(!preg_match('/SECRET|TOKEN|77123/', json_encode($store->read('api-shape'))), 'something personal was saved');
    yes(count($http->asked) <= 20, count($http->asked) . ' requests');
});
test('a change in the files of vAMSYS is noticed', function (): void {
    $file = static function (array $badge): array {
        $calls = [];
        foreach (Expected::NEEDS['pilot'] as $call => $needs) {
            $types = ['int' => 'integer', 'num' => 'number', 'text' => 'string', 'time' => 'string', 'bool' => 'boolean', 'list' => 'array'];
            $fields = array_map(static fn (string $t): array => ['type' => str_ends_with($t, ' null') ? [$types[explode(' ', $t)[0]], 'null'] : $types[$t]], $needs);
            $calls[$call]['get']['responses']['200']['content']['application/json']['schema']['properties']['data'] = ['type' => 'array', 'items' => ['$ref' => '#/components/schemas/X' . md5($call)]];
            $schemas['X' . md5($call)] = ['properties' => $call === '/badges' ? $badge + $fields : $fields];
        }
        return ['paths' => $calls, 'components' => ['schemas' => $schemas]];
    };
    same([], Expected::compareWithFile('pilot', $file([])));
    same(['GET /badges: "name" is now int, and Debrief needs text.'], Expected::compareWithFile('pilot', $file(['name' => ['type' => 'integer']])));
    same(['GET /badges: "name" can now be empty.'], Expected::compareWithFile('pilot', $file(['name' => ['anyOf' => [['type' => 'string'], ['type' => 'null']]]])));
    $gone = $file([]);
    unset($gone['components']['schemas']['X' . md5('/badges')]['properties']['earned_at'], $gone['paths']['/user']);
    same(['GET /user is gone.', 'GET /badges: "earned_at" is gone.'], Expected::compareWithFile('pilot', $gone));
});
test('Debrief needs only fields that the files of vAMSYS describe', function (): void {
    global $skipped;
    foreach (['pilot', 'operations'] as $name) {
        $file = DEBRIEF_ROOT . "/docs/vendor/$name-api.json";
        if (!is_file($file)) {
            $skipped[] = "The $name API: docs/vendor/$name-api.json isn't there, so our fields can't be compared with it.";
            continue;
        }
        $problems = Expected::compareWithFile($name, json_decode((string) file_get_contents($file), true));
        same([], $problems, 'vAMSYS changed its documentation');
    }
});
