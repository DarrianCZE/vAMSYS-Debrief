<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::Pireps, Need::AircraftNames];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $types = $stats->aircraftTypes();
        // After a single flight, no type was the pilot's "office".
        if (($types[0]['count'] ?? 0) < 2) {
            return null;
        }
        return ['types' => array_slice($types, 0, 3), 'tails' => $stats->registrations(3) ?? []];
    }
};
