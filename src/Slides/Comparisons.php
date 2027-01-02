<?php

declare(strict_types=1);

namespace Debrief\Slides;

/** The slide "You and the airline", and the line with a comparison on five other slides. The lines are only there while the slide is on. */
final class Comparisons
{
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
