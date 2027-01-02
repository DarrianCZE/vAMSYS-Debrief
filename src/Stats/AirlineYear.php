<?php

declare(strict_types=1);

namespace Debrief\Stats;

/** What the whole airline did in one year. Only totals, and nothing about a single pilot. */
final readonly class AirlineYear
{
    /** An average of few people can reveal what one of them did. VAs can't change these limits. */
    public const PILOTS = 20;
    public const FLIGHTS = 500;
    public const MOST_BY_ONE = 20; // percent

    /**
     * @param int $accepted PIREPs in the year
     * @param ?float $landingRate the average, negative, or null if vAMSYS has none
     * @param bool $enoughPilots whether the airline has at least PILOTS current pilots
     * @param ?int $seconds the flight time. This and the next ones are null if vAMSYS has none, or if the download is older than they are
     * @param ?int $distance in nautical miles
     * @param ?int $cargo in the same unit as the pilots' bookings
     */
    public function __construct(
        public int $year,
        public int $accepted,
        public ?float $landingRate,
        public bool $enoughPilots,
        public ?int $seconds = null,
        public ?int $distance = null,
        public ?int $passengers = null,
        public ?int $cargo = null,
    ) {
    }

    /** Whether nothing about other pilots can be worked out from a comparison with these totals. */
    public function isSafeFor(int $flights): bool
    {
        return $this->enoughPilots && $this->accepted >= self::FLIGHTS && $flights * 100 <= self::MOST_BY_ONE * $this->accepted;
    }
}
