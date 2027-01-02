<?php

declare(strict_types=1);

namespace Debrief\Demo;

use DateTimeZone;
use Debrief\Slides\{Registry, SlideContext, Story};
use Debrief\Stats\YearStats;
use Random\Engine\Mt19937;
use Random\Randomizer;

/** The story of a made-up pilot. */
final class DemoStory
{
    /**
     * @param array<string, mixed> $settings
     * @return array<string, mixed>|null
     */
    public static function build(string $pilot, int $year, array $settings, Registry $registry): ?array
    {
        $data = DemoPilots::get($pilot, $year);
        if ($data === null) {
            return null;
        }
        $stats = new YearStats(
            $data['pireps'],
            $year,
            $data['names'],
            new DateTimeZone('UTC'),
            $settings,
            $data['bookings'],
            $data['progress'],
            $data['badges'],
        );
        // Always the same order, so the demo looks the same every time.
        $shuffle = static fn (array $items): array => (new Randomizer(new Mt19937(7)))->shuffleArray($items);
        $context = new SlideContext($data['first_name'], $year, $settings, $data['names'], $shuffle, DemoPilots::airline($pilot, $year), DemoPilots::participation($pilot));
        return [
            'first_name' => $data['first_name'],
            'year' => $year,
            'slides' => Story::build($registry, $settings['slides'], $stats, $context),
        ];
    }
}
