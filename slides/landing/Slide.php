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
        $flight = $stats->smoothestLanding();
        return $flight === null ? null : ['rate' => $flight->landingRate, 'airport' => $context->airport($flight->to)];
    }
};
