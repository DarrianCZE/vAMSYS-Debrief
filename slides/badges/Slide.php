<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::Badges];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $badges = $stats->badges();
        return $badges === [] ? null : ['count' => count($badges), 'names' => array_slice($badges, 0, 6)];
    }
};
