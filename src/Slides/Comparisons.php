<?php

declare(strict_types=1);

namespace Debrief\Slides;

/** The slide "You and the airline", and the line with a comparison on five other slides. */
final class Comparisons
{
    /**
     * Built, but only the demo shows them until this is true. That needs the owner's approval of the
     * consent text and the privacy documents, and a live test of how vAMSYS counts the airline's
     * totals: see question 16 in docs/VAMSYS-API.md.
     */
    public const LIVE = false;

    /** The slide with nothing but comparisons. */
    public const SLIDE = 'airline';

    /** What the lines need. */
    public const LINES = [Need::AirlineTime, Need::AirlineDistance, Need::AirlinePassengers, Need::AirlineCargo];

    /** Whether any of these needs the airline's totals. @param list<Need> $needs */
    public static function areIn(array $needs): bool
    {
        return array_filter($needs, static fn (Need $need): bool => $need === Need::AirlineTotals || in_array($need, self::LINES, true)) !== [];
    }
}
