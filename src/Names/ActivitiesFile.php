<?php

declare(strict_types=1);

namespace Debrief\Names;

use Debrief\Stats\Flight;
use Debrief\Store\Store;
use Debrief\Vamsys\{Address, Client, Request};

/**
 * The airline's activities of one year, with the conditions that a flight can answer. Contains
 * nothing about pilots. The general list, GET /activities, is never used here, because it also has
 * the personal rosters that pilots make for themselves.
 */
final class ActivitiesFile
{
    private const FILE = 'activities';
    private const LISTS = ['events', 'focus-airports', 'rosters', 'tours', 'slotted-events', 'community-goals', 'community-challenges'];
    private const KINDS = ['Event' => 'event', 'FocusAirport' => 'focus_airport', 'Roster' => 'roster', 'CuratedRoster' => 'curated_roster', 'Tour' => 'tour', 'SlottedEvent' => 'slotted_event', 'CommunityGoal' => 'community_goal', 'CommunityChallenge' => 'community_challenge'];
    private const PAGES = 30;
    /** Pictures from anywhere else are placeholders. */
    private const PICTURES = 'https://cdn.vamsys.xyz/';
    /** How many requests the first page of every list needs. */
    public const LEAST = 7;

    /**
     * @param int $reserve requests the VA keeps for its other tools
     * @return array<int, array<string, mixed>>|null null if a list isn't complete. Never a part as the whole
     */
    public static function load(Client $client, #[\SensitiveParameter] string $token, int $year, int $reserve): ?array
    {
        $open = array_fill_keys(self::LISTS, null);
        $found = array_fill_keys(self::LISTS, []);
        for ($page = 0; $page < self::PAGES && $open !== []; $page++) {
            if ($client->remaining() !== null && $client->remaining() < $reserve + count($open)) {
                return null;
            }
            $ask = static fn (?string $cursor): array => ['page[size]' => 100, 'filter[include_past]' => 'true', 'sort' => '-end'] + ($cursor === null ? [] : ['page[cursor]' => $cursor]);
            $answers = $client->send(array_combine(array_keys($open), array_map(static fn (string $list, ?string $cursor): Request => new Request(Address::OPERATIONS . "/activities/$list", $ask($cursor), $token), array_keys($open), $open)));
            foreach ($answers as $list => $answer) {
                $json = $answer->status === 200 ? $answer->json() : null;
                if (!is_array($json['data'] ?? null)) {
                    return null;
                }
                $entries = array_values(array_filter($json['data'], 'is_array'));
                foreach ($entries as $entry) {
                    $activity = self::activity($entry, $year);
                    if ($activity !== null && is_int($entry['id'] ?? null)) {
                        $found[$list][$entry['id']] = $activity;
                    }
                }
                $next = $json['meta']['next_cursor'] ?? null;
                $open[$list] = $next;
                if (!is_string($next) || $next === '' || self::isOlder($entries, $year)) {
                    unset($open[$list]);
                }
            }
        }
        return $open === [] ? array_replace([], ...array_values($found)) : null;
    }

    /** Whether all later pages must be older, too. Only if vAMSYS really sorted them by their end. */
    private static function isOlder(array $entries, int $year): bool
    {
        $ends = array_map(static fn (array $entry): ?int => Flight::time($entry['end'] ?? null)?->getTimestamp(), $entries);
        $sorted = $ends;
        rsort($sorted);
        return $ends !== [] && !in_array(null, $ends, true) && $ends === $sorted && $ends[0] < gmmktime(0, 0, 0, 1, 1, $year) - 86400;
    }

    /**
     * Null for other years, and for everything that can't be read or that a flight can't answer, such as a rank.
     *
     * @return array<string, mixed>|null
     */
    private static function activity(array $entry, int $year): ?array
    {
        $kind = self::KINDS[is_string($entry['type'] ?? null) ? $entry['type'] : ''] ?? null;
        $name = is_string($entry['name'] ?? null) ? trim($entry['name']) : '';
        $time = static fn (string $key): string|false|null => ($entry[$key] ?? null) === null ? null : (Flight::time($entry[$key]) === null ? false : $entry[$key]);
        [$start, $end] = [$time('start'), $time('end')];
        if ($kind === null || $name === '' || $start === false || $end === false
            || ($start !== null && (int) Flight::time($start)->format('Y') > $year) || ($end !== null && (int) Flight::time($end)->format('Y') < $year)
        ) {
            return null;
        }
        $rules = match ($kind) {
            'community_goal' => [self::filters($entry['filters'] ?? [])],
            'community_challenge' => array_map(static fn (mixed $team): ?array => is_array($team) && array_key_exists('filters', $team) ? self::filters($team['filters'] ?? []) : null, is_array($entry['teams'] ?? null) ? array_values($entry['teams']) : []),
            default => [self::restrictions($entry['restrictions'] ?? [], self::legs($kind, $entry))],
        };
        $rules = array_values(array_filter($rules));
        $picture = $entry['image'] ?? null;
        return $rules === [] ? null : [
            'kind' => $kind, 'name' => $name, 'start' => $start, 'end' => $end, 'leeway' => is_int($entry['time_leeway'] ?? null) ? max(0, min(1440, $entry['time_leeway'])) : 0,
            'registration' => ($entry['registration_required'] ?? false) === true, 'picture' => is_string($picture) && str_starts_with($picture, self::PICTURES) ? $picture : null,
            // An event is over after one of its routes. A tour or roster needs them all.
            'every_leg' => in_array($kind, ['tour', 'roster', 'curated_roster'], true), 'rules' => $rules,
        ];
    }

    /** @return list<array<string, mixed>>|null */
    private static function legs(string $kind, array $entry): ?array
    {
        if ($kind === 'focus_airport') {
            $airport = $entry['airport_id'] ?? null;
            return is_int($airport) ? [['from' => [$airport], 'to' => [$airport], 'or' => true]] : null;
        }
        $criteria = $entry['criteria'] ?? null;
        if (in_array($kind, ['event', 'slotted_event'], true) && is_array($criteria) && isset($criteria['operator'])) {
            return self::airports($criteria['departure_airport_ids'] ?? null, $criteria['arrival_airport_ids'] ?? null, $criteria['operator']);
        }
        // The documentation has the routes right in "criteria", but vAMSYS sends them one level deeper.
        $routes = in_array($kind, ['event', 'slotted_event'], true) ? ($criteria['routes'] ?? $criteria) : ($entry['legs'] ?? null);
        if (!is_array($routes) || $routes === [] || !array_is_list($routes)) {
            return null;
        }
        $legs = [];
        foreach ($routes as $route) {
            [$from, $to] = [$route['departure_airport_id'] ?? null, $route['arrival_airport_id'] ?? null];
            if (!is_int($from) || !is_int($to)) {
                return null;
            }
            $more = ['aircraft' => $route['aircraft_id'] ?? null, 'fleet' => $route['fleet_id'] ?? null, 'opens' => $route['show_from'] ?? null];
            // A single aircraft says more than its fleet.
            $legs[] = ['from' => [$from], 'to' => [$to], 'or' => false] + array_filter($more['aircraft'] === null ? $more : ['fleet' => null] + $more, static fn (mixed $value): bool => $value !== null);
        }
        return $legs;
    }

    /** @return list<array<string, mixed>>|null */
    private static function airports(mixed $from, mixed $to, mixed $operator): ?array
    {
        [$from, $to] = [self::numbers($from ?? []), self::numbers($to ?? [])];
        $or = is_string($operator) ? ['AND' => false, 'OR' => true][strtoupper($operator)] ?? null : null;
        return $from === null || $to === null || $or === null || ($from === [] && $to === []) ? null : [['from' => $from, 'to' => $to, 'or' => $or]];
    }

    /** @param list<array<string, mixed>>|null $legs @return array<string, mixed>|null */
    private static function restrictions(mixed $limits, ?array $legs): ?array
    {
        if ($legs === null || !is_array($limits)) {
            return null;
        }
        $limits = array_filter($limits, static fn (mixed $value): bool => $value !== null && $value !== []);
        // These two are about points. Everything else that isn't known here would be a guess.
        $unknown = array_diff_key($limits, ['networks' => 1, 'fleet_ids' => 1, 'landing_rate' => 1, 'award_per_leg' => 1, 'activity_complete' => 1]);
        $landing = isset($limits['landing_rate']) ? self::range($limits['landing_rate'], 'min', 'max') : null;
        $networks = isset($limits['networks']) ? self::words($limits['networks']) : null;
        $fleets = isset($limits['fleet_ids']) ? self::numbers($limits['fleet_ids']) : null;
        $unread = (isset($limits['landing_rate']) && $landing === null) || (isset($limits['networks']) && $networks === null) || (isset($limits['fleet_ids']) && $fleets === null);
        return $unknown !== [] || $unread ? null : ['legs' => $legs, 'networks' => $networks, 'fleets' => $fleets, 'landing' => $landing, 'distance' => null];
    }

    /** The conditions of a community goal, or of one team. Without any, every flight counts. @return array<string, mixed>|null */
    private static function filters(mixed $filters): ?array
    {
        $rule = ['legs' => [['from' => [], 'to' => [], 'or' => false]], 'networks' => null, 'fleets' => null, 'landing' => null, 'distance' => null];
        foreach (is_array($filters) ? $filters : [null] as $filter) {
            $data = is_array($filter['data'] ?? null) ? $filter['data'] : [];
            [$key, $value] = match ($filter['type'] ?? null) {
                'airport_groups' => ['legs', self::groups($data['groups'] ?? null)],
                'networks' => ['networks', self::words($data['networks'] ?? null)],
                'fleets' => ['fleets', self::numbers($data['fleet_ids'] ?? null)],
                'landing_rate_range' => ['landing', self::range($data, 'min_fpm', 'max_fpm')],
                'distance_range' => ['distance', self::range($data, 'min_nm', 'max_nm')],
                default => ['', null],
            };
            if ($value === null) {
                return null;
            }
            $rule[$key] = $value;
        }
        return $rule;
    }

    /** @return list<array<string, mixed>>|null */
    private static function groups(mixed $groups): ?array
    {
        $legs = is_array($groups) ? array_map(static fn (mixed $group): ?array => is_array($group) ? self::airports($group['departure'] ?? null, $group['arrival'] ?? null, $group['operator'] ?? null) : null, array_values($groups)) : [];
        return $legs === [] || in_array(null, $legs, true) ? null : array_merge(...$legs);
    }

    /** @return list<int>|null */
    private static function numbers(mixed $list): ?array
    {
        return is_array($list) && array_filter($list, 'is_int') === $list ? array_values($list) : null;
    }

    /** @return list<string>|null in lower case */
    private static function words(mixed $list): ?array
    {
        return is_array($list) && $list !== [] && array_filter($list, 'is_string') === $list ? array_map('strtolower', array_values($list)) : null;
    }

    /** @return array{?int, ?int}|null */
    private static function range(mixed $data, string $least, string $most): ?array
    {
        $range = is_array($data) ? [$data[$least] ?? null, $data[$most] ?? null] : [null, null];
        $fine = $range !== [null, null] && ($range[0] === null || is_int($range[0])) && ($range[1] === null || is_int($range[1]));
        return $fine ? $range : null;
    }

    /** @param array<int, array<string, mixed>> $activities */
    public static function write(Store $store, int $year, array $activities, string $time): void
    {
        $store->write(self::FILE, ['year' => $year, 'downloaded' => $time, 'activities' => $activities]);
    }

    /** @return array<int, array<string, mixed>>|null null without the activities of this year, and if the file is damaged */
    public static function read(Store $store, int $year): ?array
    {
        $data = $store->read(self::FILE) ?? [];
        if (($data['year'] ?? null) !== $year || !is_array($data['activities'] ?? null)) {
            return null;
        }
        $keys = array_flip(['kind', 'name', 'start', 'end', 'leeway', 'registration', 'picture', 'every_leg', 'rules']);
        return array_filter($data['activities'], static fn (mixed $activity, int|string $id): bool => is_int($id) && is_array($activity) && array_diff_key($keys, $activity) === [] && is_array($activity['rules']), ARRAY_FILTER_USE_BOTH);
    }
}
