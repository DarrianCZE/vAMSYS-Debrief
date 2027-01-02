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
        $best = $stats->busiestMonth();
        // One flight makes no month a busy one.
        return $best === null || $best['count'] < 2 ? null : $best + ['months' => $stats->months()];
    }
};
