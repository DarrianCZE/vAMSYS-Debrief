<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::Pireps, Need::Bookings, Need::AirlinePassengers];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $passengers = $stats->passengers();
        return $passengers ? ['passengers' => $passengers, 'more' => $stats->morePassengersThanAverage($context->airline)] : null;
    }
};
