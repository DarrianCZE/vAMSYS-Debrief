<?php

declare(strict_types=1);

namespace Debrief\Demo;

use DateTimeImmutable;
use DateTimeZone;
use Debrief\Config\Defaults;
use Debrief\Stats\{AirlineYear, Names};
use Random\Engine\Mt19937;
use Random\Randomizer;

/**
 * Made-up pilots of a fictional VA, in the format vAMSYS sends. They go through the
 * same statistics as real flights. The same pilot always gets the same flights.
 */
final class DemoPilots
{
    public const VA = 'Example Virtual';

    /** ID => [first name, what the pilot is good for] */
    public const PILOTS = [
        'alex' => ['Alex', 'Frequent flyer, 148 flights'],
        'sam' => ['Sam', 'Only 2 flights'],
        'kim' => ['Kim', 'No flights'],
        'robin' => ['Robin', 'No landing data'],
        'jo' => ['Jo', 'Without airline data (no names)'],
        'max' => ['Maximiliana-Alexandrina', 'Long names everywhere, 1,500 flights'],
    ];

    /** Made-up airports: ICAO code, IATA code, name, longitude and latitude. The first one is the base. */
    private const AIRPORTS = [
        501 => ['XEXA', 'QEX', 'Example Central International', 12.65, 55.6],
        502 => ['XNOR', 'QNP', 'Northport Regional', 0.1, 51.5],
        503 => ['XHAR', 'QHB', 'Harbour City International', 24.9, 60.3],
        504 => ['XALP', 'QAV', 'Alpine Valley', 6.1, 46.2],
        505 => ['XISL', 'QCI', 'Coral Island', 25.2, 35.3],
        506 => ['XLAK', 'QLS', 'Lakeside Municipal', 11.1, 60.2],
        507 => ['XDES', 'QDS', 'Desert Springs International', -3.6, 40.5],
        508 => ['XFJO', 'QFJ', 'Fjordhaven', 18.9, 69.7],
        509 => ['XBAY', 'QCB', 'Crescent Bay', 2.7, 39.6],
        510 => ['XFAR', 'QFP', 'Farewell Point', -16.3, 28.0],
        511 => ['XOLD', 'QOT', 'Old Town', 17.9, 59.7],
        512 => ['XSUN', 'QSC', 'Sunny Coast Gateway', 12.2, 41.8],
    ];

    /** VAs choose these names themselves, and some are long. */
    private const LONG_NAMES = [
        'airports' => [
            501 => 'Example Central Maximilian von Hohenstein International Airport',
            502 => 'Northport–Saint Magnus and the Isles Regional Airport',
            503 => 'Harbour City International Airport (Terminal 2)',
            505 => 'Coral Island Princess Alexandra Memorial Airport',
            510 => 'Farewell Point Intercontinental Airport',
        ],
        'fleets' => [1 => 'Airbus A320-271neo (Sharklets)', 2 => 'Boeing 737-800 Winglets Long Range', 3 => 'Airbus A220-300 Regional Fleet'],
    ];

    /** Other places for the same airports, so that one pilot flies all over the world. */
    private const WORLD = [
        504 => [140.4, 35.8], 505 => [103.9, 1.4], 507 => [55.4, 25.3], 508 => [-22.6, 64.0],
        509 => [-46.5, -23.4], 510 => [-73.8, 40.6], 512 => [18.6, -34.0],
    ];

    private const FLEETS = [
        1 => ['A320neo', 'A20N'],
        2 => ['737-800', 'B738'],
        3 => ['A220-300', 'BCS3'],
        4 => ['787-9', 'B789'],
    ];

    /** Only for the pilots of fleet_hopper and specialist, who need more than three types or aircraft. */
    private const MORE_FLEETS = [5 => ['E190-E2', 'E290'], 6 => ['ATR 72-600', 'AT76'], 7 => ['CRJ900', 'CRJ9']];
    private const MORE_AIRCRAFT = [613 => [5, 'LIM'], 614 => [6, 'ROW'], 615 => [7, 'SKY'], 616 => [1, 'FIN'], 617 => [1, 'HAL'], 618 => [1, 'OAK']];

