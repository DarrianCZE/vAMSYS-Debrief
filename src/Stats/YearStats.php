<?php

declare(strict_types=1);

namespace Debrief\Stats;

use DateTimeZone;

/**
 * Everything the slides can ask about a year. Pure: no network, no clock, no files.
 * Ties are broken by more flight time, then by the lower ID, so results never change.
 */
final class YearStats
{
    public const EARTH_NM = 21639;
    private const DONE = ['completed', 'complete'];

    /** @var list<Flight> */
    private array $flights = [];

    /**
     * @param list<array<string, mixed>> $pireps as sent by vAMSYS
     * @param array<string, mixed> $options the "stats", "titles" and "activities" settings
     * @param list<array<string, mixed>> $bookings
     * @param array<int, array<string, mixed>>|null $progress by activity ID, or null if something is missing
     * @param list<array<string, mixed>> $badges
     * @param array<int, array<string, mixed>> $airline the airline's activities by ID, as saved by ActivitiesFile
     */
    public function __construct(
        array $pireps,
        public readonly int $year,
        private readonly Names $names,
        private readonly DateTimeZone $timezone,
        private readonly array $options,
        private readonly array $bookings = [],
        private readonly ?array $progress = [],
        private readonly array $badges = [],
        private readonly array $airline = [],
    ) {
        $seen = [];
        foreach ($pireps as $pirep) {
            $flight = Flight::fromPirep($pirep, $year, $options['stats']['statuses']);
            if ($flight !== null && !isset($seen[$flight->id])) {
                $seen[$flight->id] = true;
                $this->flights[] = $flight;
            }
        }
    }

    public function flights(): int
    {
        return count($this->flights);
    }

    /**
     * The hours vAMSYS credits, because pilots compare them with their hours there. In many airlines,
     * that includes taxiing. The time in the air is only used where vAMSYS credits nothing.
     */
    public function minutes(): int
    {
        return array_sum(array_map(static fn (Flight $f): int => $f->credited ?? $f->minutes, $this->flights))
            ?: array_sum(array_map(static fn (Flight $f): int => $f->minutes, $this->flights));
    }

    /** In nautical miles. */
    public function distance(): int
    {
        return array_sum(array_map(static fn (Flight $f): int => $f->distance, $this->flights));
    }

    public function airportsVisited(): int
    {
        $ids = [];
        foreach ($this->flights as $f) {
            $ids[$f->from] = $ids[$f->to] = true;
        }
        return count($ids);
    }

    /** @return array{id: int, count: int}|null departures and landings together */
    public function mainBase(): ?array
    {
        $airports = [];
        foreach ($this->flights as $f) {
            self::add($airports, $f->from, $f);
            self::add($airports, $f->to, $f);
        }
        return self::ranked($airports)[0] ?? null;
    }

    /** @return list<array{id: int, count: int}> by landings, without the main base */
    public function topAirports(int $limit): array
    {
        $base = $this->mainBase()['id'] ?? null;
        $airports = [];
        foreach ($this->flights as $f) {
            if ($f->to !== $base) {
                self::add($airports, $f->to, $f);
            }
        }
        return array_slice(self::ranked($airports), 0, $limit);
    }

    /**
     * Pairs of two different airports, both directions together, most flown first.
     *
     * @return list<array{a: int, b: int, count: int}> a is the lower ID
     */
    public function routes(): array
    {
        $routes = [];
        foreach ($this->flights as $f) {
            if ($f->from !== $f->to) {
                // Padded, so that a tie goes to the lower IDs in text order, too.
                self::add($routes, sprintf('%020d %020d', min($f->from, $f->to), max($f->from, $f->to)), $f);
            }
        }
        return array_map(static function (array $route): array {
            [$a, $b] = array_map(intval(...), explode(' ', (string) $route['id']));
            return ['a' => $a, 'b' => $b, 'count' => $route['count']];
        }, self::ranked($routes));
    }

