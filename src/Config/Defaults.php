<?php

declare(strict_types=1);

namespace Debrief\Config;

/** The values used for everything a VA hasn't set. */
final class Defaults
{
    /** @return array<string, mixed> */
    public static function all(): array
    {
        return [
            'va' => ['privacy_url' => '', 'timezone' => 'UTC'],
            'app' => [
                'title' => 'Your {year} Debrief',
                'language' => 'en',
                'distance' => 'nm',
                'weight' => 'kg',
                'demo' => false,
                'updates' => true,
            ],
            'vamsys' => [
                'pilot_client_id' => null,
                'redirect_uri' => '',
                'ops_client_id' => null,
                'ops_client_secret' => null,
                'rate_reserve' => 20,
                'visit_cost' => null,
            ],
            'queue' => ['max_waiting' => 200],
            'staff' => [],
            'slides' => [
                'welcome', 'flights', 'distance', 'airports', 'map', 'guess', 'aircraft',
                'activities', 'month', 'records', 'longest', 'landing', 'title', 'thanks', 'summary',
            ],
            // The order of all slides in the console. Only matters for the place of those that are off.
            'slide_order' => [],
            'stats' => [
                'statuses' => ['accepted', 'complete'],
                'min_coverage' => 90,
                'landing_above_fpm' => 0,
            ],
            'titles' => [
                ['rule' => 'long_haul', 'name' => null, 'percent' => 30, 'minutes' => 360],
                ['rule' => 'night', 'name' => null, 'percent' => 40],
                ['rule' => 'early_bird', 'name' => null, 'percent' => 35],
                ['rule' => 'shuttle', 'name' => null, 'percent' => 30, 'flights' => 10],
                ['rule' => 'one_aircraft', 'name' => null, 'percent' => 25, 'flights' => 10],
                ['rule' => 'explorer', 'name' => null, 'percent' => 60, 'flights' => 10],
                ['rule' => 'fleet_hopper', 'name' => null, 'types' => 6],
                ['rule' => 'soft_landing', 'name' => null, 'percent' => 60, 'fpm' => -150, 'landings' => 5],
                ['rule' => 'weekend', 'name' => null, 'percent' => 60],
                ['rule' => 'streak', 'name' => null, 'days' => 10],
                ['rule' => 'turnaround', 'name' => null, 'percent' => 40, 'per_day' => 3],
                ['rule' => 'one_month', 'name' => null, 'percent' => 40, 'flights' => 10],
                ['rule' => 'globetrotter', 'name' => null, 'laps' => 5],
                ['rule' => 'frequent', 'name' => null, 'flights' => 150],
                ['rule' => 'every_month', 'name' => null],
                ['rule' => 'weekday', 'name' => null, 'percent' => 90],
                ['rule' => 'specialist', 'name' => null, 'percent' => 80],
                ['rule' => 'short_haul', 'name' => null, 'percent' => 70, 'minutes' => 90],
                ['rule' => 'medium_haul', 'name' => null, 'percent' => 70, 'minutes' => 90, 'under' => 360],
                ['rule' => 'all_rounder', 'name' => null],
            ],
            'activities' => [],
            'thanks' => ['message' => '', 'signed' => ''],
            'button' => ['label' => '', 'url' => ''],
            'texts' => [],
        ];
    }
}
