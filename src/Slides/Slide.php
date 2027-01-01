<?php

declare(strict_types=1);

namespace Debrief\Slides;

use Debrief\Stats\YearStats;

interface Slide
{
    /** @return list<Need> */
    public function needs(): array;

    /**
     * Finished values for the browser, or null to skip the slide.
     *
     * @return array<string, mixed>|null
     */
    public function data(YearStats $stats, SlideContext $context): ?array;
}
