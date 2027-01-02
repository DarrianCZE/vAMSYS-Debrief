<?php

declare(strict_types=1);

namespace Debrief\Stats;

use DateTimeImmutable;

/**
 * Which activities a pilot took part in. vAMSYS doesn't say it for a flight, so the flights are
 * compared with the conditions of each activity. Only where a flight can't give the answer, such as
 * the rank at that time, vAMSYS has to be asked. Pure: no network, no clock, no files.
 */
final readonly class Participation
{
    /** So many activities can be asked about in one visit. Each one is a request. */
    public const QUESTIONS = 10;

    /** @param list<Flight> $flights those that count */
    public function __construct(private array $flights, private Names $names, private int $year)
    {
    }

    /**
     * The activities that vAMSYS has to be asked about, those with the latest flights first.
     *
     * @param array<int, array<string, mixed>> $activities by ID, as saved by ActivitiesFile
     * @param list<int>|null $registered the pilot's registrations, or null if they couldn't be loaded
     * @return list<int>
     */
    public function questions(array $activities, ?array $registered): array
    {
        $open = [];
        foreach ($activities as $id => $activity) {
            [$sure, $maybe] = $this->fits($id, $activity, $registered);
            if ($sure === null && $maybe !== null) {
                $open[$id] = $maybe[2];
            }
        }
        arsort($open);
        return array_slice(array_keys($open), 0, self::QUESTIONS);
    }

    /**
     * @param array<int, array<string, mixed>> $activities
     * @param list<int>|null $registered
     * @param list<array<string, mixed>> $rosters the pilot's personal rosters, as sent by vAMSYS
     * @param array<int, array<string, mixed>|null> $answers by activity: the progress vAMSYS sent, or null for none
     * @return array{kinds: list<array{kind: string, count: int, more: bool}>, top: array{name: string, completed: bool, picture: ?string}|null}|null null without any. more: some couldn't be asked about
     */
    public function count(array $activities, ?array $registered, array $rosters, array $answers = []): ?array
    {
        $kinds = $tops = $more = [];
        foreach ($activities as $id => $activity) {
            [$order, $maybe] = $this->fits($id, $activity, $registered);
            if ($order === null && $maybe !== null) {
                if (!array_key_exists($id, $answers)) {
                    $more[$activity['kind']] = true;
                } elseif ($answers[$id] !== null && ($this->inYear($answers[$id]['created_at'] ?? null) || $this->inYear($answers[$id]['updated_at'] ?? null))) {
                    $order = [(int) self::isDone($answers[$id]['status'] ?? null)] + $maybe;
                }
            }
            if ($order !== null) {
                $kinds[$activity['kind']] = ($kinds[$activity['kind']] ?? 0) + 1;
                $tops[] = ['order' => $order, 'name' => $activity['name'], 'completed' => $order[0] === 1, 'picture' => $activity['picture']];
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
            'kinds' => array_map(static fn (string $kind, int $count): array => ['kind' => $kind, 'count' => $count, 'more' => isset($more[$kind])], array_keys($kinds), $kinds),
            'top' => $tops === [] ? null : array_diff_key($tops[0], ['order' => 1]),
        ];
    }

    /**
     * One activity, without looking at registrations: where one is needed, vAMSYS has to be asked.
     *
     * @return array{?bool, bool} whether the flights complete it, or null if they can't say, and whether vAMSYS has to confirm that the pilot took part
     */
    public function judge(int $id, array $activity): array
    {
        [$sure, $maybe] = $this->fits($id, ['registration' => false] + $activity, null);
        return $sure === null ? [null, $maybe !== null] : [$sure[0] === 1, $activity['registration']];
    }

    /** @return array{list<int>|null, list<int>|null} completed, legs, last flight and ID: from rules a flight can answer, and from the others */
    private function fits(int $id, array $activity, ?array $registered): array
    {
        $best = [null, null];
        foreach (!$activity['registration'] || in_array($id, $registered ?? [], true) ? $activity['rules'] : [] as $rule) {
            [$flown, $last] = $this->legs($activity, $rule);
            if ($flown > 0) {
                $completed = !$activity['every_leg'] || $flown === count($rule['legs']);
                $which = (int) $rule['ask'];
                $best[$which] = max($best[$which] ?? [], [(int) $completed, $activity['every_leg'] ? $flown : 1, $last, -$id]);
            }
        }
        return $best;
    }

    /** vAMSYS sends "Complete", but its documentation has "completed" and "complete". */
    public static function isDone(mixed $status): bool
    {
        return is_string($status) && in_array(strtolower($status), ['complete', 'completed'], true);
    }

    private function inYear(mixed $time): bool
    {
        return Flight::time($time)?->format('Y') === (string) $this->year;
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
