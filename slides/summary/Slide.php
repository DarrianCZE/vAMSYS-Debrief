<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::FirstName, Need::Pireps, Need::AircraftNames];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $landing = $stats->smoothestLanding();
        $button = $context->settings['button'];
        return [
            'name' => $context->firstName,
            'title' => $stats->title(),
            'flights' => $stats->flights(),
            'minutes' => $stats->minutes(),
            'laps' => $stats->distance() / YearStats::EARTH_NM,
            'airports' => $stats->airportsVisited(),
            'aircraft' => $stats->aircraftTypes()[0]['name'] ?? null,
            'landing' => $landing === null ? null : ['value' => $landing['value'], 'unit' => $landing['unit']],
            'button' => $button['label'] !== '' && $button['url'] !== '' ? $button : null,
        ];
    }
};
