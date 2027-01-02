<?php

declare(strict_types=1);

namespace Debrief\Web;

use DateTimeImmutable;
use DateTimeZone;
use Debrief\Store\Store;

/** The main switch and the dates. Off is the default, and also applies if the file is missing or damaged. */
final readonly class Opening
{
    private function __construct(public bool $on, public ?string $opens, public ?string $closes)
    {
    }

    public static function read(Store $store): self
    {
        $data = $store->read('status') ?? [];
        $day = static fn (string $key): ?string => self::isDay($data[$key] ?? null) ? $data[$key] : null;
        return new self(($data['on'] ?? null) === true, $day('opens'), $day('closes'));
    }

    public function save(Store $store): void
    {
        $store->write('status', ['on' => $this->on, 'opens' => $this->opens, 'closes' => $this->closes] + ($store->read('status') ?? []));
    }

    /** off, before, open or after */
    public function phase(DateTimeImmutable $now, string $timezone): string
    {
        $today = $now->setTimezone(new DateTimeZone($timezone))->format('Y-m-d');
        return match (true) {
            !$this->on => 'off',
            $this->opens !== null && $today < $this->opens => 'before',
            $this->closes !== null && $today > $this->closes => 'after',
            default => 'open',
        };
    }

    /** Without an opening date, it opens at once. It closes on 31 January, or 30 days after a later opening. */
    public function turn(bool $on, string $today): self
    {
        if (!$on) {
            return new self(false, $this->opens, $this->closes);
        }
        $opens = $this->opens ?? $today;
        $year = substr($opens, 0, 4);
        $closes = $this->closes ?? ($opens <= "$year-01-31" ? "$year-01-31" : min("$year-12-31", (new DateTimeImmutable($opens))->modify('+30 days')->format('Y-m-d')));
        return new self(true, $opens, $closes);
    }

    /** null if the dates are wrong */
    public function dates(mixed $opens, mixed $closes): ?self
    {
        $fine = self::isDay($opens) && self::isDay($closes) && $closes >= $opens && substr($opens, 0, 4) === substr($closes, 0, 4);
        return $fine ? new self($this->on, $opens, $closes) : null;
    }

    private static function isDay(mixed $value): bool
    {
        return is_string($value) && preg_match('/^(20\d\d)-(\d\d)-(\d\d)$/', $value, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1]);
    }
}