    /** One pilot for each title, in the standard order. Their flights go through the same rules as all others. @return array<string, string> ID => rule */
    public static function forTitles(): array
    {
        $rules = array_column(Defaults::all()['titles'], 'rule');
        return array_combine(array_map(static fn (string $rule): string => "title-$rule", $rules), $rules);
    }

    /** @return array<string, mixed>|null everything the statistics need */
    public static function get(string $id, int $year): ?array
    {
        $title = self::forTitles()[$id] ?? null;
        if (!isset(self::PILOTS[$id]) && $title === null) {
            return null;
        }
        $random = new Randomizer(new Mt19937(crc32($id)));
        $pireps = $title !== null ? self::flightsForTitle($title, $year) : match ($id) {
            'alex' => self::flights($random, $year, 148, 0.5),
            'sam' => self::flights($random, $year, 2, 0.0),
            'kim' => [],
            'robin' => array_map(
                static fn (array $p): array => ['landing_rate' => null, 'type' => 'claim'] + $p,
                self::flights($random, $year, 34, 0.05),
            ),
            'jo' => self::flights($random, $year, 61, 0.1),
            'max' => self::flights($random, $year, 1500, 0.2, true),
        };
        return [
            'first_name' => self::PILOTS[$id][0] ?? 'Charlie',
            'pireps' => $id === 'kim' ? [] : [...$pireps, ...self::notCounted($year)],
            'bookings' => array_map(static fn (array $p): array => [
                'id' => $p['booking_id'],
                'pirep_id' => $p['id'],
                'passengers' => 60 + $p['id'] % 120,
                'cargo' => 900 + $p['id'] % 2100,
            ], $pireps),
            'progress' => $id === 'alex' || $id === 'max' ? [
                101 => ['status' => 'completed', 'created_at' => "$year-06-01T10:00:00+00:00", 'updated_at' => "$year-07-20T10:00:00+00:00"],
                102 => ['status' => 'in_progress', 'created_at' => "$year-11-02T10:00:00+00:00", 'updated_at' => "$year-12-01T10:00:00+00:00"],
            ] : [],
            'badges' => [
                ['name' => 'Night Shift', 'earned_at' => "$year-11-05T10:00:00+00:00"],
                ['name' => 'Century Club', 'earned_at' => "$year-09-12T10:00:00+00:00"],
                ['name' => 'First Flight', 'earned_at' => ($year - 2) . '-03-01T10:00:00+00:00'],
            ],
            'names' => $id === 'jo' ? new Names() : self::names($id === 'max', $id === 'max' || $title === 'long_haul', $title !== null),
        ];
    }

    /** What the whole made-up airline did in the year. Without downloaded airline data, there are no totals either. */
    public static function airline(string $id, int $year): ?AirlineYear
    {
        return $id === 'jo' ? null : new AirlineYear($year, 12432, -254.0, true, seconds: 89_200_000, distance: 8_701_000, passengers: 1_225_000, cargo: 24_000_000);
    }

    /** Every kind of activity the pilot took part in. @return array<string, mixed>|null */
    public static function participation(string $id): ?array
    {
        $kinds = static fn (array $counts, string $more = ''): array => array_map(static fn (string $kind, int $count): array => ['kind' => $kind, 'count' => $count, 'more' => $kind === $more], array_keys($counts), $counts);
        $file = DEBRIEF_ROOT . '/public/' . DEBRIEF_ASSETS . '/demo/banner.svg';
        $banner = ['src' => 'data:image/svg+xml;base64,' . base64_encode((string) @file_get_contents($file)), 'width' => 1800, 'height' => 1200];
        return match ($id) {
            'jo' => null,
            'max' => ['kinds' => $kinds(['event' => 96, 'focus_airport' => 31, 'tour' => 18, 'roster' => 12, 'personal_roster' => 11, 'community_challenge' => 8, 'curated_roster' => 6, 'slotted_event' => 4, 'community_goal' => 1], 'roster'),
                'top' => ['name' => 'Around the Northern Lights and the Midnight Sun Challenge', 'completed' => false, 'picture' => $banner]],
            'robin' => ['kinds' => $kinds(['personal_roster' => 4]), 'top' => null],
            'sam' => ['kinds' => $kinds(['event' => 3, 'tour' => 1]), 'top' => ['name' => 'Bush Trip', 'completed' => true, 'picture' => null]],
            default => ['kinds' => $kinds(['event' => 12, 'tour' => 5, 'focus_airport' => 3, 'roster' => 2, 'community_goal' => 1]), 'top' => ['name' => 'Summer Island Tour', 'completed' => true, 'picture' => $banner]],
        };
    }