    /** @return array<int, int> flights that started or landed there, by airport ID */
    public function airportFlights(): array
    {
        $airports = [];
        foreach ($this->flights as $f) {
            foreach (array_unique([$f->from, $f->to]) as $id) {
                $airports[$id] = ($airports[$id] ?? 0) + 1;
            }
        }
        return $airports;
    }

    /**
     * Whether enough flights have what a slide needs.
     *
     * @param callable(Flight): bool $known
     */
    public function covered(callable $known): bool
    {
        return $this->enough($this->count($known));
    }

    /**
     * By ICAO type code. A VA can have several fleets of one type, for example one for each livery or
     * airline, and they all count together. So the name of a single fleet would be wrong here.
     *
     * @return list<array{name: string, count: int}>|null null if too many names are missing
     */
    public function aircraftTypes(): ?array
    {
        $types = [];
        foreach ($this->flights as $f) {
            $type = $f->aircraftId === null ? null : $this->names->type($f->aircraftId);
            if ($type === null) {
                continue;
            }
            // Without a code, only the name of the fleet says what it is.
            self::add($types, strtoupper(trim($type['code'])) ?: $type['name'], $f);
        }
        if (!$this->covers($types)) {
            return null;
        }
        return array_map(static fn (array $type): array => ['name' => (string) $type['id'], 'count' => $type['count']], self::ranked($types));
    }

    /** @return list<array{registration: string, code: ?string, count: int}>|null with the ICAO type code, if the fleet has one */
    public function registrations(int $limit): ?array
    {
        $aircraft = [];
        foreach ($this->flights as $f) {
            if ($f->aircraftId !== null && $this->names->registration($f->aircraftId) !== null) {
                self::add($aircraft, $f->aircraftId, $f);
            }
        }
        if (!$this->covers($aircraft)) {
            return null;
        }
        return array_map(
            fn (array $a): array => [
                'registration' => (string) $this->names->registration((int) $a['id']),
                'code' => strtoupper(trim($this->names->type((int) $a['id'])['code'] ?? '')) ?: null,
                'count' => $a['count'],
            ],
            array_slice(self::ranked($aircraft), 0, $limit),
        );
    }

    /** @return list<int> flights in January to December, in UTC */
    public function months(): array
    {
        $months = array_fill(0, 12, 0);
        foreach ($this->flights as $f) {
            $months[(int) $f->departure->format('n') - 1]++;
        }
        return $months;
    }

    /** @return array{month: int, count: int}|null month from 1 to 12 */
    public function busiestMonth(): ?array
    {
        $months = [];
        foreach ($this->flights as $f) {
            self::add($months, (int) $f->departure->format('n'), $f);
        }
        $best = self::ranked($months)[0] ?? null;
        return $best === null ? null : ['month' => (int) $best['id'], 'count' => $best['count']];
    }

    /** @return array{day: string, count: int}|null day as Y-m-d in the pilot's time zone */
    public function busiestDay(): ?array
    {
        $best = self::ranked($this->days())[0] ?? null;
        if ($best === null) {
            return null;
        }
        $day = (string) $best['id'];
        return ['day' => substr($day, 0, 4) . '-' . substr($day, 4, 2) . '-' . substr($day, 6, 2), 'count' => $best['count']];
    }

    /** @return array<int|string, array{id: int|string, count: int, minutes: int}> flights of each day, in the pilot's time zone */
    private function days(): array
    {
        $days = [];
        foreach ($this->flights as $f) {
            self::add($days, $this->local($f, 'Ymd'), $f);
        }
        return $days;
    }

    /** The most days in a row with at least one flight, in the pilot's time zone. */
    public function longestRun(): int
    {
        $days = [];
        foreach ($this->flights as $f) {
            // Day numbers from UTC midnight, so a clock change can't break a run.
            $days[] = intdiv((int) strtotime($f->departure->setTimezone($this->timezone)->format('Y-m-d') . ' UTC'), 86400);
        }
        $days = array_unique($days);
        sort($days);
        $best = $run = 0;
        $previous = null;
        foreach ($days as $day) {
            $run = $previous !== null && $day === $previous + 1 ? $run + 1 : 1;
            $best = max($best, $run);
            $previous = $day;
        }
        return $best;
    }

