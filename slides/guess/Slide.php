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
        $types = array_slice($stats->aircraftTypes() ?? [], 0, 3);
        // With a tie at the top, two answers would be right.
        if (count($types) < 2 || $types[0]['count'] === $types[1]['count']) {
            return null;
        }
        $names = array_column($types, 'name');
        $options = $context->shuffled($names);
        return ['options' => $options, 'answer' => array_search($names[0], $options, true), 'count' => $types[0]['count']];
    }
};
