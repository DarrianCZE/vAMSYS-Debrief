<?php

declare(strict_types=1);

namespace Debrief\Update;

/** Loads something from GitHub. */
interface Fetch
{
    /** The whole answer, or null after any problem. */
    public function text(string $url, int $mostBytes): ?string;

    /** Saves a download in a file. False if it couldn't be finished. */
    public function file(string $url, string $file, int $mostBytes): bool;
}
