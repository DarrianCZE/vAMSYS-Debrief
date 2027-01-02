<?php

declare(strict_types=1);

namespace Debrief\Queue;

use Debrief\Store\Store;

/**
 * Lets pilots in one after another, so that vAMSYS's limit for the whole airline isn't used up.
 * A ticket is a random number. Nothing about the pilot is ever stored with it.
 */
final readonly class Queue
{
    public const LIMIT = 100; // requests per minute for the whole airline
    private const WAITING = 120;
    private const ADMITTED = 180;
    private const LOADING = 120;
    /** So long a turn waits for its page to ask. Pages in the background ask about once a minute. */
    private const PICK_UP = 75;
    /** So long a closed page keeps its place. It could only be a reload. */
    private const AWAY = 20;

    public function __construct(
        private Store $store,
        private int $reserve,
        private int $cost,
        private int $most,
    ) {
    }

    /**
     * @param bool $test a staff test goes ahead of the queue, but still respects the limit
     * @return array<string, mixed> the same as check(), with the new ticket, or status "full"
     */
    public function join(int $now, bool $test = false): array
    {
        return $this->change($now, function (array &$q) use ($now, $test): array {
            if (count(array_filter($q['tickets'], static fn (array $t): bool => $t['status'] === 'waiting')) >= $this->most && !$test) {
                return ['status' => 'full'];
            }
            $ticket = bin2hex(random_bytes(20));
            $q['last'] = ($q['last'] ?? 0) + 1;
            $q['tickets'][$ticket] = ['order' => $q['last'], 'first' => $test, 'seen' => $now, 'status' => 'waiting'];
            $this->admit($q, $now);
            self::pickUp($q, $ticket, $now);
            return ['ticket' => $ticket] + $this->place($q, $ticket, $now);
        });
    }

    /** @return array<string, mixed> status: waiting (with ahead, minutes, next), admitted (with seconds), or gone */
    public function check(string $ticket, int $now): array
    {
        return $this->change($now, function (array &$q) use ($ticket, $now): array {
            unset($q['tickets'][$ticket]['away']);
            if (($q['tickets'][$ticket]['status'] ?? null) === 'waiting') {
                $q['tickets'][$ticket]['seen'] = $now;
            }
            $this->admit($q, $now);
            self::pickUp($q, $ticket, $now);
            return $this->place($q, $ticket, $now);
        });
    }

    /** A turn can be used once. @return string|null pilot or test, or null if it isn't this ticket's turn */
    public function begin(string $ticket, int $now): ?string
    {
        return $this->change($now, static function (array &$q) use ($ticket, $now): ?string {
            if (($q['tickets'][$ticket]['status'] ?? null) !== 'admitted') {
                return null;
            }
            $test = !empty($q['tickets'][$ticket]['first']);
            $q['tickets'][$ticket] = ['order' => 0, 'seen' => $now, 'status' => 'loading'];
            return $test ? 'test' : 'pilot';
        });
    }

    public function isTest(string $ticket): bool
    {
        return !empty(($this->store->read('queue') ?? [])['tickets'][$ticket]['first']);
    }

    /** After a visit, and when somebody leaves. */
    public function leave(string $ticket, int $now): void
    {
        $this->change($now, static function (array &$q) use ($ticket): bool {
            unset($q['tickets'][$ticket]);
            return true;
        });
    }

    /** The page was closed or is loaded again. Only a page that asks again soon keeps its place. */
    public function away(string $ticket, int $now): void
    {
        $this->change($now, static function (array &$q) use ($ticket, $now): bool {
            if (in_array($q['tickets'][$ticket]['status'] ?? null, ['waiting', 'admitted'], true)) {
                $q['tickets'][$ticket]['away'] = $now;
            }
            return true;
        });
    }

    /** The last X-RateLimit-Remaining, from any answer of vAMSYS. */
    public function report(int $remaining, int $now): void
    {
        $this->change($now, static function (array &$q) use ($remaining, $now): bool {
            $q['remaining'] = max(0, min(self::LIMIT, $remaining));
            $q['reported'] = $now;
            return true;
        });
    }

    /** Requests left, as far as we know. Without a newer value, the full limit applies again after a minute. */
    public function remaining(int $now): int
    {
        return self::left($this->store->read('queue') ?? [], $now);
    }

    /** @return int pilots waiting, admitted or loading */
    public function busy(int $now): int
    {
        return $this->change($now, static fn (array &$q): int => count($q['tickets']));
    }

    /** When Debrief is turned off. */
    public function clear(): void
    {
        $this->store->delete('queue');
    }

    /**
     * @param array<string, mixed> $a
     * @param array<string, mixed> $b
     */
    private static function compare(array $a, array $b): int
    {
        return [empty($a['first']), $a['order']] <=> [empty($b['first']), $b['order']];
    }

    /** @param array<string, mixed> $q */
    private static function left(array $q, int $now): int
    {
        return isset($q['remaining'], $q['reported']) && $now - $q['reported'] < 60 ? (int) $q['remaining'] : self::LIMIT;
    }

    /** @param array<string, mixed> $q */
    private function admit(array &$q, int $now): void
    {
        $waiting = array_filter($q['tickets'], static fn (array $t): bool => $t['status'] === 'waiting');
        uasort($waiting, self::compare(...));
        $inside = count($q['tickets']) - count($waiting);
        $room = self::left($q, $now) - $this->reserve - $inside * $this->cost;
        foreach (array_keys($waiting) as $ticket) {
            // If nobody is inside, one always gets in once the limit is fresh, even if a visit costs more than is free.
            if ($room < $this->cost && !($inside === 0 && self::left($q, $now) === self::LIMIT)) {
                break;
            }
            $q['tickets'][$ticket] = ['seen' => $now, 'status' => 'admitted', 'called' => true] + $q['tickets'][$ticket];
            $room -= $this->cost;
            $inside++;
        }
    }

    /** The time to log in starts when the page learns that it is its turn. @param array<string, mixed> $q */
    private static function pickUp(array &$q, string $ticket, int $now): void
    {
        if (!empty($q['tickets'][$ticket]['called'])) {
            unset($q['tickets'][$ticket]['called']);
            $q['tickets'][$ticket]['seen'] = $now;
        }
    }

    /**
     * @param array<string, mixed> $q
     * @return array<string, mixed>
     */
    private function place(array $q, string $ticket, int $now): array
    {
        $mine = $q['tickets'][$ticket] ?? null;
        if ($mine === null || $mine['status'] === 'loading') {
            return ['status' => 'gone'];
        }
        if ($mine['status'] === 'admitted') {
            return ['status' => 'admitted', 'seconds' => $mine['seen'] + self::ADMITTED - $now];
        }
        $ahead = count(array_filter($q['tickets'], static fn (array $t): bool => $t['status'] === 'waiting' && self::compare($t, $mine) < 0));
        $perMinute = max(1, intdiv(self::LIMIT - $this->reserve, $this->cost));
        return [
            'status' => 'waiting', 'ahead' => $ahead, 'minutes' => round(($ahead + 1) / $perMinute, 1),
            // A little random, so that not everybody asks at the same moment.
            'next' => round(($ahead < 10 ? 5 : ($ahead < 50 ? 15 : 30)) * random_int(90, 110) / 100, 1),
        ];
    }

    /**
     * @template T
     * @param callable(array<string, mixed>&): T $change
     * @return T
     */
    private function change(int $now, callable $change): mixed
    {
        return $this->store->change('queue', static function (?array $q) use ($now, $change): array {
            $q = is_array($q['tickets'] ?? null) ? $q : ['tickets' => []];
            $lives = ['waiting' => self::WAITING, 'admitted' => self::ADMITTED, 'loading' => self::LOADING];
            $q['tickets'] = array_filter($q['tickets'], static fn (mixed $t): bool => is_array($t) && is_int($t['seen'] ?? null) && is_int($t['order'] ?? null)
                && isset($lives[$t['status'] ?? '']) && $now - $t['seen'] < (empty($t['called']) ? $lives[$t['status']] : self::PICK_UP)
                && !(is_int($t['away'] ?? null) && $now - $t['away'] >= self::AWAY));
            $result = $change($q);
            return [$q, $result];
        });
    }
}
