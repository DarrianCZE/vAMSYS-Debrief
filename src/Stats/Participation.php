<?php

declare(strict_types=1);

namespace Debrief\Stats;

use DateTimeImmutable;

/**
 * Which activities a pilot took part in. vAMSYS doesn't say it for a flight, so the flights are
 * compared with the conditions of each activity. Pure: no network, no clock, no files.
 */
final readonly class Participation
{
    /** @param list<Flight> $flights those that count */
    public function __construct(private array $flights, private Names $names, private int $year)
    {
    }

    /**
     * @param array<int, array<string, mixed>> $activities by ID, as saved by ActivitiesFile
     * @param list<int>|null $registered the pilot's registrations, or null if they couldn't be loaded
     * @param list<array<string, mixed>> $rosters the pilot's personal rosters, as sent by vAMSYS
     * @return array{kinds: list<array{kind: string, count: int}>, top: array{name: string, completed: bool, picture: ?string}|null}|null null without any
     */
    public function count(array $activities, ?array $registered, array $rosters): ?array
    {
        $kinds = $tops = [];
        foreach ($activities as $id => $activity) {
            if ($activity['registration'] && !in_array($id, $registered ?? [], true)) {
                continue;
            }
            $best = null;
            foreach ($activity['rules'] as $rule) {
                [$flown, $last] = $this->legs($activity, $rule);
                if ($flown > 0) {
                    $completed = !$activity['every_leg'] || $flown === count($rule['legs']);
                    $best = max($best ?? [], [(int) $completed, $activity['every_leg'] ? $flown : 1, $last, -$id]);
                }
            }
            if ($best !== null) {
                $kinds[$activity['kind']] = ($kinds[$activity['kind']] ?? 0) + 1;
                $tops[] = ['order' => $best, 'name' => $activity['name'], 'completed' => $best[0] === 1, 'picture' => $activity['picture']];
            }
        }
        $personal = count(array_filter($rosters, $this->flewRoster(...)));
        if ($personal > 0) {
            $kinds['personal_roster'] = $personal;
        }
        if ($kinds === []) {
            return null;
        }
        // Completed first, then the most legs, then the latest flight, then the lower ID.
        usort($tops, static fn (array $a, array $b): int => $b['order'] <=> $a['order']);
        arsort($kinds); // keeps the order of equal ones
        return [
            'kinds' => array_map(static fn (string $kind, int $count): array => ['kind' => $kind, 'count' => $count], array_keys($kinds), $kinds),
            'top' => $tops === [] ? null : array_diff_key($tops[0], ['order' => 1]),
        ];
    }

    /** @return array{int, int} how many legs were flown, and when the last of these flights was */
    private function legs(array $activity, array $rule): array
    {
        $margin = $activity['leeway'] * 60;
        $start = Flight::time($activity['start'])?->getTimestamp();
        $end = Flight::time($activity['end'])?->getTimestamp();
        $flown = $last = 0;
        foreach ($rule['legs'] as $leg) {
            $opens = Flight::time($leg['opens'] ?? null)?->getTimestamp();
            $times = [];
            foreach ($this->flights as $flight) {
                $at = $flight->departure->getTimestamp();
                if (($start === null || $at >= $start - $margin) && ($end === null || $at <= $end + $margin) && ($opens === null || $at >= $opens)
                    && $this->fitsLeg($flight, $leg) && $this->fitsRule($flight, $rule)
                ) {
                    $times[] = $at;
                }
            }
            $flown += $times === [] ? 0 : 1;
            $last = max($last, ...$times, ...[0]);
        }
        return [$flown, $last];
    }

    private function fitsLeg(Flight $flight, array $leg): bool
    {
        $from = $leg['from'] === [] ? null : in_array($flight->from, $leg['from'], true);
        $to = $leg['to'] === [] ? null : in_array($flight->to, $leg['to'], true);
        $airports = $leg['or'] && $from !== null && $to !== null ? $from || $to : $from !== false && $to !== false;
        return $airports
            && (!isset($leg['aircraft']) || $flight->aircraftId === $leg['aircraft'])
            && (!isset($leg['fleet']) || $this->fleet($flight) === $leg['fleet']);
    }

    private function fitsRule(Flight $flight, array $rule): bool
    {
        return ($rule['networks'] === null || in_array(strtolower($flight->network ?? ''), $rule['networks'], true))
            && ($rule['fleets'] === null || in_array($this->fleet($flight), $rule['fleets'], true))
            && self::within($flight->landingRate, $rule['landing'])
            && self::within($flight->distance, $rule['distance']);
    }

    private function fleet(Flight $flight): ?int
    {
        return $flight->aircraftId === null ? null : $this->names->fleet($flight->aircraftId);
    }

    /** @param array{?int, ?int}|null $range */
    private static function within(?int $value, ?array $range): bool
    {
        return $range === null || ($value !== null && ($range[0] === null || $value >= $range[0]) && ($range[1] === null || $value <= $range[1]));
    }

    /** Made in the year, and at least one of its legs was flown afterwards. */
    private function flewRoster(mixed $roster): bool
    {
        $made = is_array($roster) ? Flight::time($roster['created_at'] ?? null) : null;
        if (!$made instanceof DateTimeImmutable || (int) $made->format('Y') !== $this->year || !is_array($roster['details'] ?? null)) {
            return false;
        }
        foreach ($roster['details'] as $leg) {
            foreach ($this->flights as $flight) {
                if ($flight->departure >= $made && $flight->from === ($leg['departure']['airport_id'] ?? null) && $flight->to === ($leg['arrival']['airport_id'] ?? null)) {
                    return true;
                }
            }
        }
        return false;
    }
}
