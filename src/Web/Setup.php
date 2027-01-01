<?php

declare(strict_types=1);

namespace Debrief\Web;

use DateTimeImmutable;
use Debrief\Config\Config;
use Debrief\Demo\DemoPilots;

/** What every page needs to know before it can show anything. */
final readonly class Setup
{
    /** Colours until the VA sets its own in the staff console. */
    public const NEUTRAL = ['#24425c', '#c9d6df'];

    private function __construct(
        public ?Config $config,
        /** @var array<string, mixed> the settings, in demo mode filled up with those of the made-up VA */
        public array $settings,
        public bool $demo,
        public int $year,
    ) {
    }

    /** The demo is available when it is switched on, or while nothing is set up yet. Never beside the real thing. */
    public static function read(bool $demoRequested = false): self
    {
        $config = Config::load(DEBRIEF_ROOT . '/custom/config.php');
        $demo = $config === null ? $demoRequested && !is_file(DEBRIEF_ROOT . '/var/installed.php') : $config->isDemo() && $config->errors() === [];
        $settings = ($config ?? Config::fromArray([]))->values;
        if ($demo) {
            foreach (DemoPilots::settings() as $section => $values) {
                // Show the VA's own texts where it has some.
                $own = array_filter($settings[$section], static fn (mixed $v): bool => $v !== '');
                $settings[$section] = array_is_list($values) ? ($own ?: $values) : $own + $values;
            }
        }
        $year = Calendar::yearShown(new DateTimeImmutable(), self::timezone($settings));
        return new self($config, $settings, $demo, $year);
    }

    /** @param array<string, mixed> $settings */
    private static function timezone(array $settings): string
    {
        $zone = $settings['va']['timezone'];
        return is_string($zone) && in_array($zone, \DateTimeZone::listIdentifiers(), true) ? $zone : 'UTC';
    }
}
