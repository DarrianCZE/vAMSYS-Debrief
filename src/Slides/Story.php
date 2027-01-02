<?php

declare(strict_types=1);

namespace Debrief\Slides;

use Debrief\Stats\YearStats;

/** Puts the slides of one pilot together. */
final class Story
{
    /** With only 1 or 2 flights, records and titles would mean nothing. */
    private const SHORT = ['welcome', 'flights', 'distance', 'map', 'longest', 'thanks', 'summary'];

    /**
     * @param list<string> $ids
     * @return list<array{id: string, data: array<string, mixed>}> empty if the pilot has no flights
     */
    public static function build(Registry $registry, array $ids, YearStats $stats, SlideContext $context): array
    {
        if ($stats->flights() === 0) {
            return [];
        }
        $slides = [];
        foreach ($ids as $id) {
            if ($stats->flights() < 3 && !in_array($id, self::SHORT, true)) {
                continue;
            }
            // The consent text names what is compared from the same needs, so a slide can't compare more than it says.
            $compares = Comparisons::areIn($registry->needsOf($id, $ids));
            $data = $registry->get($id)?->data($stats, $compares ? $context : $context->withoutAirline());
            if ($data !== null) {
                $slides[] = ['id' => $id, 'data' => $data];
            }
        }
        return $slides;
    }
}
