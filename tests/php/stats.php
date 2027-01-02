<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

use Debrief\Config\{Config, Defaults};
use Debrief\Stats\{AirlineYear, Names, YearStats};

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
        'departure_time' => '2026-06-10T12:00:00+00:00', 'flight_time' => 100, 'credits' => 110, 'distance' => 500, 'landing_rate' => -200,
        'network' => 'VATSIM', 'type' => 'scheduled', 'status' => 'accepted', 'deleted_at' => null];
}
$stats = static function (array $pireps, string $zone = 'UTC', array $options = [], mixed ...$more) use ($names): YearStats {
    $settings = array_replace_recursive(Defaults::all(), $options);
    // A list of titles replaces the standard one. Merging two lists would mix their rules.
    $settings['titles'] = $options['titles'] ?? $settings['titles'];
    return new YearStats($pireps, YEAR, $more['names'] ?? $names, new DateTimeZone($zone), $settings,
        $more['bookings'] ?? [], array_key_exists('progress', $more) ? $more['progress'] : [], $more['badges'] ?? [], $more['airline'] ?? []);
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
test('1,500 flights are counted like a few, and quickly', function () use ($stats): void {
    $start = microtime(true);
    $s = $stats(array_map(static fn (int $i): array => pirep(['departure_time' => gmdate('Y-m-d\TH:i:s\Z', gmmktime(0, 30, 0, 1, 1, 2026) + $i * 21000), 'landing_rate' => -100 - $i % 400]), range(0, 1499)));
    same([1500, 1500 * 110, 1500 * 500, 2], [$s->flights(), $s->minutes(), $s->distance(), $s->airportsVisited()]);
    same(1500, array_sum($s->months()));
    yes($s->title() !== null && microtime(true) - $start < 5, 'it takes too long');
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
    $s = $stats([pirep(['credits' => 61, 'distance' => 10]), pirep(['credits' => 59, 'distance' => null])]);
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
test('registrations come with the type code of their fleet, if it has one', function () use ($stats): void {
    $names = new Names([], [10 => ['name' => 'Jet One Cargo', 'code' => ' j1 '], 11 => ['name' => 'Balloon', 'code' => ''], 12 => ['name' => 'Kite', 'code' => null]],
        [100 => ['fleet_id' => 10, 'registration' => 'EX-AAA'], 101 => ['fleet_id' => 11, 'registration' => 'EX-BBB'], 102 => ['fleet_id' => 12, 'registration' => 'EX-CCC'], 103 => ['fleet_id' => 99, 'registration' => 'EX-DDD']]);
    $flown = static fn (int $aircraft, int $times): array => array_map(static fn (): array => pirep(['aircraft_id' => $aircraft]), range(1, $times));
    same([
        ['registration' => 'EX-AAA', 'code' => 'J1', 'count' => 4],
        ['registration' => 'EX-BBB', 'code' => null, 'count' => 3],
        ['registration' => 'EX-CCC', 'code' => null, 'count' => 2],
        ['registration' => 'EX-DDD', 'code' => null, 'count' => 1],
    ], $stats([...$flown(100, 4), ...$flown(101, 3), ...$flown(102, 2), ...$flown(103, 1)], names: $names)->registrations(4));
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
/** One rule with its standard limits, and no other that could hide it. */
$only = static fn (string $rule, array $limits = []): array => ['titles' => [
    $limits + (array_column(Defaults::all()['titles'], null, 'rule')[$rule] ?? throw new Exception("No standard for $rule")),
    ['rule' => 'all_rounder', 'name' => null],
]];
$alone = static fn (string $rule, array $pireps, string $zone = 'UTC', array $limits = [], array $options = [], mixed ...$more): ?array => $stats($pireps, $zone, $only($rule, $limits) + $options, ...$more)->title();
/** Checks that the rule fits, and with what. */
$fits = static function (string $rule, array $values, ?array $title, string $what = ''): void {
    same([$rule, ...array_values($values)], [$title['rule'], ...array_map(static fn (string $key): mixed => $title[$key], array_keys($values))], trim("$rule $what"));
};
$misses = static fn (?array $title, string $what): mixed => same('all_rounder', $title['rule'] ?? null, $what);
/** One flight on each of these days. */
$on = static fn (array $days, array $values = []): array => array_map(static fn (string $day): array => pirep(['departure_time' => "2026-{$day}T12:00:00+00:00"] + $values), array_values($days));

test('every share of flights, exactly at its limit and just below', function () use ($alone, $fits, $misses, $many): void {
    $none = ['departure_time' => '2026-06-10T12:00:00+00:00', 'flight_time' => 120];
    foreach ([
        ['long_haul', 30, ['flight_time' => 360], ['flight_time' => 359]],
        ['night', 40, ['departure_time' => '2026-06-10T22:00:00+00:00'], ['departure_time' => '2026-06-10T06:00:00+00:00']],
        ['night', 40, ['departure_time' => '2026-06-10T05:59:00+00:00'], ['departure_time' => '2026-06-10T21:59:00+00:00']],
        ['weekend', 60, ['departure_time' => '2026-06-13T12:00:00+00:00'], ['departure_time' => '2026-06-12T12:00:00+00:00']],
        ['short_haul', 70, ['flight_time' => 89], ['flight_time' => 90]],
        ['specialist', 80, ['aircraft_id' => 100], ['aircraft_id' => 102]],
        ['early_bird', 35, ['departure_time' => '2026-06-10T06:00:00+00:00'], ['departure_time' => '2026-06-10T05:59:59+00:00']],
        ['early_bird', 35, ['departure_time' => '2026-06-10T08:59:59+00:00'], ['departure_time' => '2026-06-10T09:00:00+00:00']],
        ['weekday', 90, ['departure_time' => '2026-06-12T23:59:59+00:00'], ['departure_time' => '2026-06-13T00:00:00+00:00']],
        ['weekday', 90, ['departure_time' => '2026-06-15T00:00:00+00:00'], ['departure_time' => '2026-06-14T23:59:59+00:00']],
        ['medium_haul', 70, ['flight_time' => 90], ['flight_time' => 89]],
        ['medium_haul', 70, ['flight_time' => 359], ['flight_time' => 360]],
        ['one_aircraft', 25, ['aircraft_id' => 100], ['aircraft_id' => null]],
        ['shuttle', 30, ['departure_id' => 7, 'arrival_id' => 8], ['departure_id' => 9, 'arrival_id' => 9]],
        ['soft_landing', 60, ['landing_rate' => -149], ['landing_rate' => -150]],
        ['one_month', 40, ['departure_time' => '2026-03-31T23:59:59+00:00'], []],
    ] as [$rule, $limit, $yes, $no]) {
        $options = $rule === 'one_aircraft' ? ['stats' => ['min_coverage' => 0]] : [];
        $flights = static function (int $match) use ($rule, $many, $yes, $no, $none): array {
            $all = $many($match, 100 - $match, $yes + $none, $no + $none);
            // The other flights must not be in one month, too.
            return $rule !== 'one_month' ? $all : array_map(static fn (array $f, int $i): array => $i < $match ? $f : ['departure_time' => sprintf('2026-%02d-10T12:00:00+00:00', 4 + $i % 9)] + $f, $all, array_keys($all));
        };
        $fits($rule, ['percent' => $limit], $alone($rule, $flights($limit), 'UTC', [], $options), 'at its limit');
        $misses($alone($rule, $flights($limit - 1), 'UTC', [], $options), "just below $rule");
    }
});
test('a value just below a limit is never rounded up to it, and shown numbers are rounded down', function () use ($alone, $fits, $misses, $many): void {
    $early = ['departure_time' => '2026-06-10T07:00:00+00:00'];
    $misses($alone('early_bird', $many(349, 651, $early, [])), '34.9%');
    $fits('early_bird', ['percent' => 35], $alone('early_bird', $many(359, 641, $early, [])), 'with 35.9%');
});
test('titles with a smallest number of flights', function () use ($alone, $misses, $fits): void {
    $explore = static fn (int $airports, int $flights): array => array_map(static fn (int $i): array => pirep(['arrival_id' => 50 + min($i, $airports)]), range(1, $flights));
    $fits('explorer', [], $alone('explorer', $explore(6, 10)));
    $misses($alone('explorer', $explore(5, 10)), 'too few airports');
    $misses($alone('explorer', $explore(9, 9)), 'explorer with 9 flights');
    $same = static fn (int $n): array => array_map(static fn (): array => pirep(), range(1, $n));
    foreach (['one_month', 'shuttle', 'one_aircraft'] as $rule) {
        $fits($rule, ['percent' => 100], $alone($rule, $same(10)), 'with 10 flights');
        $misses($alone($rule, $same(9)), "$rule with 9 flights");
        $fits($rule, [], $alone($rule, $same(9), 'UTC', ['flights' => 9]), 'with its own limit');
    }
    $fits('frequent', ['count' => 150, 'percent' => null], $alone('frequent', $same(150)));
    $misses($alone('frequent', $same(149)), '149 flights');
});
test('"Ever-Present" needs a flight in all 12 months, in UTC', function () use ($alone, $fits, $misses, $on): void {
    $days = array_map(static fn (int $month): string => sprintf('%02d-15', $month), range(1, 12));
    $fits('every_month', ['percent' => null, 'count' => null, 'month' => null], $alone('every_month', $on($days)));
    foreach ([0, 5, 11] as $gap) {
        $misses($alone('every_month', $on([...array_diff_key($days, [$gap => 1]), '03-16', '03-17'])), 'nothing in month ' . ($gap + 1));
    }
    // In Tokyo, this is already 1 March. The months of the year are counted in UTC.
    $february = [...$on(array_diff($days, ['02-15'])), pirep(['departure_time' => '2026-02-28T20:00:00+00:00'])];
    $fits('every_month', [], $alone('every_month', $february, 'Asia/Tokyo'));
});
test('"Streak Flyer" counts days in a row in the time zone of the pilot', function () use ($alone, $fits, $misses, $on): void {
    $run = static fn (int $days): array => array_map(static fn (int $day): string => sprintf('06-%02d', $day), range(1, $days));
    $fits('streak', ['count' => 10, 'percent' => null], $alone('streak', $on($run(10))));
    $misses($alone('streak', $on([...$run(9), '06-11', '06-12'])), 'a run of 9 days');
    $fits('streak', ['count' => 9], $alone('streak', $on($run(9)), 'UTC', ['days' => 9]));
    // 10 days in UTC. In Los Angeles, the first two flights are on the same day.
    $night = [pirep(['departure_time' => '2026-06-01T12:00:00+00:00']), pirep(['departure_time' => '2026-06-02T03:00:00+00:00']), ...$on(array_slice($run(10), 2))];
    $fits('streak', ['count' => 10], $alone('streak', $night));
    $misses($alone('streak', $night, 'America/Los_Angeles'), 'the same flights in Los Angeles');
});
test('"Turnaround Ace" counts the flights on days with several', function () use ($alone, $fits, $misses, $on): void {
    $single = static fn (int $n): array => array_map(static fn (int $day): string => sprintf('05-%02d', $day), range(1, $n));
    $fits('turnaround', ['percent' => 70], $alone('turnaround', $on(['03-01', '03-01', '03-01', '03-05', '03-05', '03-05', '03-05', ...$single(3)])), 'with more than 3 a day');
    $triple = ['03-01', '03-01', '03-01', '03-05', '03-05', '03-05'];
    $fits('turnaround', ['percent' => 40], $alone('turnaround', $on([...$triple, ...$single(9)])), 'exactly 6 of 15');
    $misses($alone('turnaround', $on([...$triple, ...$single(10)])), '6 of 16');
    $double = ['03-01', '03-01', '03-05', '03-05', '03-09', '03-09'];
    $misses($alone('turnaround', $on($double)), 'two flights a day');
    $fits('turnaround', ['percent' => 100], $alone('turnaround', $on($double), 'UTC', ['per_day' => 2]));
    // Three flights on one day in Athens, but on two days in UTC.
    $midnight = array_map(static fn (string $time): array => pirep(['departure_time' => "2026-06-$time:00+00:00"]), ['10T21:30', '11T09:00', '11T15:00', '20T12:00', '22T12:00']);
    $fits('turnaround', ['percent' => 60], $alone('turnaround', $midnight, 'Europe/Athens'));
    $misses($alone('turnaround', $midnight), 'the same flights in UTC');
});
test('"Whirlwind" names the busiest month of the slide', function () use ($stats, $alone, $fits, $only): void {
    $flights = [...array_map(static fn (): array => pirep(['departure_time' => '2026-10-31T23:30:00+00:00']), range(1, 4)), ...array_map(static fn (int $m): array => pirep(['departure_time' => "2026-0$m-10T12:00:00+00:00"]), range(1, 6))];
    $fits('one_month', ['month' => 10, 'percent' => 40], $alone('one_month', $flights, 'Asia/Tokyo'));
    $s = $stats($flights, 'Asia/Tokyo', $only('one_month'));
    same($s->busiestMonth()['month'], $s->title()['month']);
});
test('"Shuttle Star" counts both directions, and flights back to the same airport only in the total', function () use ($alone, $fits, $misses): void {
    $fly = static fn (int $from, int $to, int $n): array => array_map(static fn (): array => pirep(['departure_id' => $from, 'arrival_id' => $to]), range(1, $n));
    $others = [...$fly(3, 4, 2), ...$fly(5, 6, 2), ...$fly(7, 8, 2)];
    $fits('shuttle', ['percent' => 30], $alone('shuttle', [...$fly(1, 2, 2), ...$fly(2, 1, 1), ...$others, ...$fly(9, 9, 1)]));
    $misses($alone('shuttle', [...$fly(1, 2, 1), ...$fly(2, 1, 1), ...$others, ...$fly(9, 9, 2)]), '2 of 10');
    $misses($alone('shuttle', [...$fly(1, 2, 2), ...$fly(2, 1, 1), ...$others, ...$fly(9, 9, 2)]), '3 of 11, because circuits stay in the total');
    $misses($alone('shuttle', $fly(9, 9, 12)), 'only circuits');
});
test('"Globetrotter" counts whole trips around the Earth', function () use ($alone, $fits, $misses): void {
    $far = static fn (int $last): array => [pirep(['distance' => $last]), ...array_map(static fn (): array => pirep(['distance' => YearStats::EARTH_NM]), range(1, 4))];
    $fits('globetrotter', ['count' => 5, 'percent' => null], $alone('globetrotter', $far(YearStats::EARTH_NM)));
    $misses($alone('globetrotter', $far(YearStats::EARTH_NM - 1)), 'one mile less');
    $fits('globetrotter', ['count' => 5], $alone('globetrotter', $far(2 * YearStats::EARTH_NM - 1)), 'not yet 6 times');
    $misses($alone('globetrotter', array_map(static fn (): array => pirep(['distance' => null]), range(1, 20))), 'without distances');
});
/** One aircraft of each type: 101 is a T1, 102 a T2, and so on. */
$hangar = static fn (int $types, array $codes = []): Names => new Names(
    [],
    array_combine(range(1, $types), array_map(static fn (int $i): array => ['name' => "Fleet $i", 'code' => $codes[$i] ?? "T$i"], range(1, $types))),
    array_combine(range(101, 100 + $types), array_map(static fn (int $i): array => ['fleet_id' => $i, 'registration' => "EX-$i"], range(1, $types))),
);
test('"Fleet Hopper" counts types like the aircraft slide, and is skipped without enough names', function () use ($stats, $alone, $fits, $misses, $hangar, $only): void {
    $fly = static fn (int $n, int $unknown = 0): array => [...array_map(static fn (int $i): array => pirep(['aircraft_id' => 100 + $i]), range(1, $n)), ...array_map(static fn (): array => pirep(['aircraft_id' => 999]), $unknown ? range(1, $unknown) : [])];
    $fits('fleet_hopper', ['count' => 6, 'percent' => null], $alone('fleet_hopper', $fly(6), names: $hangar(6)));
    $misses($alone('fleet_hopper', $fly(5), names: $hangar(5)), '5 types');
    $misses($alone('fleet_hopper', $fly(6), names: $hangar(6, [2 => 't1'])), '6 fleets, but 5 types');
    $misses($alone('fleet_hopper', $fly(8), names: new Names()), 'no names at all');
    $fits('fleet_hopper', ['count' => 9], $alone('fleet_hopper', $fly(9, 1), names: $hangar(9)), 'with exactly 90% known');
    $misses($alone('fleet_hopper', $fly(8, 1), names: $hangar(8)), 'less than 90% known');
    $s = $stats($fly(7), 'UTC', $only('fleet_hopper'), names: $hangar(7));
    same(count($s->aircraftTypes()), $s->title()['count']);
});
test('"Tail Loyalist" is skipped without enough registrations', function () use ($alone, $fits, $misses, $hangar): void {
    $fly = static fn (int $unknown): array => [...array_map(static fn (): array => pirep(['aircraft_id' => 101]), range(1, 5)), ...array_map(static fn (int $i): array => pirep(['aircraft_id' => $i <= $unknown ? 999 : 100 + $i]), range(1, 5))];
    $fits('one_aircraft', ['percent' => 60], $alone('one_aircraft', $fly(0), names: $hangar(5)));
    $fits('one_aircraft', ['percent' => 50], $alone('one_aircraft', $fly(1), names: $hangar(5)), 'with exactly 90% known');
    $misses($alone('one_aircraft', $fly(2), names: $hangar(5)), '80% known');
    $misses($alone('one_aircraft', $fly(0), names: new Names()), 'no names');
});
test('"Feather Touch" looks only at landings that count', function () use ($alone, $fits, $misses): void {
    $land = static fn (?int ...$rates): array => array_map(static fn (?int $rate): array => pirep(['landing_rate' => $rate]), $rates);
    $fits('soft_landing', ['percent' => 60], $alone('soft_landing', $land(-149, -149, -1, -150, -900)));
    $misses($alone('soft_landing', $land(-149, -149, -150, -150, -900)), '2 of 5');
    $misses($alone('soft_landing', $land(-100, -100, -100, -100, null)), 'only 4 landings');
    $misses($alone('soft_landing', $land(-100, -100, -100, -100, 0, 12, null)), '0, positive and missing rates are no landings');
    $fits('soft_landing', ['percent' => 100], $alone('soft_landing', $land(-100, -100, -100, -100, -100, 0, 12, null, null)), 'a share of the landings that count, not of all flights');
    $fits('soft_landing', [], $alone('soft_landing', $land(-100, -100, -100, -100, null), 'UTC', ['landings' => 4]), 'with its own limit');
    $limit = ['stats' => ['landing_above_fpm' => -50]];
    $misses($alone('soft_landing', $land(-50, -50, -50, -100, -100, -100, -100), 'UTC', [], $limit), 'the VA leaves out -50, so only 4 are left');
    $fits('soft_landing', ['percent' => 60], $alone('soft_landing', $land(-50, -50, -51, -51, -51, -200, -200), 'UTC', [], $limit));
    $fits('soft_landing', [], $alone('soft_landing', $land(-149, -149, -149, -149, -149), 'UTC', ['fpm' => 150]), 'the limit means the same without a minus');
    $misses($alone('soft_landing', $land(-150, -150, -150, -150, -150), 'UTC', ['fpm' => 150]), 'exactly at it');
});
test('hours and weekdays use the time zone of the pilot, also around midnight', function () use ($alone, $fits, $misses, $many): void {
    $at = static fn (string $time): array => $many(5, 0, ['departure_time' => "2026-$time:00+00:00"], []);
    $fits('early_bird', ['percent' => 100], $alone('early_bird', $at('06-10T21:00'), 'Asia/Tokyo'), 'at 06:00 in Tokyo');
    $misses($alone('early_bird', $at('06-10T07:00'), 'Asia/Tokyo'), '16:00 in Tokyo');
    $fits('early_bird', [], $alone('early_bird', $at('03-27T08:30'), 'Europe/London'), 'before the clock change');
    $misses($alone('early_bird', $at('03-30T08:30'), 'Europe/London'), 'the same time in summer is 09:30');
    // Friday evening in UTC is already Saturday in Auckland, and Sunday evening already Monday.
    $fits('weekday', [], $alone('weekday', $at('06-12T20:00')));
    $misses($alone('weekday', $at('06-12T20:00'), 'Pacific/Auckland'), 'Saturday in Auckland');
    $fits('weekday', [], $alone('weekday', $at('06-14T20:00'), 'Pacific/Auckland'));
});
test('the standard order of the titles', function (): void {
    same(['long_haul', 'night', 'early_bird', 'shuttle', 'one_aircraft', 'explorer', 'fleet_hopper', 'soft_landing', 'weekend', 'streak', 'turnaround', 'one_month', 'globetrotter', 'frequent',
        'every_month', 'weekday', 'specialist', 'short_haul', 'medium_haul', 'all_rounder'], array_column(Defaults::all()['titles'], 'rule'));
});
test('pilots who fit several rules get the first one', function () use ($stats): void {
    // Always the same route and aircraft, early in the morning, from Monday to Friday, with soft landings.
    $flights = array_map(static fn (int $i): array => pirep(['departure_time' => sprintf('2026-06-%02dT07:00:00+00:00', 1 + $i % 5), 'landing_rate' => -90]), range(1, 20));
    $titles = Defaults::all()['titles'];
    $seen = [];
    while (($rule = $stats($flights, 'UTC', ['titles' => $titles])->title()['rule']) !== 'all_rounder') {
        $seen[] = $rule;
        $titles = array_values(array_filter($titles, static fn (array $title): bool => $title['rule'] !== $rule));
    }
    same(['early_bird', 'shuttle', 'one_aircraft', 'soft_landing', 'turnaround', 'one_month', 'weekday', 'specialist', 'medium_haul'], $seen);
});
test('a rule without its data is skipped, and the next one is tried', function () use ($stats): void {
    $flights = array_map(static fn (int $i): array => pirep(['landing_rate' => null, 'departure_time' => "2026-0{$i}-10T12:00:00+00:00"]), range(1, 9));
    $titles = array_map(static fn (string $rule): array => array_column(Defaults::all()['titles'], null, 'rule')[$rule], ['specialist', 'fleet_hopper', 'one_aircraft', 'soft_landing', 'medium_haul', 'all_rounder']);
    same('specialist', $stats($flights, 'UTC', ['titles' => $titles])->title()['rule']);
    same('medium_haul', $stats($flights, 'UTC', ['titles' => $titles], names: new Names())->title()['rule'], 'without names and landing rates');
});
test('titles need 5 flights and use the time zone of the pilot', function () use ($stats, $alone, $many): void {
    same(null, $stats($many(4, 0, [], []))->title());
    yes($stats($many(5, 0, [], []))->title() !== null, 'five flights are enough');
    $noon = $many(5, 0, ['departure_time' => '2026-06-10T12:00:00+00:00'], []);
    same('night', $alone('night', $noon, 'Pacific/Auckland')['rule']);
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
    // vAMSYS really sends "Complete". Its documentation has other spellings.
    foreach (['Complete', 'completed', 'complete', 'COMPLETED'] as $status) {
        same([['name' => 'Tour', 'completed' => true]], $flown($in + ['status' => $status]), $status);
    }
    foreach (['incomplete', 'Not completed', '', ['Complete'], 1] as $status) {
        same(false, $flown($in + ['status' => $status])[0]['completed'], json_encode($status));
    }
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
/** One activity as saved by ActivitiesFile, for flights from 1 to 2 in June unless something else is given. */
$activity = static fn (array $more = [], array $rule = []): array => $more + ['kind' => 'event', 'name' => 'Made-up Event', 'start' => '2026-06-01T00:00:00+00:00', 'end' => '2026-06-30T23:59:59+00:00', 'leeway' => 0, 'registration' => false, 'picture' => null, 'every_leg' => false,
    'rules' => [$rule + ['legs' => [['from' => [1], 'to' => [2], 'or' => false]], 'networks' => null, 'fleets' => null, 'landing' => null, 'distance' => null, 'ask' => false]]];
$took = static fn (array $activities, array $pireps, ?array $registered = [], array $rosters = []): ?array => $stats($pireps)->participation($activities, $registered, $rosters);
$joined = static fn (array $activity, array $pirep, ?array $registered = []): bool => $took([7 => $activity], [pirep($pirep)], $registered) !== null;

test('an activity counts when a flight fits its dates and airports', function () use ($activity, $joined): void {
    same([true, false, false], [$joined($activity(), []), $joined($activity(), ['arrival_id' => 3]), $joined($activity(), ['departure_id' => 2, 'arrival_id' => 1])]);
    foreach (['2026-06-01T00:00:00+00:00' => true, '2026-05-31T23:59:59+00:00' => false, '2026-06-30T23:59:59+00:00' => true, '2026-07-01T00:00:00+00:00' => false] as $time => $fits) {
        same($fits, $joined($activity(), ['departure_time' => $time]), $time);
    }
    same([true, false], [$joined($activity(['leeway' => 30]), ['departure_time' => '2026-05-31T23:30:00+00:00']), $joined($activity(['leeway' => 30]), ['departure_time' => '2026-05-31T23:29:00+00:00'])]);
    same(true, $joined($activity(['start' => null, 'end' => null]), []), 'without dates');
    $either = [['from' => [1, 5], 'to' => [1, 5], 'or' => true]];
    same([true, true, false], [$joined($activity([], ['legs' => $either]), ['departure_id' => 5, 'arrival_id' => 9]), $joined($activity([], ['legs' => $either]), ['departure_id' => 9, 'arrival_id' => 1]), $joined($activity([], ['legs' => $either]), ['departure_id' => 8, 'arrival_id' => 9])]);
    same([true, false], [$joined($activity([], ['legs' => [['from' => [], 'to' => [2], 'or' => false]]]), ['departure_id' => 99]), $joined($activity([], ['legs' => [['from' => [], 'to' => [3], 'or' => false]]]), [])], 'from anywhere');
    same(false, $joined($activity(), ['status' => 'rejected']), 'only flights that count');
});
test('an activity counts only with its network, aircraft, landing and distance', function () use ($activity, $joined): void {
    same([true, false, false], [$joined($activity([], ['networks' => ['vatsim', 'ivao']]), []), $joined($activity([], ['networks' => ['offline']]), []), $joined($activity([], ['networks' => ['vatsim']]), ['network' => null])]);
    same([true, false, false], [$joined($activity([], ['fleets' => [10]]), []), $joined($activity([], ['fleets' => [12]]), []), $joined($activity([], ['fleets' => [10]]), ['aircraft_id' => 999])], 'an unknown aircraft never fits');
    foreach ([[-200, -100, true], [-199, -100, false], [-300, -200, true], [-300, -201, false], [null, -100, true], [-300, null, true]] as [$min, $max, $fits]) {
        same($fits, $joined($activity([], ['landing' => [$min, $max]]), []), "$min to $max");
    }
    same(false, $joined($activity([], ['landing' => [-300, -100]]), ['landing_rate' => null]));
    same([true, true, false, false], array_map(static fn (array $range): bool => $joined($activity([], ['distance' => $range]), []), [[500, 900], [null, 500], [501, null], [1, 499]]));
    $leg = ['from' => [1], 'to' => [2], 'or' => false];
    same([true, false], [$joined($activity([], ['legs' => [$leg + ['aircraft' => 100]]]), []), $joined($activity([], ['legs' => [$leg + ['aircraft' => 101]]]), [])], 'rosters can name one aircraft');
    same([true, false], [$joined($activity([], ['legs' => [$leg + ['opens' => '2026-06-10T12:00:00+00:00']]]), []), $joined($activity([], ['legs' => [$leg + ['opens' => '2026-06-10T12:00:01+00:00']]]), [])], 'a leg that opens later');
    $teams = $activity();
    $teams['rules'] = [['networks' => ['ivao']] + $teams['rules'][0], ['networks' => ['vatsim']] + $teams['rules'][0]];
    same(true, $joined($teams, []), 'one of two teams is enough');
});
test('a registration is needed where the activity asks for one', function () use ($activity, $joined): void {
    $roster = $activity(['kind' => 'roster', 'registration' => true]);
    same([true, false, false], [$joined($roster, [], [7]), $joined($roster, [], [8]), $joined($roster, [], null)], 'not registered, or the list could not be loaded');
});
test('activities are counted by kind, and each only once', function () use ($activity, $took): void {
    $all = [1 => $activity(), 2 => $activity(['name' => 'Second']), 3 => $activity(['kind' => 'focus_airport']), 4 => $activity(['kind' => 'tour'], ['legs' => [['from' => [8], 'to' => [9], 'or' => false]]])];
    $result = $took($all, [pirep(), pirep(), pirep()]);
    same([['kind' => 'event', 'count' => 2, 'more' => false], ['kind' => 'focus_airport', 'count' => 1, 'more' => false]], $result['kinds'], 'kinds without any are left out');
    same(null, $took([], [pirep()]));
    same(null, $took($all, [pirep(['departure_id' => 77])]), 'nothing fits');
    same(null, $took($all, []), 'no flights');
});
test('the top activity: completed, then the most legs, then the latest', function () use ($activity, $took): void {
    $legs = static fn (int ...$to): array => array_map(static fn (int $id): array => ['from' => [1], 'to' => [$id], 'or' => false], $to);
    $fly = static fn (int $to, string $day = '10'): array => pirep(['arrival_id' => $to, 'departure_time' => "2026-06-{$day}T12:00:00+00:00"]);
    $tour = static fn (string $name, int ...$to): array => $activity(['kind' => 'tour', 'name' => $name, 'every_leg' => true], ['legs' => $legs(...$to)]);
    $flights = [$fly(2), $fly(3), $fly(4, '20')];
    $top = static fn (array $activities): array => array_intersect_key($took($activities, $flights)['top'], ['name' => 1, 'completed' => 1]);
    same(['name' => 'Short', 'completed' => true], $top([1 => $tour('Long', 2, 3, 4, 5), 2 => $tour('Short', 2, 3)]), 'completed wins');
    same(['name' => 'Three', 'completed' => true], $top([1 => $tour('Two', 2, 3), 2 => $tour('Three', 2, 3, 4)]));
    same(['name' => 'Half', 'completed' => false], $top([1 => $tour('Half', 2, 5)]));
    same(['name' => 'Later', 'completed' => true], $top([1 => $activity(['name' => 'Earlier']), 2 => $activity(['name' => 'Later'], ['legs' => $legs(4)])]));
    same('https://cdn.vamsys.xyz/x.jpg', $took([1 => $activity(['picture' => 'https://cdn.vamsys.xyz/x.jpg'])], $flights)['top']['picture']);
});
test('vAMSYS is asked only where a flight can\'t give the answer', function () use ($activity, $stats): void {
    $rank = static fn (array $more = [], array $rule = []): array => $activity($more, ['ask' => true] + $rule);
    $s = $stats([pirep(), pirep(['departure_time' => '2026-06-20T12:00:00+00:00', 'arrival_id' => 3])]);
    $all = [1 => $activity(), 2 => $rank(), 3 => $rank([], ['legs' => [['from' => [1], 'to' => [3], 'or' => false]]]), 4 => $rank([], ['legs' => [['from' => [8], 'to' => [9], 'or' => false]]]), 5 => $rank(['registration' => true])];
    same([3, 2], $s->activityQuestions($all, []), 'the latest first, and none that can\'t fit anyway');
    $entry = ['status' => 'completed', 'created_at' => '2026-06-10T14:00:00+00:00', 'updated_at' => '2026-06-10T14:00:00+00:00'];
    $events = static fn (array $answers): array => $s->participation($all, [], [], $answers)['kinds'][0];
    same(['kind' => 'event', 'count' => 3, 'more' => false], $events([2 => $entry, 3 => ['status' => 'in_progress'] + $entry]));
    same(['kind' => 'event', 'count' => 1, 'more' => false], $events([2 => null, 3 => null]), 'vAMSYS knows of no progress');
    same(['kind' => 'event', 'count' => 1, 'more' => false], $events([2 => ['created_at' => '2024-06-10T14:00:00+00:00', 'updated_at' => null] + $entry, 3 => null]), 'progress of another year');
    same(['kind' => 'event', 'count' => 2, 'more' => true], $events([2 => $entry]), 'one could not be asked, so there may be more');
    same(null, $s->participation([2 => $rank()], [], [], []), 'not asked, and nothing else: nothing to show');
    same(false, $s->participation([2 => $rank()], [], [], [2 => ['status' => 'in_progress'] + $entry])['top']['completed']);
    same(true, $s->participation([2 => $rank()], [], [], [2 => ['status' => 'Complete'] + $entry])['top']['completed'], 'as vAMSYS spells it');
    $many = array_fill(1, 40, $rank());
    same(10, count($s->activityQuestions($many, [])), 'never more than 10 requests');
    // With two teams, one that a flight can answer is enough.
    $teams = $activity();
    $teams['rules'][] = ['ask' => true] + $teams['rules'][0];
    same([], $s->activityQuestions([1 => $teams], []));
});
test('featured activities are compared with the flights, and only the others need an answer', function () use ($activity, $stats): void {
    $featured = ['activities' => array_map(static fn (int $id): array => ['id' => $id, 'name' => "Own name $id"], [1, 2, 3, 4, 5, 6])];
    $airline = [1 => $activity(), 2 => $activity(['kind' => 'tour', 'every_leg' => true], ['legs' => [['from' => [1], 'to' => [2], 'or' => false], ['from' => [2], 'to' => [3], 'or' => false]]]), 3 => $activity([], ['legs' => [['from' => [8], 'to' => [9], 'or' => false]]]), 4 => $activity(['registration' => true]), 5 => $activity([], ['ask' => true])];
    $with = static fn (?array $progress): YearStats => $stats([pirep()], 'UTC', $featured, progress: $progress, airline: $airline);
    same([4, 5, 6], $with([])->featuredQuestions(), 'a registration, a rank, and one that isn\'t in the airline data');
    $entry = ['status' => 'completed', 'created_at' => '2026-06-10T14:00:00+00:00', 'updated_at' => '2026-06-10T14:00:00+00:00'];
    same([['name' => 'Own name 1', 'completed' => true], ['name' => 'Own name 2', 'completed' => false], ['name' => 'Own name 4', 'completed' => true], ['name' => 'Own name 6', 'completed' => true]], $with([4 => $entry, 6 => $entry])->activities());
    same([], $with(null)->activities(), 'without an answer, the number would be wrong');
    same([1, 2, 3, 4, 5, 6], $stats([pirep()], 'UTC', $featured)->featuredQuestions(), 'without airline data, all are asked as before');
    same([6], $stats([pirep(['arrival_id' => 77])], 'UTC', $featured, airline: $airline)->featuredQuestions(), 'what can\'t fit isn\'t asked');
});
test('a featured tour with a registration is completed when every leg was flown, whatever vAMSYS calls it', function () use ($activity, $stats): void {
    $leg = static fn (int $from, int $to): array => ['from' => [$from], 'to' => [$to], 'or' => false];
    $tour = static fn (array $rule = []): array => [7 => $activity(['kind' => 'tour', 'every_leg' => true, 'registration' => true], $rule + ['legs' => [$leg(1, 2), $leg(2, 3)]])];
    $both = [pirep(), pirep(['departure_id' => 2, 'arrival_id' => 3])];
    $entry = ['created_at' => '2026-06-10T14:00:00+00:00', 'updated_at' => '2026-06-10T14:00:00+00:00'];
    $year = static fn (array $pireps, array $airline, array $progress): YearStats => $stats($pireps, 'UTC', ['activities' => [['id' => 7, 'name' => 'Tour']]], progress: $progress, airline: $airline);
    $completed = static fn (array $pireps, array $airline, ?string $status): ?bool => $year($pireps, $airline, [7 => ['status' => $status] + $entry])->activities()[0]['completed'] ?? null;
    foreach ([null, 'in_progress', 'something new'] as $status) {
        same(true, $completed($both, $tour(), $status), 'every leg was flown');
        same(false, $completed([pirep()], $tour(), $status), 'one leg is missing');
        same(false, $completed($both, $tour(['ask' => true]), $status), 'a condition that the flights can\'t answer');
    }
    same(true, $completed([pirep()], $tour(), 'completed'), 'vAMSYS knows better');
    same([7], $year($both, $tour(), [])->featuredQuestions(), 'vAMSYS still has to say whether the pilot was registered');
    same([], $year($both, $tour(), [])->activities(), 'no progress: not registered');
    same(true, $year($both, $tour(), [])->participation($tour(), [7], [])['top']['completed'], 'the slide with all activities says the same');
});
test('a personal roster counts if it was made in the year and one leg was flown afterwards', function () use ($took): void {
    $roster = static fn (string $made, int $to = 2): array => ['id' => 1, 'details' => [['departure' => ['airport_id' => 1], 'arrival' => ['airport_id' => $to]], ['departure' => ['airport_id' => 8], 'arrival' => ['airport_id' => 9]]], 'created_at' => $made];
    $count = static fn (array ...$rosters): ?array => $took([], [pirep()], [], $rosters);
    same([['kind' => 'personal_roster', 'count' => 1, 'more' => false]], $count($roster('2026-06-01T00:00:00+00:00'))['kinds']);
    same(null, $count($roster('2026-06-01T00:00:00+00:00'))['top'], 'it has no name to show');
    foreach ([$roster('2026-06-10T12:00:01+00:00'), $roster('2025-12-30T00:00:00+00:00'), $roster('2026-06-01T00:00:00+00:00', 3), ['details' => 'x'], ['created_at' => null, 'details' => []]] as $i => $wrong) {
        same(null, $count($wrong), (string) $i);
    }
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

/** Flights with these landing rates. */
$landed = static fn (array $rates): array => array_map(static fn (?int $rate): array => pirep(['landing_rate' => $rate]), $rates);
$compare = static fn (array $pireps, mixed $rate = -200.0, int $accepted = 1000, bool $enough = true, int $year = YEAR, array $options = []): ?array => $stats($pireps, 'UTC', $options)->comparison(new AirlineYear($year, $accepted, $rate, $enough));

test('the pilot\'s average landing rate is compared with the airline\'s', function () use ($landed, $compare): void {
    $softer = static fn (array $rates, mixed $airline = -200.0, array $options = []): ?int => $compare($landed($rates), $airline, options: $options)['softer'] ?? null;
    same(18, $softer(array_fill(0, 10, -164)), 'the example: -164 against -200');
    same(18, $softer([-100, -228, ...array_fill(0, 8, -164)]), 'the average decides, not each landing');
    same(5, $softer(array_fill(0, 10, -190)), 'exactly 5% softer');
    same(null, $softer([-191, ...array_fill(0, 9, -190)]), 'just below 5%');
    same(null, $softer(array_fill(0, 10, -200)), 'the same');
    same(null, $softer(array_fill(0, 10, -250)), 'harder');
    same(18, $softer(array_fill(0, 10, -163)), '18.5% is rounded down');
    same(5, $softer(array_fill(0, 20, -119), -125.5), 'the airline\'s average can have decimals');
    same(null, $softer(array_fill(0, 20, -119), -125.2));
});
test('the landing comparison needs enough landings, and an average of the airline', function () use ($landed, $compare): void {
    $softer = static fn (array $rates, mixed $airline = -200.0, array $options = []): ?int => $compare($landed($rates), $airline, options: $options)['softer'] ?? null;
    same(50, $softer(array_fill(0, 10, -100)));
    same(null, $softer(array_fill(0, 9, -100)), '9 landings');
    same(null, $softer([...array_fill(0, 9, -100), 0]), '0 is no landing');
    same(50, $softer([...array_fill(0, 18, -100), null, 0]), 'exactly 90% of the flights have a rate');
    same(null, $softer([...array_fill(0, 17, -100), null, 0]), 'just below');
    same(null, $softer([...array_fill(0, 17, -100), 300, null]), 'a positive rate doesn\'t count either');
    same(50, $softer(array_fill(0, 10, -100), options: ['stats' => ['landing_above_fpm' => -300]]), 'landings the VA leaves out still count here');
    foreach ([null, 0.0, 0, 150.5] as $none) {
        same(null, $softer(array_fill(0, 10, -1), $none), json_encode($none));
    }
});
test('the pilot\'s share of all flights', function () use ($compare): void {
    $share = static fn (int $flights, int $accepted): ?int => $compare(array_map(static fn (): array => pirep(['landing_rate' => null]), range(1, $flights)), accepted: $accepted)['one_in'] ?? null;
    same(84, $share(10, 840));
    same([84, 85], [$share(10, 844), $share(10, 845)], 'rounded to a whole number');
    same([200, null], [$share(10, 2004), $share(10, 2005)], 'not beyond 1 in 200');
    same(5, $share(100, 500), 'the largest share that the limit for small airlines allows');
});
test('nothing is compared in a small airline', function () use ($landed, $compare): void {
    $soft = static fn (int $flights): array => $landed(array_fill(0, $flights, -100));
    same(['softer' => 50, 'one_in' => 50], $compare($soft(10), accepted: 500));
    same(null, $compare($soft(10), accepted: 499), 'fewer than 500 flights');
    same(null, $compare($soft(10), enough: false), 'fewer than 20 pilots');
    same(['softer' => 50, 'one_in' => 5], $compare($soft(100), accepted: 500), 'exactly 20% of them');
    same(null, $compare($soft(101), accepted: 500), 'more than 20%');
});
test('the comparison is skipped without figures of this year, or if nothing fits', function () use ($landed, $compare, $stats): void {
    same(null, $stats($landed(array_fill(0, 10, -100)))->comparison(null));
    foreach ([YEAR - 1, YEAR + 1] as $year) {
        same(null, $compare($landed(array_fill(0, 10, -100)), year: $year), (string) $year);
    }
    same(null, $compare([]), 'no flights');
    same(null, $compare($landed(array_fill(0, 10, -300)), accepted: 9000), 'harder, and only 1 in 900');
    same(['softer' => null, 'one_in' => 100], $compare($landed(array_fill(0, 10, -300))), 'only what is flattering');
    same(['softer' => 50, 'one_in' => null], $compare($landed(array_fill(0, 10, -100)), accepted: 9000));
});
/** Comparisons on other slides: flights of 100 minutes, 120 credited ones and 600 NM, and an airline with 1,000 of them. */
$line = static function (string $of, array $airline, int $flights = 10, array $pirep = [], array $more = []) use ($stats): ?int {
    $flown = array_map(static fn (int $i): array => pirep($pirep + ['booking_id' => $i, 'flight_time' => 100, 'credits' => 120, 'distance' => 600]), range(1, $flights));
    return $stats($flown, ...$more)->$of(new AirlineYear(...$airline + ['year' => YEAR, 'accepted' => 1000, 'landingRate' => null, 'enoughPilots' => true]));
};
test('the average flight is compared with the airline\'s, from 5% on and rounded down', function () use ($line): void {
    $longer = static fn (?int $minutes, array $airline = [], int $flights = 10): ?int => $line('longerThanAverage', ['seconds' => $minutes === null ? null : $minutes * 60 * 1000] + $airline, $flights);
    same([20, 100], [$longer(100), $longer(60)]);
    same([9, null, null, null], [$longer(110), $longer(115), $longer(120), $longer(150)], 'only from 5%, and only longer');
    same([5, null], [$line('longerThanAverage', ['seconds' => intdiv(120 * 60 * 1000 * 100, 105)]), $line('longerThanAverage', ['seconds' => intdiv(120 * 60 * 1000 * 100, 105) + 10])], 'exactly 5%');
    same([null, null], [$longer(null), $longer(0)], 'vAMSYS has no flight time');
});
test('the airline\'s total is credited time, so the credited time of the pilot is compared with it', function () use ($line, $stats): void {
    $hour = ['seconds' => 60 * 60 * 1000];
    $both = static fn (array $pirep): array => [$line('longerThanAverage', $hour, pirep: $pirep), $line('longestInAverages', $hour, pirep: $pirep)];
    same([100, 2], $both([]));
    same([50, null], $both(['credits' => 90]), 'not the flight time of 100 minutes');
    // Without a credited time, a flight counts as 0. That makes the pilot's average lower, so it never flatters anybody.
    foreach ([null, 'x', -120, 24 * 60 + 1, 0] as $credits) {
        same([null, null], $both(['credits' => $credits]), json_encode($credits));
    }
    $airline = new AirlineYear(YEAR, 1000, null, true, seconds: 60 * 60 * 1000);
    $mixed = $stats([pirep(['flight_time' => 200, 'credits' => 180]), pirep(['credits' => null])]);
    same([50, 3], [$mixed->longerThanAverage($airline), $mixed->longestInAverages($airline)], '180 credited minutes on two flights');
});
test('the hours are the ones vAMSYS credits, so that they match the pilot\'s hours there', function () use ($stats): void {
    $minutes = static fn (?int ...$credits): int => $stats(array_map(static fn (?int $credited): array => pirep(['flight_time' => 100, 'credits' => $credited]), $credits))->minutes();
    same(225, $minutes(115, 110), 'with taxiing, if the airline counts it');
    same(215, $minutes(115, null), 'the flight time, where vAMSYS sends no credited time');
    same(200, $minutes(-5, 24 * 60 + 1), 'or a strange one');
    same(115, $minutes(115, 0), 'a flight that earns no hours');
    same(200, $minutes(0, 0), 'an airline that credits nothing at all still gets the time in the air');
    $long = $stats([pirep(['flight_time' => 200, 'credits' => 230]), pirep(['flight_time' => 210, 'credits' => 215])])->longestFlight();
    same(210, $long->minutes, 'the longest flight is still the longest in the air');
});
test('the share of the distance, and the longest flight', function () use ($line): void {
    $share = static fn (?int $distance): ?int => $line('shareOfDistance', ['distance' => $distance]);
    same([70, 2, 200, null, null], [$share(6000 * 70), $share(6000 * 2), $share(6000 * 200), $share(6000 * 201), $share(6000)]);
    same([null, null], [$share(null), $share(0)]);
    same(null, $line('shareOfDistance', ['distance' => 1000], pirep: ['distance' => null]), 'the pilot has none');
    $times = static fn (?int $minutes): ?int => $line('longestInAverages', ['seconds' => $minutes === null ? null : $minutes * 60 * 1000]);
    same([3, 2, 2, null, null, null], [$times(40), $times(41), $times(60), $times(61), $times(0), $times(null)], 'rounded down, from 2');
});
test('passengers and cargo of an average flight need the bookings', function () use ($line): void {
    $bookings = static fn (int $known): array => array_map(static fn (int $i): array => ['id' => $i, 'passengers' => 112, 'cargo' => 2240], range(1, $known));
    $more = static fn (string $of, array $airline, int $known = 10): ?int => $line($of, $airline, more: ['bookings' => $bookings($known)]);
    same([12, 12], [$more('morePassengersThanAverage', ['passengers' => 100_000]), $more('moreCargoThanAverage', ['cargo' => 2_000_000])]);
    same(12, $more('morePassengersThanAverage', ['passengers' => 100_000], 9), 'only flights with a known booking are in the average');
    same([null, null, null], [$more('morePassengersThanAverage', ['passengers' => 100_000], 8), $more('morePassengersThanAverage', ['passengers' => 110_000]), $more('moreCargoThanAverage', [])]);
});
test('no line in a small airline, or with figures of another year', function () use ($line, $stats): void {
    $good = ['seconds' => 3_600_000, 'distance' => 420_000];
    foreach (['longerThanAverage', 'shareOfDistance', 'longestInAverages'] as $of) {
        yes($line($of, $good) !== null, $of);
        foreach ([['enoughPilots' => false], ['accepted' => 499], ['year' => YEAR - 1]] as $wrong) {
            same(null, $line($of, $wrong + $good), $of . json_encode($wrong));
        }
        same(null, $line($of, ['accepted' => 1000, 'seconds' => 3_600_000, 'distance' => 9_000_000], 201), "$of: more than 20% of all flights");
        same([null, null], [$stats([pirep()])->$of(null), $stats([])->$of(new AirlineYear(YEAR, 1000, null, true, 1, 1, 1, 1))], $of);
    }
});
