<?php

declare(strict_types=1);

namespace Debrief\Vamsys;

final readonly class Request
{
    /**
     * @param string $path below the fixed address
     * @param array<string, string|int> $query
     * @param array<string, string>|null $form makes it a POST
     */
    public function __construct(
        public string $path,
        public array $query = [],
        #[\SensitiveParameter] public ?string $token = null,
        #[\SensitiveParameter] public ?array $form = null,
    ) {
    }
}
