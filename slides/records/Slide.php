<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::Pireps];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $day = $stats->busiestDay();
        $run = $stats->longestRun();
        // One flight on one day is no record.
        return $day === null || max($day['count'], $run) < 2 ? null : ['inOneDay' => $day['count'], 'day' => $day['day'], 'run' => $run];
    }
};