    public function longestFlight(): ?Flight
    {
        return $this->best(static fn (Flight $a, Flight $b): int => $b->minutes <=> $a->minutes ?: $a->id <=> $b->id);
    }

    /**
     * Landings at or below the VA's limit are left out, because very soft ones are often a
     * technical fault. Rates are negative. The limit may be written as -50 or 50; both mean the same.
     */
    public function smoothestLanding(): ?Flight
    {
        return $this->best(
            static fn (Flight $a, Flight $b): int => $b->landingRate <=> $a->landingRate ?: $b->minutes <=> $a->minutes ?: $a->id <=> $b->id,
            $this->landingCounts(...),
        );
    }

    /**
     * The pilot and the airline's average. Only what is flattering, and nothing in a small airline.
     *
     * @return array{softer: ?int, one_in: ?int}|null softer in percent, rounded down. one_in: one of so many flights was the pilot's
     */
    public function comparison(?AirlineYear $airline): ?array
    {
        if (!$this->isComparable($airline)) {
            return null;
        }
        $facts = ['softer' => $this->softerThan($airline->landingRate), 'one_in' => self::oneIn($airline->accepted, $this->flights())];
        return $facts === ['softer' => null, 'one_in' => null] ? null : $facts;
    }

    /** How much longer the pilot's average flight was than the airline's, in percent. Both in credited time, because vAMSYS has no other total. A missing one counts as 0, which never flatters. */
    public function longerThanAverage(?AirlineYear $airline): ?int
    {
        return $this->isComparable($airline) ? self::more(array_sum(array_map(static fn (Flight $f): int => $f->credited ?? 0, $this->flights)) * 60, $this->flights(), $airline->seconds, $airline->accepted) : null;
    }

    /** One of so many nautical miles of the airline was the pilot's. */
    public function shareOfDistance(?AirlineYear $airline): ?int
    {
        return $this->isComparable($airline) ? self::oneIn($airline->distance, $this->distance()) : null;
    }

    /** How many more passengers the pilot carried on an average flight, in percent. */
    public function morePassengersThanAverage(?AirlineYear $airline): ?int
    {
        return $this->isComparable($airline) ? $this->moreBooked('passengers', $airline->passengers, $airline->accepted) : null;
    }

    /** The same for cargo. */
    public function moreCargoThanAverage(?AirlineYear $airline): ?int
    {
        return $this->isComparable($airline) ? $this->moreBooked('cargo', $airline->cargo, $airline->accepted) : null;
    }

    /** The pilot's longest flight was so many times as long as the airline's average one. */
    public function longestInAverages(?AirlineYear $airline): ?int
    {
        $longest = $this->longestFlight();
        if ($longest === null || !$this->isComparable($airline) || !$airline->seconds) {
            return null;
        }
        $times = intdiv(($longest->credited ?? 0) * 60 * $airline->accepted, $airline->seconds);
        return $times >= 2 ? $times : null;
    }

    /** @phpstan-assert-if-true !null $airline */
    private function isComparable(?AirlineYear $airline): bool
    {
        return $airline !== null && $airline->year === $this->year && $this->flights() > 0 && $airline->isSafeFor($this->flights());
    }

    /** Rounded to a whole number. Only from 1 in 2 to 1 in 200. */
    private static function oneIn(?int $all, int $own): ?int
    {
        $oneIn = $all === null || $own <= 0 ? 0 : intdiv(2 * $all + $own, 2 * $own);
        return $oneIn >= 2 && $oneIn <= 200 ? $oneIn : null;
    }

