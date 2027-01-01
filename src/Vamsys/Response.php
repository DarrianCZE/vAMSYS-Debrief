<?php

declare(strict_types=1);

namespace Debrief\Vamsys;

final readonly class Response
{
    /** @param array<string, string> $headers with lower-case names; status 0 means no answer */
    public function __construct(public int $status, public array $headers = [], #[\SensitiveParameter] public string $body = '')
    {
    }

    /** @return array<string, mixed>|null null unless it really is JSON: vAMSYS can answer with a web page and HTTP 200 */
    public function json(): ?array
    {
        if (!str_contains(strtolower($this->headers['content-type'] ?? ''), 'json')) {
            return null;
        }
        $data = json_decode($this->body, true, 64);
        return is_array($data) ? $data : null;
    }

    public function remaining(): ?int
    {
        $value = $this->headers['x-ratelimit-remaining'] ?? '';
        return ctype_digit($value) ? (int) $value : null;
    }

    /** Whether the answer names one of these problems. Where exactly it stands isn't documented. */
    public function names(string $problem): bool
    {
        $found = false;
        $data = $this->json() ?? [];
        array_walk_recursive($data, static function (mixed $value) use (&$found, $problem): void {
            $found = $found || $value === $problem;
        });
        return $found;
    }
}
