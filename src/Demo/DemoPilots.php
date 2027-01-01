<?php

declare(strict_types=1);

namespace Debrief\Demo;

use DateTimeImmutable;
use DateTimeZone;
use Debrief\Stats\Names;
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

    /** Made-up airports: ICAO code, IATA code, name and distance in NM from the base. */
    private const AIRPORTS = [
        501 => ['XEXA', 'QEX', 'Example Central International', 0],
        502 => ['XNOR', 'QNP', 'Northport Regional', 412],
        503 => ['XHAR', 'QHB', 'Harbour City International', 655],
        504 => ['XALP', 'QAV', 'Alpine Valley', 288],
        505 => ['XISL', 'QCI', 'Coral Island', 1480],
        506 => ['XLAK', 'QLS', 'Lakeside Municipal', 198],
        507 => ['XDES', 'QDS', 'Desert Springs International', 1930],
        508 => ['XFJO', 'QFJ', 'Fjordhaven', 940],
        509 => ['XBAY', 'QCB', 'Crescent Bay', 760],
        510 => ['XFAR', 'QFP', 'Farewell Point', 4310],
        511 => ['XOLD', 'QOT', 'Old Town', 530],
        512 => ['XSUN', 'QSC', 'Sunny Coast Gateway', 1210],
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

    private const FLEETS = [
        1 => ['A320neo', 'A20N'],
        2 => ['737-800', 'B738'],
        3 => ['A220-300', 'BCS3'],
        4 => ['787-9', 'B789'],
    ];

    /** @return array<string, mixed>|null everything the statistics need */
    public static function get(string $id, int $year): ?array
    {
        if (!isset(self::PILOTS[$id])) {
            return null;
        }
        $random = new Randomizer(new Mt19937(crc32($id)));
        $pireps = match ($id) {
            'alex' => self::flights($random, $year, 148, 0.5),
            'sam' => self::flights($random, $year, 2, 0.0),
            'kim' => [],
            'robin' => array_map(
                static fn (array $p): array => ['landing_rate' => null, 'landing_g' => null, 'type' => 'claim'] + $p,
                self::flights($random, $year, 34, 0.05),
            ),
            'jo' => self::flights($random, $year, 61, 0.1),
            'max' => self::flights($random, $year, 1500, 0.2),
        };
        return [
            'first_name' => self::PILOTS[$id][0],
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
            'names' => $id === 'jo' ? new Names() : self::names($id === 'max'),
        ];
    }

    /** Settings a demo VA would have. @return array<string, mixed> */
    public static function settings(): array
    {
        return [
            'va' => ['website' => 'https://example.com', 'privacy_url' => 'https://example.com/privacy', 'timezone' => 'UTC'],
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

    public static function names(bool $long = false): Names
    {
        $aircraft = [];
        foreach (['NTA', 'RVB', 'PDO', 'KEL', 'WXS', 'GHT', 'BCE', 'ZUL', 'QAF', 'JIV', 'MOR', 'TEX'] as $i => $letters) {
            $aircraft[601 + $i] = ['fleet_id' => intdiv($i, 3) + 1, 'registration' => "EX-$letters"];
        }
        $airports = array_map(static fn (array $a): array => ['icao' => $a[0], 'iata' => $a[1], 'name' => $a[2]], self::AIRPORTS);
        $fleets = array_map(static fn (array $f): array => ['name' => $f[0], 'code' => $f[1]], self::FLEETS);
        if ($long) {
            foreach (self::LONG_NAMES['airports'] as $airport => $name) {
                $airports[$airport]['name'] = $name;
            }
            foreach (self::LONG_NAMES['fleets'] as $fleet => $name) {
                $fleets[$fleet]['name'] = $name;
            }
        }
        return new Names($airports, $fleets, $aircraft);
    }

    /** @return list<array<string, mixed>> */
    private static function flights(Randomizer $random, int $year, int $count, float $nights): array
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
        $home = true;
        $away = 502;
        for ($i = 0; $i < $count; $i++) {
            [$month, $day] = $days[$random->getInt(0, count($days) - 1)];
            if ($home) {
                // Lower numbers are flown more often.
                $away = 502 + min($random->getInt(0, 10), $random->getInt(0, 10));
            }
            $distance = self::AIRPORTS[$away][3] + $random->getInt(0, 25);
            $fleet = $distance > 2500 ? 4 : ($chance(0.55) ? 1 : ($chance(0.7) ? 2 : 3));
            $minutes = (int) round($distance / 7.4 + 24 + $random->getInt(0, 12));
            $hour = $chance($nights) ? [22, 23, 0, 1, 2, 3, 4, 5][$random->getInt(0, 7)] : $random->getInt(6, 21);
            $time = (new DateTimeImmutable('now', new DateTimeZone('UTC')))
                ->setDate($year, $month, $day)->setTime($hour, $random->getInt(0, 59));
            $flights[] = self::pirep(900001 + $i, [
                'aircraft_id' => 601 + ($fleet - 1) * 3 + min($random->getInt(0, 2), $random->getInt(0, 2)),
                'departure_id' => $home ? 501 : $away,
                'arrival_id' => $home ? $away : 501,
                'departure_time' => $time->format(DATE_ATOM),
                'flight_time' => $minutes,
                'distance' => $distance,
                'landing_rate' => -68 - ($hardness = min($random->getInt(0, 420), $random->getInt(0, 420))),
                'landing_g' => round(1.04 + $hardness / 400, 2),
                'network' => $chance(0.8) ? 'VATSIM' : ($chance(0.5) ? 'IVAO' : 'Offline'),
            ]);
            $home = !$home;
        }
        return $flights;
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
            'deleted_at' => null,
        ];
    }
}