    /** How much higher the pilot's average is, in percent and rounded down. Only from 5% on. Without fractions, so that nothing is rounded before. */
    private static function more(int $sum, int $flights, ?int $airlineSum, int $airlineFlights): ?int
    {
        if (!$airlineSum || $airlineSum < 0 || $flights === 0 || $airlineFlights === 0) {
            return null;
        }
        $average = $airlineSum * $flights;
        $more = $sum * $airlineFlights - $average;
        return $more * 100 >= 5 * $average ? intdiv($more * 100, $average) : null;
    }

    private function moreBooked(string $field, ?int $airlineSum, int $airlineFlights): ?int
    {
        $booked = $this->booked($field);
        // The average covers only the flights whose booking is known.
        return $booked === null ? null : self::more(array_sum($booked), count($booked), $airlineSum, $airlineFlights);
    }

    /**
     * How many activities of each kind the pilot took part in, and the top one.
     *
     * @param array<int, array<string, mixed>> $activities of the airline, by ID
     * @param list<int>|null $registered
     * @param list<array<string, mixed>> $rosters
     * @param array<int, array<string, mixed>|null> $answers to activityQuestions()
     * @return array<string, mixed>|null see Participation
     */
    public function participation(array $activities, ?array $registered, array $rosters, array $answers = []): ?array
    {
        return (new Participation($this->flights, $this->names, $this->year))->count($activities, $registered, $rosters, $answers);
    }

    /**
     * @param array<int, array<string, mixed>> $activities
     * @param list<int>|null $registered
     * @return list<int> the few activities whose conditions a flight can't answer
     */
    public function activityQuestions(array $activities, ?array $registered): array
    {
        return (new Participation($this->flights, $this->names, $this->year))->questions($activities, $registered);
    }

    /** All negative rates count, also those the VA leaves out elsewhere: the airline's average has them, too. */
    private function softerThan(?float $average): ?int
    {
        $landed = static fn (Flight $f): bool => $f->landingRate !== null && $f->landingRate < 0;
        $landings = $this->count($landed);
        if ($average === null || $average >= 0 || $landings < 10 || !$this->covered($landed)) {
            return null;
        }
        $sum = array_sum(array_map(static fn (Flight $f): int => $landed($f) ? -$f->landingRate : 0, $this->flights));
        // In hundredths of a foot per minute and for all landings together, so that only whole numbers are compared.
        $airline = (int) round(-$average * 100) * $landings;
        $less = $airline - $sum * 100;
        return $airline > 0 && $less * 100 >= 5 * $airline ? intdiv($less * 100, $airline) : null;
    }

    private function landingCounts(Flight $flight): bool
    {
        return $flight->landingRate !== null && $flight->landingRate < -abs($this->options['stats']['landing_above_fpm']);
    }

    public function passengers(): ?int
    {
        return $this->bookedSum('passengers');
    }

    /** In kilograms. */
    public function cargo(): ?int
    {
        return $this->bookedSum('cargo');
    }

    /** @return list<array{name: string, count: int}> */
    public function networks(): array
    {
        $networks = [];
        foreach ($this->flights as $f) {
            if ($f->network !== null) {
                self::add($networks, $f->network, $f);
            }
        }
        return array_map(static fn (array $n): array => ['name' => (string) $n['id'], 'count' => $n['count']], self::ranked($networks));
    }

    /** @return list<array{name: string, completed: bool}> featured activities flown this year */
    public function activities(): array
    {
        $flown = [];
        foreach ($this->progress === null ? [] : $this->options['activities'] as $activity) {
            [$completed, $ask] = $this->featured($activity['id']);
            if (!$ask) {
                if ($completed !== null) {
                    $flown[] = ['name' => $activity['name'], 'completed' => $completed];
                }
                continue;
            }
            $entry = $this->progress[$activity['id']] ?? null;
            if ($entry !== null && ($this->inYear($entry['created_at'] ?? null) || $this->inYear($entry['updated_at'] ?? null))) {
                // The status isn't always "completed" after the last leg, so the flights count as well, as on the slide with all activities.
                $flown[] = ['name' => $activity['name'], 'completed' => $completed === true || in_array($entry['status'] ?? null, self::DONE, true)];
            }
        }
        return $flown;
    }

