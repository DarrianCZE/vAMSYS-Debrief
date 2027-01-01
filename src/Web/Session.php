<?php

declare(strict_types=1);

namespace Debrief\Web;

use Debrief\Store\Store;

/**
 * Who is signed in to the console or the setup. Debrief keeps this in its own file, because other
 * customers of the host might be able to read PHP's sessions. Only a hash of the cookie is saved.
 */
final readonly class Session
{
    public const LIFE = 1800;

    private function __construct(
        private Store $store,
        private string $id,
        public string $kind,
        public int $until,
        /** Sent with every action, so that no other site can start one. */
        public string $token,
        /** Until when the protected settings are open. */
        public int $protectedUntil,
    ) {
    }

    /** @param string $people a fingerprint of the staff list: changing the list ends all sessions */
    public static function start(Store $store, string $kind, int $now, string $people = '', bool $protected = false): self
    {
        $id = bin2hex(random_bytes(32));
        $entry = ['kind' => $kind, 'until' => $now + self::LIFE, 'people' => $people, 'token' => bin2hex(random_bytes(32)), 'protected' => $protected ? $now + self::LIFE : 0];
        $store->change('sessions', static function (?array $data) use ($id, $kind, $entry, $now): array {
            // Two people can't set up at once: the newer one goes on.
            $others = array_filter(self::entries($data, $now), static fn (array $e): bool => $kind === 'staff' || $e['kind'] !== $kind);
            return [['sessions' => $others + [hash('sha256', $id) => $entry]], null];
        });
        self::cookie($kind, $id, $now + self::LIFE);
        return new self($store, $id, $kind, $entry['until'], $entry['token'], $entry['protected']);
    }

    public static function current(Store $store, string $kind, int $now, string $people = ''): ?self
    {
        $id = $_COOKIE[self::name($kind)] ?? null;
        if (!is_string($id) || !preg_match('/^[0-9a-f]{64}$/', $id)) {
            return null;
        }
        $entry = self::entries($store->read('sessions'), $now)[hash('sha256', $id)] ?? null;
        if ($entry === null || $entry['kind'] !== $kind || !hash_equals($entry['people'], $people)) {
            return null;
        }
        return new self($store, $id, $kind, $entry['until'], $entry['token'], $entry['protected']);
    }

    public function protectedOpen(int $now): bool
    {
        return $this->protectedUntil > $now;
    }

    /** A setup code opens the protected settings and renews the session, so that both end together. */
    public function openProtected(int $now, string $people): self
    {
        $this->end($now);
        return self::start($this->store, $this->kind, $now, $people, true);
    }

    public function end(int $now): void
    {
        $this->store->change('sessions', function (?array $data) use ($now): array {
            $entries = self::entries($data, $now);
            unset($entries[hash('sha256', $this->id)]);
            return [['sessions' => $entries], null];
        });
        self::cookie($this->kind, '', 1);
    }

    /** @return array<string, array{kind: string, until: int, people: string, token: string, protected: int}> */
    private static function entries(?array $data, int $now): array
    {
        return array_filter(is_array($data['sessions'] ?? null) ? $data['sessions'] : [], static fn (mixed $e): bool => is_array($e) && is_string($e['kind'] ?? null)
            && is_int($e['until'] ?? null) && $e['until'] > $now && is_string($e['people'] ?? null) && is_string($e['token'] ?? null) && is_int($e['protected'] ?? null));
    }

    private static function name(string $kind): string
    {
        return "debrief_$kind";
    }

    private static function cookie(string $kind, string $value, int $until): void
    {
        if (!headers_sent()) {
            setcookie(self::name($kind), $value, ['expires' => $until, 'path' => Address::folder(), 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
        }
    }
}
