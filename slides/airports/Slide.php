<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::Pireps, Need::AirportNames];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $base = $stats->mainBase();
        $baseName = $base === null ? null : $context->airport($base['id']);
        $top = [];
        foreach ($baseName === null ? [] : $stats->topAirports(3) as $airport) {
            $name = $context->airport($airport['id']);
            if ($name !== null) {
                $top[] = $name + ['count' => $airport['count']];
            }
        }
        return ['visited' => $stats->airportsVisited(), 'base' => $baseName, 'top' => $top];
    }
};
