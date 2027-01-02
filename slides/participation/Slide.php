<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::Pireps, Need::AircraftNames, Need::Participation];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $all = $context->participation;
        return $all === null ? null : ['count' => array_sum(array_column($all['kinds'], 'count')), 'more' => in_array(true, array_column($all['kinds'], 'more'), true)] + $all;
    }
};
