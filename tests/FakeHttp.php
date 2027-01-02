<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

use Debrief\Vamsys\{Http, Request, Response};

/** Answers from a list of functions by path, and remembers every request. */
final class FakeHttp implements Http
{
    /** @var list<Request> */
    public array $asked = [];

    /** @param array<string, mixed> $answers path => data, a Response, or a function that gets the request */
    public function __construct(public array $answers, public int $remaining = 90)
    {
    }

    public function send(array $requests): array
    {
        $responses = [];
        foreach ($requests as $key => $request) {
            $this->asked[] = $request;
            $answer = $this->answers[preg_replace('~^/api/v3/(pilot|operations)~', '', $request->path)] ?? new Response(404, self::json());
            $answer = $answer instanceof Closure ? $answer($request) : $answer;
            $responses[$key] = $answer instanceof Response ? $answer : new Response(200, self::json() + ['x-ratelimit-remaining' => (string) $this->remaining], json_encode($answer));
        }
        return $responses;
    }

    /** @return array<string, string> */
    public static function json(): array
    {
        return ['content-type' => 'application/json; charset=utf-8'];
    }

    public function count(string $path): int
    {
        return count(array_filter($this->asked, static fn (Request $r): bool => str_ends_with($r->path, $path)));
    }
}
