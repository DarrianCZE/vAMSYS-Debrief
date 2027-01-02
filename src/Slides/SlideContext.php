<?php

declare(strict_types=1);

namespace Debrief\Slides;

use Closure;
use Debrief\Stats\{AirlineYear, Names};

/** What a slide may know besides the statistics. */
final readonly class SlideContext
{
    /**
     * @param array<string, mixed> $settings
     * @param Closure(list<mixed>): list<mixed> $shuffle
     * @param ?AirlineYear $airline the airline's totals of this year, if there are any
     * @param ?array<string, mixed> $participation every kind of activity, see Stats\Participation. Only if a slide needs it
     */
    public function __construct(
        public string $firstName,
        public int $year,
        public array $settings,
        public Names $names,
        private Closure $shuffle,
        public ?AirlineYear $airline = null,
        public ?array $participation = null,
    ) {
    }

    /** For slides that don't compare anything. */
    public function withoutAirline(): self
    {
        return new self($this->firstName, $this->year, $this->settings, $this->names, $this->shuffle, null, $this->participation);
    }

    /** @return array{code: string, name: string}|null */
    public function airport(int $id): ?array
    {
        return $this->names->airport($id);
    }

    /**
     * @param list<mixed> $items
     * @return list<mixed>
     */
    public function shuffled(array $items): array
    {
        return ($this->shuffle)($items);
    }
}
