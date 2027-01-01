<?php

declare(strict_types=1);

namespace Debrief\Web;

use DateTimeImmutable;
use DateTimeZone;

final class Calendar
{
    /** The last full calendar year. Uses the VA's time zone, like the opening dates. */
    public static function yearShown(DateTimeImmutable $now, string $timezone): int
    {
        return (int) $now->setTimezone(new DateTimeZone($timezone))->format('Y') - 1;
    }
}
