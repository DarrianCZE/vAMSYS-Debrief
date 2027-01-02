<?php

declare(strict_types=1);

namespace Debrief\Vamsys;

/** Loads pictures of activities. They are public files, so no token is ever sent along. */
interface Pictures
{
    /**
     * Loads all of them at the same time.
     *
     * @param list<string> $addresses
     * @return array<string, ?string> the file by its address, or null after any problem
     */
    public function load(array $addresses, int $mostBytes): array;
}
