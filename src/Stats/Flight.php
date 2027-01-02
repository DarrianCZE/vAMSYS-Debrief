<?php

declare(strict_types=1);

namespace Debrief\Stats;

use DateTimeImmutable;
use DateTimeZone;

/** One flight that counts. The rules are in docs/DESIGN.md, section 6. */
final readonly class Flight
{
    private const MAX_MINUTES = 24 * 60;
    /** Hours brought along from another VA. They are PIREPs, but nobody flew them here. */
    private const NOT_FLOWN = ['transfer', 'invite'];

    public function __construct(
        public int $id,
        public ?int $bookingId,
        public ?int $aircraftId,
        public int $from,
        public int $to,
        public DateTimeImmutable $departure,
        public int $minutes,
        /** The time the airline gives for it, with or without taxiing. Only for comparing it with the airline's total, which is the sum of these. */
        public int $credited,
        public int $distance,
        public ?int $landingRate,
        public ?string $network,
    ) {
    }

    /**
     * Turns a PIREP from vAMSYS into a flight, or returns null if it doesn't count.
     *
     * @param array<string, mixed> $pirep
     * @param list<string> $statuses
     */
    public static function fromPirep(array $pirep, int $year, array $statuses): ?self
    {
        $id = self::int($pirep['id'] ?? null);
        $from = self::int($pirep['departure_id'] ?? null);
        $to = self::int($pirep['arrival_id'] ?? null);
        $minutes = self::int($pirep['flight_time'] ?? null);
        $type = $pirep['type'] ?? null;
        if (!in_array($pirep['status'] ?? null, $statuses, true)
            || ($pirep['deleted_at'] ?? null) !== null
            || (is_string($type) && in_array(strtolower($type), self::NOT_FLOWN, true))
            || $id === null || $from === null || $to === null
            || $minutes === null || $minutes < 0 || $minutes > self::MAX_MINUTES
        ) {
            return null;
        }
        $departure = self::time($pirep['departure_time'] ?? null);
        if ($departure === null || (int) $departure->format('Y') !== $year) {
            return null;
        }
        $network = $pirep['network'] ?? null;
        $credited = self::int($pirep['credits'] ?? null);
        return new self(
            $id,
            self::int($pirep['booking_id'] ?? null),
            self::int($pirep['aircraft_id'] ?? null),
            $from,
            $to,
            $departure,
            $minutes,
            // Without a believable one, 0: that makes the pilot's average lower, and never flatters.
            $credited !== null && $credited > 0 && $credited <= self::MAX_MINUTES ? $credited : 0,
            max(0, self::int($pirep['distance'] ?? null) ?? 0),
            self::int($pirep['landing_rate'] ?? null),
            is_string($network) && $network !== '' ? $network : null,
        );
    }

    public static function time(mixed $value): ?DateTimeImmutable
    {
        // Only full ISO 8601 times. PHP would also accept words like "tomorrow".
        if (!is_string($value) || !preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:?\d\d)$/', $value)) {
            return null;
        }
        try {
            return (new DateTimeImmutable($value))->setTimezone(new DateTimeZone('UTC'));
        } catch (\Exception) {
            return null;
        }
    }

    private static function int(mixed $value): ?int
    {
        $int = filter_var($value, FILTER_VALIDATE_INT);
        return is_int($int) && !is_bool($value) ? $int : null;
    }
}
