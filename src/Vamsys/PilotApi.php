<?php

declare(strict_types=1);

namespace Debrief\Vamsys;

/** The answers of the Pilot API that we use, checked. The token lives in this object only. */
final class PilotApi
{
    private ?string $token = null;

    public function __construct(private readonly Client $client)
    {
    }

    /** Turns the code from the login into a token. The refresh token is ignored, so it is gone at once. */
    public function signIn(int $clientId, string $redirect, #[\SensitiveParameter] string $code, #[\SensitiveParameter] string $verifier): void
    {
        [$answer] = $this->client->send([new Request('/oauth/token', form: [
            'grant_type' => 'authorization_code', 'client_id' => (string) $clientId, 'redirect_uri' => $redirect, 'code' => $code, 'code_verifier' => $verifier,
        ])]);
        $token = $answer->status === 200 ? ($answer->json()['access_token'] ?? null) : null;
        if (is_string($token) && $token !== '' && preg_match('/^[\x21-\x7e]+$/', $token)) {
            $this->token = $token;
            return;
        }
        throw new Failure(match (true) {
            $answer->status === 429 => 'busy',
            $answer->names('invalid_client') => 'client',
            $answer->names('invalid_grant') => 'expired',
            default => self::reason($answer),
        });
    }

    /**
     * @param array<array-key, string> $paths
     * @param array<array-key, array<string, string|int>> $queries
     * @return array<array-key, Response>
     */
    public function get(array $paths, array $queries = []): array
    {
        $requests = [];
        foreach ($paths as $key => $path) {
            $requests[$key] = new Request(Address::PILOT . $path, $queries[$key] ?? [], $this->token);
        }
        return $this->client->send($requests);
    }

    /** @return array<string, mixed> the "data" of one object */
    public static function object(Response $answer): array
    {
        $data = $answer->status === 200 ? ($answer->json()['data'] ?? null) : null;
        if (!is_array($data) || array_is_list($data)) {
            throw new Failure(self::reason($answer));
        }
        return $data;
    }

    /** @return array{list<array<string, mixed>>, ?string} the entries of one page, and the next cursor */
    public static function page(Response $answer): array
    {
        $json = $answer->status === 200 ? $answer->json() : null;
        if (!is_array($json['data'] ?? null)) {
            throw new Failure(self::reason($answer));
        }
        $next = $json['meta']['next_cursor'] ?? null;
        return [array_values(array_filter($json['data'], 'is_array')), is_string($next) && $next !== '' ? $next : null];
    }

    public static function reason(Response $answer): string
    {
        return match (true) {
            $answer->status === 429 => 'busy',
            $answer->names('account_banned') => 'banned',
            $answer->names('no_pilot') => 'no_pilot',
            default => 'error',
        };
    }
}
