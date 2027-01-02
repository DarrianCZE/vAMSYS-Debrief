<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::FirstName, Need::Pireps, Need::AirlineTime];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        return [
            'name' => $context->firstName,
            'flights' => $stats->flights(),
            'minutes' => $stats->minutes(),
            'longer' => $stats->longerThanAverage($context->airline),
        ];
    }
};
