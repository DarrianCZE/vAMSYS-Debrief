<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

use Debrief\Config\{Config, Defaults};
use Debrief\Stats\{Names, YearStats};

const YEAR = 2026;
$names = new Names(
    [1 => ['icao' => 'XAAA', 'iata' => null, 'name' => 'Alpha'], 2 => ['icao' => null, 'iata' => 'XB', 'name' => 'Bravo'], 3 => ['icao' => null, 'iata' => null, 'name' => 'No code']],
    [10 => ['name' => 'Jet One', 'code' => 'J1'], 11 => ['name' => 'Jet One Cargo', 'code' => 'j1'], 12 => ['name' => 'Prop', 'code' => 'P1'], 13 => ['name' => 'Heavy', 'code' => 'H1']],
    [100 => ['fleet_id' => 10, 'registration' => 'EX-AAA'], 101 => ['fleet_id' => 11, 'registration' => 'EX-BBB'], 102 => ['fleet_id' => 12, 'registration' => 'EX-CCC'], 103 => ['fleet_id' => 13, 'registration' => 'EX-DDD']],
);
function pirep(array $values = []): array
{
    static $id = 1000;
    $id++;
    return $values + ['id' => $id, 'booking_id' => $id + 5000, 'aircraft_id' => 100, 'departure_id' => 1, 'arrival_id' => 2,
        'departure_time' => '2026-06-10T12:00:00+00:00', 'flight_time' => 100, 'distance' => 500, 'landing_rate' => -200,
        'network' => 'VATSIM', 'type' => 'scheduled', 'status' => 'accepted', 'deleted_at' => null];
}
$stats = static function (array $pireps, string $zone = 'UTC', array $options = [], mixed ...$more) use ($names): YearStats {
    return new YearStats($pireps, YEAR, $more['names'] ?? $names, new DateTimeZone($zone), array_replace_recursive(Defaults::all(), $options),
        $more['bookings'] ?? [], $more['progress'] ?? [], $more['badges'] ?? []);
};
$counts = static fn (array $values): int => $stats([pirep($values)])->flights();