    /** Settings a demo VA would have. @return array<string, mixed> */
    public static function settings(): array
    {
        return [
            'va' => ['privacy_url' => 'https://example.com/privacy', 'timezone' => 'UTC'],
            'activities' => [
                ['id' => 101, 'name' => 'Summer Island Tour'],
                ['id' => 102, 'name' => 'Northern Lights Challenge'],
                ['id' => 103, 'name' => 'Bush Trip'],
            ],
            'thanks' => [
                'message' => 'Thank you for every flight, every greaser and every story in the chat. See you in the skies!',
                'signed' => 'The Example Virtual team',
            ],
            'button' => ['label' => 'Join our Discord', 'url' => 'https://example.com/discord'],
        ];
    }

    public static function names(bool $long = false, bool $world = false, bool $more = false): Names
    {
        $aircraft = [];
        foreach (['NTA', 'RVB', 'PDO', 'KEL', 'WXS', 'GHT', 'BCE', 'ZUL', 'QAF', 'JIV', 'MOR', 'TEX'] as $i => $letters) {
            $aircraft[601 + $i] = ['fleet_id' => intdiv($i, 3) + 1, 'registration' => "EX-$letters"];
        }
        $airports = array_map(static fn (array $a): array => ['icao' => $a[0], 'iata' => $a[1], 'name' => $a[2], 'lon' => $a[3], 'lat' => $a[4]], self::AIRPORTS);
        $fleets = array_map(static fn (array $f): array => ['name' => $f[0], 'code' => $f[1]], $more ? self::FLEETS + self::MORE_FLEETS : self::FLEETS);
        foreach ($more ? self::MORE_AIRCRAFT : [] as $id => [$fleet, $letters]) {
            $aircraft[$id] = ['fleet_id' => $fleet, 'registration' => "EX-$letters"];
        }
        foreach ($world ? self::WORLD : [] as $airport => [$lon, $lat]) {
            $airports[$airport] = ['lon' => $lon, 'lat' => $lat] + $airports[$airport];
        }
        if ($long) {
            foreach (self::LONG_NAMES['airports'] as $airport => $name) {
                $airports[$airport]['name'] = $name;
            }
            foreach (self::LONG_NAMES['fleets'] as $fleet => $name) {
                $fleets[$fleet]['name'] = $name;
                $fleets[$fleet]['code'] = ''; // only then is the name of a fleet shown
            }
        }
        return new Names($airports, $fleets, $aircraft);
    }

