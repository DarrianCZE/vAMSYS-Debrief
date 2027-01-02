<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::Pireps, Need::AirlineDistance];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $distance = $stats->distance();
        return $distance === 0 ? null : ['distance' => $distance, 'laps' => $distance / YearStats::EARTH_NM, 'one_in' => $stats->shareOfDistance($context->airline)];
    }
};