    /** @return list<int> featured activities that the flights don't answer */
    public function featuredQuestions(): array
    {
        return array_values(array_filter(array_column($this->options['activities'], 'id'), fn (int $id): bool => $this->featured($id)[1]));
    }

    /** @return array{?bool, bool} see Participation::judge(). Without the activity in the airline data, vAMSYS is asked */
    private function featured(int $id): array
    {
        return isset($this->airline[$id]) ? (new Participation($this->flights, $this->names, $this->year))->judge($id, $this->airline[$id]) : [null, true];
    }

    /** @return list<string> names of the badges earned this year, oldest first */
    public function badges(): array
    {
        $names = [];
        foreach ($this->badges as $badge) {
            if (is_string($badge['name'] ?? null) && $this->inYear($badge['earned_at'] ?? null)) {
                $names[] = $badge['name'];
            }
        }
        return array_reverse($names);
    }

    /**
     * The first rule that fits. Numbers are rounded down, and month is from 1 to 12.
     *
     * @return array{rule: string, name: ?string, percent: ?int, count: ?int, month: ?int}|null null with fewer than 5 flights
     */
    public function title(): ?array
    {
        if ($this->flights() < 5) {
            return null;
        }
        foreach ($this->options['titles'] as $title) {
            $values = $this->fits($title);
            if ($values !== null) {
                return ['rule' => $title['rule'], 'name' => $title['name'] ?? null] + $values + ['percent' => null, 'count' => null, 'month' => null];
            }
        }
        return null;
    }

    /**
     * @param array<string, mixed> $title a rule with its limits
     * @return array<string, int>|null the numbers for its text, or null if it doesn't fit or its data is missing
     */
    private function fits(array $title): ?array
    {
        $total = $this->flights();
        // Whole numbers only: rounding could push a value over the limit.
        $share = static fn (?int $count, ?int $of = null): ?array => $count !== null && $count * 100 >= $title['percent'] * ($of ?? $total) ? ['percent' => intdiv($count * 100, $of ?? $total)] : null;
        $atLeast = static fn (?int $count, int $limit): ?array => $count !== null && $count >= $limit ? ['count' => $count] : null;
        $enough = $total >= ($title['flights'] ?? 0);
        switch ($title['rule']) {
            case 'long_haul':
                return $share($this->count(static fn (Flight $f): bool => $f->minutes >= $title['minutes']));
            case 'medium_haul':
                return $share($this->count(static fn (Flight $f): bool => $f->minutes >= $title['minutes'] && $f->minutes < $title['under']));
            case 'short_haul':
                return $share($this->count(static fn (Flight $f): bool => $f->minutes < $title['minutes']));
            case 'night':
                return $share($this->count(fn (Flight $f): bool => in_array((int) $this->local($f, 'G'), [22, 23, 0, 1, 2, 3, 4, 5], true)));
            case 'early_bird':
                return $share($this->count(fn (Flight $f): bool => in_array((int) $this->local($f, 'G'), [6, 7, 8], true)));
            case 'weekend':
                return $share($this->count(fn (Flight $f): bool => (int) $this->local($f, 'N') >= 6));
            case 'weekday':
                return $share($this->count(fn (Flight $f): bool => (int) $this->local($f, 'N') <= 5));
            case 'explorer':
                return $enough ? $share(count(array_unique(array_map(static fn (Flight $f): int => $f->to, $this->flights)))) : null;
            case 'shuttle':
                return $enough ? $share($this->routes()[0]['count'] ?? null) : null;
            case 'one_aircraft':
                return $enough ? $share($this->registrations(1)[0]['count'] ?? null) : null;
            case 'specialist':
                return $share($this->aircraftTypes()[0]['count'] ?? null);
            case 'fleet_hopper':
                $types = $this->aircraftTypes();
                return $atLeast($types === null ? null : count($types), $title['types']);
            case 'soft_landing':
                $landings = $this->count($this->landingCounts(...));
                $soft = $this->count(fn (Flight $f): bool => $this->landingCounts($f) && $f->landingRate > -abs($title['fpm']));
                return $landings >= $title['landings'] ? $share($soft, $landings) : null;
            case 'streak':
                return $atLeast($this->longestRun(), $title['days']);
            case 'turnaround':
                $busy = array_filter(array_column($this->days(), 'count'), static fn (int $flights): bool => $flights >= $title['per_day']);
                return $share(array_sum($busy));
            case 'one_month':
                $best = $this->busiestMonth();
                $fits = $enough ? $share($best['count'] ?? null) : null;
                return $fits === null ? null : $fits + ['month' => $best['month']];
            case 'every_month':
                return min($this->months()) > 0 ? [] : null;
            case 'globetrotter':
                return $atLeast(intdiv($this->distance(), self::EARTH_NM), $title['laps']);
            case 'frequent':
                return $atLeast($total, $title['flights']);
            case 'all_rounder':
                return [];
            default:
                return null;
        }
    }

