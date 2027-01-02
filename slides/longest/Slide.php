<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::Pireps, Need::AirportNames, Need::AirlineTime];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $flight = $stats->longestFlight();
        if ($flight === null) {
            return null;
        }
        $from = $context->airport($flight->from);
        $to = $context->airport($flight->to);
        $known = $from !== null && $to !== null;
        return [
            'minutes' => $flight->minutes,
            'distance' => $flight->distance,
            'from' => $known ? $from : null,
            'to' => $known ? $to : null,
            'times' => $stats->longestInAverages($context->airline),
        ];
    }
};
