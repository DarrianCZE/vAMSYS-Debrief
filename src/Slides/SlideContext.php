<?php

declare(strict_types=1);

namespace Debrief\Slides;

use Closure;
use Debrief\Stats\Names;

/** What a slide may know besides the statistics. */
final readonly class SlideContext
{
    /**
     * @param array<string, mixed> $settings
     * @param Closure(list<mixed>): list<mixed> $shuffle
     */
    public function __construct(
        public string $firstName,
        public int $year,
        public array $settings,
        public Names $names,
        private Closure $shuffle,
    ) {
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
