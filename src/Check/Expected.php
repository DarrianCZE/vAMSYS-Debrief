<?php

declare(strict_types=1);

namespace Debrief\Check;

/**
 * What Debrief needs from vAMSYS. Change it together with the code that reads a field. Everything
 * else an answer contains is only compared with the last check, and isn't listed here.
 */
final class Expected
{
    private const ACTIVITY = ['id' => 'int', 'type' => 'text', 'name' => 'text', 'start' => 'time null', 'end' => 'time null', 'image' => 'text null'];

    /** @var array<string, array<string, array<string, string>>> call => field => types */
    public const NEEDS = [
        'pilot' => [
            '/user' => ['first_name' => 'text'],
            '/profile' => ['id' => 'int', 'banned' => 'bool'],
            '/pireps' => [
                'id' => 'int', 'booking_id' => 'int null', 'aircraft_id' => 'int null', 'departure_id' => 'int null', 'arrival_id' => 'int null', 'departure_time' => 'time null', 'flight_time' => 'int null', 'credits' => 'int null',
                'distance' => 'int null', 'landing_rate' => 'int null', 'network' => 'text null', 'type' => 'text', 'status' => 'text', 'created_at' => 'time null', 'deleted_at' => 'time null',
            ],
            '/bookings' => ['id' => 'int', 'passengers' => 'int null', 'cargo' => 'int null'],
            '/badges' => ['name' => 'text', 'earned_at' => 'time null'],
            '/activities/{id}/progress' => ['status' => 'text null', 'created_at' => 'time', 'updated_at' => 'time'],
            '/activities/registrations' => ['activity_id' => 'int', 'created_at' => 'time'],
            '/rosters/personal' => ['details' => 'list', 'created_at' => 'time'],
        ],
        'operations' => [
            '/airports' => ['id' => 'int', 'icao' => 'text null', 'iata' => 'text null', 'name' => 'text', 'latitude' => 'num null', 'longitude' => 'num null'],
            '/fleet' => ['id' => 'int', 'name' => 'text', 'code' => 'text'],
            '/fleet/{fleet_id}/aircraft' => ['id' => 'int', 'registration' => 'text'],
            '/statistics/airline' => ['period.from' => 'text time', 'period.to' => 'text time', 'pireps.accepted' => 'int', 'pireps.averageLandingRate' => 'num',
                'flightTime.seconds' => 'int', 'transport.distanceFlown' => 'int', 'transport.passengers' => 'int', 'transport.cargo' => 'int'],
            '/statistics/general' => ['pilots.current' => 'int'],
            '/activities/events' => self::ACTIVITY,
            '/activities/focus-airports' => self::ACTIVITY,
            '/activities/rosters' => self::ACTIVITY,
            '/activities/tours' => self::ACTIVITY,
            '/activities/slotted-events' => self::ACTIVITY,
            '/activities/community-goals' => self::ACTIVITY,
            '/activities/community-challenges' => self::ACTIVITY,
        ],
    ];

    private const AREAS = ['airports', 'routes'];
    private const FILTERS = [
        'airport_groups', 'distance_range', 'night_takeoff', 'night_landing', 'landing_rate_range', 'landing_g_range', 'no_violations', 'max_violations', 'fleets', 'callsign_prefixes', 'ranks', 'networks', 'route_tags', 'route_types',
    ];

    /** Fields with a fixed set of words. Only these are ever shown, and another one is news. */
    public const WORDS = [
        '/pireps' => ['status' => ['accepted', 'complete', 'rejected', 'invalidated', 'failed'], 'type' => ['scheduled', 'regular', 'claim', 'transfer', 'invite'], 'network' => ['VATSIM', 'IVAO', 'POSCON', 'APOC', 'PilotEdge', 'FSCloud', 'SayIntentions', 'Offline', 'Other']],
        '/activities/{id}/progress' => ['status' => ['Complete', 'completed', 'complete', 'in_progress', 'pending']],
        '/activities/events' => ['type' => ['Event'], 'subtype' => self::AREAS],
        '/activities/focus-airports' => ['type' => ['FocusAirport']],
        '/activities/rosters' => ['type' => ['Roster', 'CuratedRoster'], 'subtype' => self::AREAS],
        '/activities/tours' => ['type' => ['Tour'], 'subtype' => self::AREAS],
        '/activities/slotted-events' => ['type' => ['SlottedEvent'], 'subtype' => self::AREAS],
        '/activities/community-challenges' => ['type' => ['CommunityChallenge']],
        '/activities/community-goals' => ['type' => ['CommunityGoal'], 'count_type' => ['passengers', 'freight', 'flights', 'distance', 'flight_time'], 'filters[].type' => self::FILTERS],
    ];

    /**
     * Compares the fields above with an OpenAPI file of vAMSYS. These files aren't ours to publish, so they are only on the owner's computer.
     *
     * @param array<string, mixed> $file
     * @return list<string>
     */
    public static function compareWithFile(string $api, array $file): array
    {
        $problems = [];
        foreach (self::NEEDS[$api] as $call => $needs) {
            $answer = $file['paths'][$call]['get']['responses']['200']['content']['application/json']['schema'] ?? null;
            if ($answer === null) {
                $problems[] = "GET $call is gone.";
                continue;
            }
            $entry = self::field($file, self::resolve($file, $answer)[0], 'data')[0] ?? [];
            $entry = isset($entry['items']) ? self::resolve($file, $entry['items'])[0] : $entry;
            foreach ($needs as $field => $types) {
                $found = self::field($file, $entry, $field);
                if ($found === null) {
                    $problems[] = "GET $call: \"$field\" is gone.";
                    continue;
                }
                $type = ['integer' => 'int', 'number' => 'num', 'string' => 'text', 'boolean' => 'bool', 'array' => 'list'][$found[0]['type'] ?? ''] ?? 'object';
                $can = explode(' ', strtr($types, ['time' => 'text']));
                if (!in_array($type, $can, true) && !($type === 'int' && in_array('num', $can, true))) {
                    $problems[] = "GET $call: \"$field\" is now $type, and Debrief needs $types.";
                }
                if ($found[1] && !in_array('null', $can, true)) {
                    $problems[] = "GET $call: \"$field\" can now be empty.";
                }
            }
        }
        return $problems;
    }

    /** @return array{array<string, mixed>, bool}|null the description of a field, and whether it can be null */
    private static function field(array $file, array $schema, string $path): ?array
    {
        $found = [$schema, false];
        foreach (explode('.', $path) as $name) {
            $next = $found[0]['properties'][$name] ?? null;
            if ($next === null) {
                return null;
            }
            $found = self::resolve($file, $next);
        }
        return $found;
    }

    /** Follows references, and takes "or null" apart. @return array{array<string, mixed>, bool} */
    private static function resolve(array $file, array $schema): array
    {
        while (isset($schema['$ref'])) {
            $schema = $file['components']['schemas'][basename($schema['$ref'])] ?? [];
        }
        $null = false;
        foreach ($schema['anyOf'] ?? $schema['oneOf'] ?? [] as $one) {
            [$one] = self::resolve($file, $one);
            ($one['type'] ?? '') === 'null' ? $null = true : $schema = $one;
        }
        if (is_array($schema['type'] ?? null)) {
            $null = $null || in_array('null', $schema['type'], true);
            $schema['type'] = array_values(array_diff($schema['type'], ['null']))[0] ?? 'null';
        }
        return [$schema, $null];
    }
}