    /** @return list<array<string, mixed>> */
    private static function flights(Randomizer $random, int $year, int $count, float $nights, bool $world = false): array
    {
        // More flights in some months, like in real life.
        $weights = [1 => 7, 6, 8, 9, 8, 7, 10, 9, 8, 11, 16, 12];
        $days = [];
        foreach ($weights as $month => $weight) {
            $length = (int) (new DateTimeImmutable("$year-$month-01"))->format('t');
            for ($day = 1; $day <= $length; $day++) {
                $days = [...$days, ...array_fill(0, $weight, [$month, $day])];
            }
        }
        $chance = static fn (float $p): bool => $random->getInt(0, 999) < $p * 1000;

        $flights = [];
        $here = 501;
        for ($i = 0; $i < $count; $i++) {
            [$month, $day] = $days[$random->getInt(0, count($days) - 1)];
            // Mostly out and back. Lower numbers are flown more often.
            $next = $here === 501 || $chance(0.12) ? 502 + min($random->getInt(0, 10), $random->getInt(0, 10)) : 501;
            if ($next === $here) {
                $next = 501;
            }
            $distance = self::distance($here, $next, $world) + $random->getInt(0, 25);
            $fleet = $distance > 2500 ? 4 : ($chance(0.55) ? 1 : ($chance(0.7) ? 2 : 3));
            $minutes = (int) round($distance / 7.4 + 24 + $random->getInt(0, 12));
            $hour = $chance($nights) ? [22, 23, 0, 1, 2, 3, 4, 5][$random->getInt(0, 7)] : $random->getInt(6, 21);
            $time = (new DateTimeImmutable('now', new DateTimeZone('UTC')))
                ->setDate($year, $month, $day)->setTime($hour, $random->getInt(0, 59));
            $flights[] = self::pirep(900001 + $i, [
                'aircraft_id' => 601 + ($fleet - 1) * 3 + min($random->getInt(0, 2), $random->getInt(0, 2)),
                'departure_id' => $here,
                'arrival_id' => $next,
                'departure_time' => $time->format(DATE_ATOM),
                'flight_time' => $minutes,
                'distance' => $distance,
                'landing_rate' => -68 - min($random->getInt(0, 420), $random->getInt(0, 420)),
                'network' => $chance(0.8) ? 'VATSIM' : ($chance(0.5) ? 'IVAO' : 'Offline'),
            ]);
            $here = $next;
        }
        return $flights;
    }

    /** @return list<array<string, mixed>> */
    private static function flightsForTitle(string $rule, int $year): array
    {
        $first = new DateTimeImmutable("$year-01-01T00:00:00+00:00");
        $monday = (8 - (int) $first->format('N')) % 7; // days until the first Monday
        $october = (int) (new DateTimeImmutable("$year-10-01"))->format('z');
        /** From the base to each of these airports, and back. */
        $outAndBack = static fn (int ...$airports): array => array_merge(...array_map(static fn (int $airport): array => [501, $airport], $airports));
        // A bit of everything, and nothing often enough for a title. "tour" is flown again and again, and "day" is the day of the year of a flight, from 0.
        $usual = ['count' => 40, 'tour' => $outAndBack(506, 502, 511, 504, 503, 507, 506, 509, 511, 512), 'hours' => [7, 10, 13, 16, 19, 23], 'aircraft' => range(601, 609), 'landing' => -210, 'day' => static fn (int $i): int => 4 + 8 * $i];
        $plan = match ($rule) {
            'long_haul' => ['tour' => $outAndBack(504, 507, 505, 510, 512, 509), 'aircraft' => [610, 611, 612]],
            'night' => ['hours' => [22, 23, 0, 2, 14]],
            'early_bird' => ['hours' => [6, 7, 8, 13, 18]],
            'shuttle' => ['tour' => $outAndBack(506, 502, 506, 504, 506, 509)],
            'one_aircraft' => ['aircraft' => [601, 605, 601, 608, 601, 603, 607, 604]],
            'explorer' => ['count' => 12, 'tour' => range(501, 512), 'day' => static fn (int $i): int => 4 + 25 * $i],
            'fleet_hopper' => ['aircraft' => [601, 604, 607, 610, 613, 614, 615]],
            'soft_landing' => ['landing' => -90],
            'weekend' => ['day' => static fn (int $i): int => $monday + 5 + 14 * intdiv($i, 2) + $i % 2],
            'streak' => ['count' => 30, 'day' => static fn (int $i): int => $i < 14 ? 100 + $i : 110 + 5 * $i],
            'turnaround' => ['count' => 42, 'hours' => [9, 13, 17], 'day' => static fn (int $i): int => 3 + 20 * intdiv($i, 3)],
            'one_month' => ['hours' => [10, 15], 'day' => static fn (int $i): int => $i < 24 ? $october + 2 * intdiv($i, 2) : 5 + 10 * ($i - 24)],
            'globetrotter' => ['count' => 140, 'tour' => $outAndBack(505, 507, 510, 509, 512, 508, 504), 'day' => static fn (int $i): int => 3 + 5 * intdiv($i, 2)],
            'frequent' => ['count' => 160, 'tour' => $outAndBack(506, 502, 511, 504, 503, 512, 508), 'day' => static fn (int $i): int => 3 + 4 * intdiv($i, 2)],
            'every_month' => ['count' => 24, 'day' => static fn (int $i): int => 4 + 15 * $i],
            'weekday' => ['day' => static fn (int $i): int => $monday + 7 * $i + $i % 5],
            'specialist' => ['aircraft' => [601, 602, 603, 616, 617, 618, 601, 602, 603, 616, 604]],
            'short_haul' => ['tour' => [501, 506, 511, 503, 501, 511, 506, 501, 503, 511]],
            'medium_haul' => ['tour' => $outAndBack(502, 504, 505, 507, 508, 509, 510, 512)],
            default => [],
        } + $usual;
        $of = static fn (string $list, int $i): int => $plan[$list][$i % count($plan[$list])];
        $flights = [];
        for ($i = 0; $i < $plan['count']; $i++) {
            $distance = self::distance($of('tour', $i), $of('tour', $i + 1), $rule === 'long_haul');
            $flights[] = self::pirep(900001 + $i, [
                'aircraft_id' => $of('aircraft', $i),
                'departure_id' => $of('tour', $i),
                'arrival_id' => $of('tour', $i + 1),
                'departure_time' => $first->modify('+' . $plan['day']($i) . ' days')->setTime($of('hours', $i), 7 * $i % 60)->format(DATE_ATOM),
                'flight_time' => (int) round($distance / 7.4 + 24),
                'distance' => $distance,
                'landing_rate' => $plan['landing'] - 7 * $i % 50,
                'network' => $i % 5 === 0 ? 'Offline' : 'VATSIM',
            ]);
        }
        return $flights;
    }

