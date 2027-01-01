<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\YearStats;

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $thanks = $context->settings['thanks'];
        return trim($thanks['message']) === '' ? null : ['message' => $thanks['message'], 'signed' => $thanks['signed']];
    }
};
