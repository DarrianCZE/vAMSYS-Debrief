<?php

declare(strict_types=1);

namespace Debrief\Vamsys;

use Closure;

/** Counts requests and time, and asks before every call whether it may go on. */
final class Client
{
    private int $sent = 0;
    private ?int $remaining = null;

    /**
     * @param int $most requests in total
     * @param float $until microtime after which nothing new is started
     * @param Closure(): ?string $stop a reason to stop, or null. Asked before every call
     * @param Closure(int): void $report gets every new number of requests left
     */
    public function __construct(private readonly Http $http, private readonly int $most, private readonly float $until, private readonly Closure $stop, private readonly Closure $report)
    {
    }

    /**
     * @param array<array-key, Request> $requests
     * @return array<array-key, Response>
     */
    public function send(#[\SensitiveParameter] array $requests): array
    {
        foreach ($requests as $request) {
            if (!Address::isAllowed($request->path)) {
                throw new Failure('error');
            }
        }
        $reason = ($this->stop)();
        if ($reason !== null) {
            throw new Failure($reason);
        }
        if ($this->sent + count($requests) > $this->most) {
            throw new Failure('too_many');
        }
        if (microtime(true) > $this->until) {
            throw new Failure('error');
        }
        $this->sent += count($requests);
        $responses = $this->http->send($requests);
        $left = array_filter(array_map(static fn (Response $r): ?int => $r->status === 429 ? 0 : $r->remaining(), $responses), static fn (?int $n): bool => $n !== null);
        if ($left !== []) {
            $this->remaining = min($left);
            ($this->report)($this->remaining);
        }
        return $responses;
    }

    /** Requests this visit may still send. */
    public function free(): int
    {
        return $this->most - $this->sent;
    }

    /** Requests the whole airline has left this minute, if vAMSYS has said so. */
    public function remaining(): ?int
    {
        return $this->remaining;
    }
}