    /** In nautical miles, the shortest way over the ground. */
    private static function distance(int $from, int $to, bool $world): int
    {
        $place = static function (int $id) use ($world): array {
            [$lon, $lat] = $world && isset(self::WORLD[$id]) ? self::WORLD[$id] : array_slice(self::AIRPORTS[$id], 3);
            return [deg2rad($lon), deg2rad($lat)];
        };
        [[$lon1, $lat1], [$lon2, $lat2]] = [$place($from), $place($to)];
        return (int) round(rad2deg(acos(sin($lat1) * sin($lat2) + cos($lat1) * cos($lat2) * cos($lon1 - $lon2))) * 60);
    }

    /** PIREPs that must be left out. @return list<array<string, mixed>> */
    private static function notCounted(int $year): array
    {
        $base = ['aircraft_id' => 601, 'departure_id' => 501, 'arrival_id' => 502, 'departure_time' => "$year-05-05T10:00:00+00:00",
            'flight_time' => 70, 'distance' => 412, 'landing_rate' => -1, 'network' => 'VATSIM'];
        return [
            self::pirep(990001, ['status' => 'rejected'] + $base),
            self::pirep(990002, ['deleted_at' => "$year-05-06T10:00:00+00:00"] + $base),
            self::pirep(990003, ['departure_time' => ($year + 1) . '-01-01T00:00:00+00:00'] + $base),
            self::pirep(990004, ['type' => 'transfer', 'flight_time' => 1200] + $base),
        ];
    }

    /**
     * @param array<string, mixed> $values
     * @return array<string, mixed>
     */
    private static function pirep(int $id, array $values): array
    {
        return $values + [
            'id' => $id,
            'booking_id' => $id - 100000,
            'type' => 'scheduled',
            'status' => 'accepted',
            'created_at' => $values['departure_time'],
            'credits' => $values['flight_time'], // as in an airline that gives no time for taxiing
            'deleted_at' => null,
        ];
    }
}