test('the year starts and ends exactly at midnight UTC', function () use ($counts): void {
    same(0, $counts(['departure_time' => '2025-12-31T23:59:59+00:00']));
    same(1, $counts(['departure_time' => '2026-01-01T00:00:00+00:00']));
    same(1, $counts(['departure_time' => '2026-12-31T23:59:59+00:00']), 'a flight across New Year belongs to its departure');
    same(0, $counts(['departure_time' => '2027-01-01T00:00:00+00:00']));
});
test('times with another UTC offset are converted', function () use ($counts): void {
    same(1, $counts(['departure_time' => '2027-01-01T01:30:00+02:00']));
    same(0, $counts(['departure_time' => '2026-01-01T01:30:00+02:00']));
    same(1, $counts(['departure_time' => '2026-03-01T10:00:00.000000Z']));
});
test('only accepted and complete flights count, and no deleted ones', function () use ($counts): void {
    foreach (['accepted' => 1, 'complete' => 1, 'rejected' => 0, 'invalidated' => 0, 'failed' => 0, '' => 0, 'something_new' => 0] as $status => $expected) {
        same($expected, $counts(['status' => $status]), (string) $status);
    }
    same(0, $counts(['status' => null]));
    same(0, $counts(['deleted_at' => '2026-06-11T00:00:00+00:00']));
});
test('transferred hours are no flight, but unknown types are', function () use ($counts): void {
    foreach (['scheduled' => 1, 'regular' => 1, 'claim' => 1, 'brand_new' => 1, 'transfer' => 0, 'Transfer' => 0, 'invite' => 0] as $type => $expected) {
        same($expected, $counts(['type' => $type]), $type);
    }
    same(1, $counts(['type' => null]));
    same(1, $counts(['flight_time' => 1440]), 'exactly 24 hours');
    same(0, $counts(['flight_time' => 1441]), 'more than 24 hours');
    same(0, $counts(['flight_time' => 30000]), 'a manual PIREP with hundreds of hours');
    same(0, $counts(['departure_id' => null]));
    same(0, $counts(['arrival_id' => null]));
});
test('empty and broken values never cause an error', function () use ($stats): void {
    $one = pirep();
    foreach (array_keys($one) as $field) {
        foreach ([null, 'rubbish', [], true, -5, 1.5] as $value) {
            $s = $stats([[$field => $value] + $one, []]);
            foreach (['minutes', 'distance', 'airportsVisited', 'mainBase', 'aircraftTypes', 'busiestMonth', 'busiestDay', 'longestRun', 'longestFlight', 'smoothestLanding', 'passengers', 'networks', 'title', 'months'] as $method) {
                $s->$method();
            }
            $s->topAirports(3);
            $s->registrations(3);
        }
    }
    same(0, $stats([['departure_time' => 'tomorrow'] + $one])->flights(), 'words are no time');
});
test('the same PIREP on two pages counts once', function () use ($stats): void {
    $one = pirep();
    same(1, $stats([$one, $one])->flights());
});
test('sums', function () use ($stats): void {
    $s = $stats([pirep(['flight_time' => 61, 'distance' => 10]), pirep(['flight_time' => 59, 'distance' => null])]);
    same([2, 120, 10], [$s->flights(), $s->minutes(), $s->distance()]);
});
test('the smoothest landing ignores null, 0 and positive rates', function () use ($stats): void {
    $rate = static fn (array $rates, int $above = 0): ?int => $stats(array_map(static fn (?int $r): array => pirep(['landing_rate' => $r]), $rates), 'UTC', ['stats' => ['landing_above_fpm' => $above]])->smoothestLanding()?->landingRate;
    same(-1, $rate([null, 0, 12, -900, -1]));
    same(null, $rate([null, 0, 12]));
    same(-51, $rate([-49, -50, -51, -1], 50), 'only landings above the limit count');
    same(null, $rate([-50, -1], 50));
    same(-51, $rate([-49, -50, -51, -1], -50), 'the limit means the same with a minus');
    same(null, $rate([-50, -1, 60, 900], -50), 'a positive rate never counts, however high');
});
test('main base and top airports', function () use ($stats): void {
    $s = $stats([pirep(['departure_id' => 1, 'arrival_id' => 2]), pirep(['departure_id' => 2, 'arrival_id' => 1]), pirep(['departure_id' => 1, 'arrival_id' => 3])]);
    same([1, 3], [$s->mainBase()['id'], $s->mainBase()['count']]);
    same([2, 3], array_column($s->topAirports(3), 'id'), 'without the main base, the tie goes to the lower ID');
    same(3, $s->airportsVisited());
    $local = $stats([pirep(['departure_id' => 7, 'arrival_id' => 7])]);
    same([1, []], [$local->airportsVisited(), $local->topAirports(3)], 'a pilot with one airport only');
});
test('ties are broken by flight time, then by the lower ID', function () use ($stats): void {
    $s = $stats([pirep(['arrival_id' => 5, 'flight_time' => 50]), pirep(['arrival_id' => 6, 'flight_time' => 90]), pirep(['arrival_id' => 4, 'flight_time' => 50])]);
    same([6, 4, 5], array_column($s->topAirports(3), 'id'));
    $a = pirep(['id' => 20, 'flight_time' => 300, 'landing_rate' => -80, 'departure_time' => '2026-03-02T10:00:00+00:00', 'aircraft_id' => 102]);
    $b = pirep(['id' => 10, 'flight_time' => 300, 'landing_rate' => -80, 'departure_time' => '2026-02-02T10:00:00+00:00', 'aircraft_id' => 100]);
    $s = $stats([$a, $b]);
    same([10, 10, 2], [$s->longestFlight()->id, $s->smoothestLanding()->id, $s->busiestMonth()['month']]);
    same('J1', $s->aircraftTypes()[0]['name']);
    same('EX-AAA', $s->registrations(1)[0]['registration']);
    same('2026-02-02', $s->busiestDay()['day']);
});
test('fleets with the same type code are one type, named after the one flown most', function () use ($stats): void {
    $types = $stats([pirep(['aircraft_id' => 101]), pirep(['aircraft_id' => 101]), pirep(['aircraft_id' => 100]), pirep(['aircraft_id' => 102])])->aircraftTypes();
    same([['name' => 'J1', 'count' => 3], ['name' => 'P1', 'count' => 1]], $types, 'two fleets of one type count together, under its code');
});
test('names missing for too many flights skip the statistic', function () use ($stats): void {
    $with = static fn (int $known, int $unknown): array => [...array_map(static fn (): array => pirep(), range(1, $known)), ...array_map(static fn (): array => pirep(['aircraft_id' => 999]), range(1, $unknown))];
    yes($stats($with(9, 1))->aircraftTypes() !== null, 'exactly 90% is enough');
    same(null, $stats($with(89, 11))->aircraftTypes());
    same(null, $stats($with(89, 11))->registrations(3));
    same(null, $stats([pirep()], names: new Names())->aircraftTypes());
});
test('passengers and cargo come from the matching bookings', function () use ($stats): void {
    $flights = array_map(static fn (int $i): array => pirep(['booking_id' => $i]), range(1, 10));
    $bookings = static fn (int $n): array => array_map(static fn (int $i): array => ['id' => $i, 'passengers' => 10, 'cargo' => 100], range(1, $n));
    same(100, $stats($flights, bookings: $bookings(10))->passengers());
    same(90, $stats($flights, bookings: $bookings(9))->passengers());
    same(null, $stats($flights, bookings: $bookings(8))->passengers());
    same(1000, $stats($flights, bookings: [...$bookings(10), ['id' => 77, 'cargo' => 5]])->cargo());
});
test('days use the pilot\'s time zone, also across a clock change', function () use ($stats): void {
    $late = [pirep(['departure_time' => '2026-06-10T22:30:00+00:00']), pirep(['departure_time' => '2026-06-11T10:00:00+00:00'])];
    same(1, $stats($late)->busiestDay()['count']);
    same(['day' => '2026-06-11', 'count' => 2], $stats($late, 'Europe/Athens')->busiestDay());
    $run = array_map(static fn (string $d): array => pirep(['departure_time' => "2026-$d:00+00:00"]), ['03-28T12:00', '03-29T12:00', '03-30T12:00', '04-02T12:00', '10-24T12:00', '10-25T12:00', '10-26T12:00', '10-27T12:00']);
    same(4, $stats($run, 'Europe/London')->longestRun());
    same(0, $stats([])->longestRun());
});
test('months are counted in UTC', function () use ($stats): void {
    $s = $stats([pirep(['departure_time' => '2026-02-28T23:30:00+00:00'])], 'Asia/Tokyo');
    same(2, $s->busiestMonth()['month']);
    same(1, $s->months()[1]);
});

