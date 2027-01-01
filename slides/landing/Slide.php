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
        $landing = $stats->smoothestLanding();
        return $landing === null ? null : [
            'value' => $landing['value'],
            'unit' => $landing['unit'],
            'airport' => $context->airport($landing['flight']->to),
        ];
    }
};