    private function bookedSum(string $field): ?int
    {
        $booked = $this->booked($field);
        return $booked === null ? null : array_sum($booked);
    }

    /** @return list<int>|null one value for each flight with a known booking, or null if too many are missing */
    private function booked(string $field): ?array
    {
        $byId = [];
        foreach ($this->bookings as $booking) {
            if (is_int($booking['id'] ?? null) && is_int($booking[$field] ?? null)) {
                $byId[$booking['id']] = $booking[$field];
            }
        }
        $matched = array_filter($this->flights, static fn (Flight $f): bool => $f->bookingId !== null && isset($byId[$f->bookingId]));
        if (!$this->enough(count($matched))) {
            return null;
        }
        return array_values(array_map(static fn (Flight $f): int => $byId[$f->bookingId], $matched));
    }

    private function inYear(mixed $time): bool
    {
        return Flight::time($time)?->format('Y') === (string) $this->year;
    }

    private function local(Flight $flight, string $format): string
    {
        return $flight->departure->setTimezone($this->timezone)->format($format);
    }

    /** @param callable(Flight): bool $matches */
    private function count(callable $matches): int
    {
        return count(array_filter($this->flights, $matches));
    }

    /** @param array<array{count: int}> $groups */
    private function covers(array $groups): bool
    {
        return $this->enough(array_sum(array_column($groups, 'count')));
    }

    private function enough(int $known): bool
    {
        return $known > 0 && $known * 100 >= $this->options['stats']['min_coverage'] * $this->flights();
    }

    /**
     * @param callable(Flight, Flight): int $order
     * @param (callable(Flight): bool)|null $filter
     */
    private function best(callable $order, ?callable $filter = null): ?Flight
    {
        $flights = $filter === null ? $this->flights : array_values(array_filter($this->flights, $filter));
        usort($flights, $order);
        return $flights[0] ?? null;
    }

    /** @param array<int|string, array{id: int|string, count: int, minutes: int}> $groups */
    private static function add(array &$groups, int|string $key, Flight $flight): void
    {
        $groups[$key] ??= ['id' => $key, 'count' => 0, 'minutes' => 0];
        $groups[$key]['count']++;
        $groups[$key]['minutes'] += $flight->minutes;
    }

    /**
     * @param array<int|string, array{id: int|string, count: int, minutes: int}> $groups
     * @return list<array{id: int|string, count: int, minutes: int}>
     */
    private static function ranked(array $groups): array
    {
        usort($groups, static fn (array $a, array $b): int => $b['count'] <=> $a['count'] ?: $b['minutes'] <=> $a['minutes'] ?: $a['id'] <=> $b['id']);
        return $groups;
    }
}
