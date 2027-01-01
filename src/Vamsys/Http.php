<?php

declare(strict_types=1);

namespace Debrief\Vamsys;

interface Http
{
    /**
     * Sends all of them at the same time and waits for every answer.
     *
     * @param array<array-key, Request> $requests
     * @return array<array-key, Response> with the same keys
     */
    public function send(#[\SensitiveParameter] array $requests): array;
}