$many = static fn (int $match, int $other, array $yes, array $no): array => [
    ...array_map(static fn (): array => pirep($yes), $match ? range(1, $match) : []),
    ...array_map(static fn (int $i): array => pirep($no + ['arrival_id' => 2]), $other ? range(1, $other) : []),
];
test('every title, exactly at its limit and just below', function () use ($stats, $many): void {
    $none = ['departure_time' => '2026-06-10T12:00:00+00:00', 'flight_time' => 120];
    foreach ([
        ['long_haul', 30, ['flight_time' => 360], ['flight_time' => 359]],
        ['night', 40, ['departure_time' => '2026-06-10T22:00:00+00:00'], ['departure_time' => '2026-06-10T06:00:00+00:00']],
        ['night', 40, ['departure_time' => '2026-06-10T05:59:00+00:00'], ['departure_time' => '2026-06-10T21:59:00+00:00']],
        ['weekend', 60, ['departure_time' => '2026-06-13T12:00:00+00:00'], ['departure_time' => '2026-06-12T12:00:00+00:00']],
        ['short_haul', 70, ['flight_time' => 89], ['flight_time' => 90]],
    ] as [$rule, $limit, $yes, $no]) {
        // Without aircraft names, so that everyone isn't a specialist.
        $at = $stats($many($limit, 100 - $limit, $yes + $none, $no + $none), names: new Names())->title();
        $below = $stats($many($limit - 1, 101 - $limit, $yes + $none, $no + $none), names: new Names())->title();
        same([$rule, $limit], [$at['rule'], $at['percent']]);
        same('all_rounder', $below['rule'], "just below $rule");
    }
    $explore = static fn (int $airports, int $flights): array => array_map(static fn (int $i): array => pirep(['arrival_id' => 50 + min($i, $airports)]), range(1, $flights));
    same('explorer', $stats($explore(6, 10), names: new Names())->title()['rule']);
    same('all_rounder', $stats($explore(5, 10), names: new Names())->title()['rule']);
    same('all_rounder', $stats($explore(9, 9), names: new Names())->title()['rule'], 'fewer than 10 flights');
    same('specialist', $stats($many(8, 2, ['aircraft_id' => 100], ['aircraft_id' => 102]))->title()['rule']);
    same('all_rounder', $stats($many(79, 21, ['aircraft_id' => 100], ['aircraft_id' => 102]))->title()['rule']);
});
test('titles need 5 flights and use the time zone of the pilot', function () use ($stats, $many): void {
    same(null, $stats($many(4, 0, [], []))->title());
    yes($stats($many(5, 0, [], []))->title() !== null, 'five flights are enough');
    $noon = $many(5, 0, ['departure_time' => '2026-06-10T12:00:00+00:00'], []);
    same('night', $stats($noon, 'Pacific/Auckland')->title()['rule']);
});
test('titles can be renamed, reordered and removed', function () use ($many, $names): void {
    $title = static fn (array $titles): ?array => (new YearStats($many(6, 0, ['flight_time' => 400], []), YEAR, $names, new DateTimeZone('UTC'), ['titles' => $titles] + Defaults::all()))->title();
    same('Ocean Hopper', $title([['rule' => 'long_haul', 'name' => 'Ocean Hopper', 'percent' => 30, 'minutes' => 360]])['name']);
    same('specialist', $title([['rule' => 'specialist', 'percent' => 80], ['rule' => 'long_haul', 'percent' => 30, 'minutes' => 360]])['rule']);
    same(null, $title([]));
});
test('activities need progress dated in the year', function () use ($stats): void {
    $flown = static fn (?array $entry): array => $stats([pirep()], 'UTC', ['activities' => [['id' => 5, 'name' => 'Tour']]], progress: $entry === null ? [] : [5 => $entry])->activities();
    $in = ['created_at' => '2026-03-01T10:00:00+00:00', 'updated_at' => '2026-03-02T10:00:00+00:00'];
    same([], $flown(null), 'a 404 means no progress');
    same([['name' => 'Tour', 'completed' => true]], $flown($in + ['status' => 'completed']));
    same(false, $flown($in + ['status' => 'in_progress'])[0]['completed']);
    same(false, $flown($in + ['status' => null])[0]['completed']);
    same([], $flown(['status' => 'completed', 'created_at' => '2025-03-01T10:00:00+00:00', 'updated_at' => '2025-04-01T10:00:00+00:00']));
    same(1, count($flown(['created_at' => '2025-12-30T10:00:00+00:00'] + $in)), 'started the year before');
});
test('badges of other years are left out', function () use ($stats): void {
    same(['First', 'Second'], $stats([], badges: [['name' => 'Second', 'earned_at' => '2026-05-01T00:00:00+00:00'], ['name' => 'First', 'earned_at' => '2026-02-01T00:00:00+00:00'], ['name' => 'Old', 'earned_at' => '2025-02-01T00:00:00+00:00'], ['name' => null, 'earned_at' => null]])->badges());
});
test('airports show the IATA code, and the ICAO code only if there is no other', function (): void {
    $names = new Names([1 => ['icao' => 'XAAA', 'iata' => 'XAA', 'name' => 'A'], 2 => ['icao' => 'XBBB', 'iata' => null, 'name' => 'B'], 3 => ['icao' => null, 'iata' => null, 'name' => 'C']]);
    same(['XAA', 'XBBB', null], [$names->airport(1)['code'], $names->airport(2)['code'], $names->airport(3)]);
});
test('networks are grouped as returned, without null', function () use ($stats): void {
    same([['name' => 'VATSIM', 'count' => 2], ['name' => 'Offline', 'count' => 1]], $stats([pirep(), pirep(['network' => 'Offline']), pirep(), pirep(['network' => null])])->networks());
});
test('routes count both directions together, without flights back to the same airport', function () use ($stats): void {
    $fly = static fn (int $from, int $to, int $minutes = 100): array => pirep(['departure_id' => $from, 'arrival_id' => $to, 'flight_time' => $minutes]);
    $s = $stats([$fly(1, 2), $fly(2, 1), $fly(1, 30), $fly(4, 30, 200), $fly(5, 5)]);
    same([['a' => 1, 'b' => 2, 'count' => 2], ['a' => 4, 'b' => 30, 'count' => 1], ['a' => 1, 'b' => 30, 'count' => 1]], $s->routes(), 'ties go to more flight time');
    same([1 => 3, 2 => 2, 30 => 2, 4 => 1, 5 => 1], $s->airportFlights());
    same([[1, 9], [1, 10]], array_map(static fn (array $r): array => [$r['a'], $r['b']], $stats([$fly(10, 1), $fly(9, 1)])->routes()), 'then to the lower ID');
    same([], $stats([$fly(5, 5)])->routes());
});
test('missing and impossible positions are no positions', function (): void {
    $at = static fn (mixed $lat, mixed $lon): ?array => (new Names([1 => ['icao' => 'XAAA', 'iata' => null, 'name' => 'A', 'lat' => $lat, 'lon' => $lon]]))->position(1);
    same(['lat' => -90.0, 'lon' => 180.0], $at(-90, 180));
    same(['lat' => 0.0, 'lon' => 12.5], $at(0, 12.5), 'on the equator');
    foreach ([[null, 5], [5, null], [91, 5], [5, -181], [0, 0], [0.0, 0.0], ['5', 5], [NAN, 5], [[], 5]] as [$lat, $lon]) {
        same(null, $at($lat, $lon));
    }
    $old = new Names([1 => ['icao' => 'XAAA', 'iata' => null, 'name' => 'A']]);
    same([null, false, 'XAAA'], [$old->position(1), $old->hasPositions(), $old->airport(1)['code']], 'a file from before the map');
});
