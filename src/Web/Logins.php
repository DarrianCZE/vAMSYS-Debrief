<?php

declare(strict_types=1);

namespace Debrief\Web;

use Debrief\Store\Store;

/**
 * One-time tickets for a staff login, a setup login, a staff test and a check of the vAMSYS API. Each kind works only for its
 * own purpose. The number of logins is limited for the whole site, because each uses vAMSYS requests.
 */
final readonly class Logins
{
    private const LIFE = 600;
    private const PER_MINUTE = 10;

    public function __construct(private Store $store)
    {
    }

    /** @param string $kind staff, setup, test or check @return string|null null if there were too many */
    public function ticket(string $kind, int $now): ?string
    {
        return $this->store->change('logins', static function (?array $data) use ($kind, $now): array {
            [$tickets, $recent] = self::clean($data, $now);
            if (count($recent) >= self::PER_MINUTE) {
                return [null, null];
            }
            $ticket = bin2hex(random_bytes(24));
            $tickets[hash('sha256', $ticket)] = ['kind' => $kind, 'until' => $now + self::LIFE];
            return [['tickets' => $tickets, 'recent' => [...$recent, $now]], $ticket];
        });
    }

    /** @param bool $keep only looks whether it is valid */
    public function accept(#[\SensitiveParameter] mixed $ticket, string $kind, int $now, bool $keep = false): bool
    {
        if (!is_string($ticket) || !preg_match('/^[0-9a-f]{48}$/', $ticket)) {
            return false;
        }
        return $this->store->change('logins', static function (?array $data) use ($ticket, $kind, $now, $keep): array {
            [$tickets, $recent] = self::clean($data, $now);
            $key = hash('sha256', $ticket);
            if (($tickets[$key]['kind'] ?? null) !== $kind) {
                return [null, false];
            }
            if (!$keep) {
                unset($tickets[$key]);
            }
            return [['tickets' => $tickets, 'recent' => $recent], true];
        });
    }

    /** @return array{array<string, array{kind: string, until: int}>, list<int>} */
    private static function clean(?array $data, int $now): array
    {
        $tickets = array_filter(is_array($data['tickets'] ?? null) ? $data['tickets'] : [], static fn (mixed $t): bool => is_array($t) && is_string($t['kind'] ?? null) && is_int($t['until'] ?? null) && $t['until'] > $now);
        $recent = array_filter(is_array($data['recent'] ?? null) ? $data['recent'] : [], static fn (mixed $time): bool => is_int($time) && $now - $time < 60);
        return [$tickets, array_values($recent)];
    }
}
