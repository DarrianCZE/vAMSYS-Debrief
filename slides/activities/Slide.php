<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::Activities];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $activities = $stats->activities();
        return $activities === [] ? null : ['activities' => $activities];
    }
};
