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
        $networks = $stats->networks();
        return $networks === [] ? null : ['networks' => array_slice($networks, 0, 4)];
    }
};
