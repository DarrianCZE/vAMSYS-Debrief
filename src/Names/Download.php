<?php

declare(strict_types=1);

namespace Debrief\Names;

use Debrief\Store\Store;
use Debrief\Vamsys\{Address, Client, Failure, PilotApi, Pictures, Request, Response};

/**
 * Downloads the complete lists of airports, fleets and aircraft, and then the airline's totals and
 * activities of the year with their pictures, in short steps, so that shared hosts don't stop it. Every step gets its own token,
 * because tokens are never saved.
 */
final readonly class Download
{
    private const SECONDS = 12;
    private const PAGES = 12;
    private const WAIT = 20;
    /** So often the lists of activities are started again when other tools need the requests. */
    private const TRIES = 5;
    /** After an interruption of so many seconds, everything is loaded again. */
    private const FRESH = 3600;

    public function __construct(private Store $store, private int $reserve, private Pictures $pictures)
    {
    }

    /** A token that can only read. If that isn't possible, it stops: never ask for more. */
    public static function token(Client $client, int $id, #[\SensitiveParameter] string $secret): string
    {
        [$answer] = $client->send([new Request('/oauth/token', form: ['grant_type' => 'client_credentials', 'client_id' => (string) $id, 'client_secret' => $secret, 'scope' => 'ops:read'])]);
        $token = $answer->status === 200 ? ($answer->json()['access_token'] ?? null) : null;
        if (is_string($token) && preg_match('/^[\x21-\x7e]+$/', $token)) {
            return $token;
        }
        throw new Failure(self::reason($answer));
    }

    /** One token and one harmless call. @return string fine, refused or silent */
    public static function test(Client $client, int $id, #[\SensitiveParameter] string $secret): string
    {
        try {
            $token = self::token($client, $id, $secret);
            [$answer] = $client->send([new Request(Address::OPERATIONS . '/airports', ['page[size]' => 1], $token)]);
            return is_array($answer->json()['data'] ?? null) && $answer->status === 200 ? 'fine' : self::reason($answer);
        } catch (Failure $failure) {
            return $failure->reason === 'refused' ? 'refused' : 'silent';
        }
    }

    private static function reason(Response $answer): string
    {
        return in_array($answer->status, [400, 401, 403], true) ? 'refused' : 'silent';
    }

    public static function client(\Debrief\Vamsys\Http $http, \Closure $report): Client
    {
        return new Client($http, 100, microtime(true) + 60, static fn (): ?string => null, $report);
    }

    /**
     * @param int $year the one Debrief shows
     * @return array<string, mixed> done: whether it is finished. label and progress for the bar. wait: seconds, if too few requests are left
     */
    public function step(Client $client, int $id, #[\SensitiveParameter] string $secret, string $today, int $year): array
    {
        return $this->store->alone('names-run', function () use ($client, $id, $secret, $today, $year): array {
            $work = $this->store->read('names-download');
            if (is_int($work['extras'] ?? null) && abs(time() - $work['extras']) < self::FRESH) {
                return $this->banners($work, $year, microtime(true) + self::SECONDS);
            }
            $work = isset($work['extras']) ? null : $work;
            $token = self::token($client, $id, $secret);
            if (!is_array($work['airports'] ?? null) || !is_array($work['fleets'] ?? null) || !is_array($work['aircraft'] ?? null) || !is_int($work['fleet'] ?? null)) {
                $work = ['stage' => 'airports', 'cursor' => null, 'fleet' => 0, 'airports' => [], 'fleets' => [], 'aircraft' => []];
            }
            $end = microtime(true) + self::SECONDS;
            $wait = 0;
            for ($page = 0; $page < self::PAGES && microtime(true) < $end && $work['stage'] !== 'done'; $page++) {
                if ($client->remaining() !== null && $client->remaining() <= $this->reserve) {
                    $wait = self::WAIT;
                    break;
                }
                $this->page($client, $token, $work);
            }
            if ($work['stage'] === 'done') {
                // First the names: whatever happens to the totals, these are safe.
                $this->finish($work, $today);
                if (($client->remaining() === null || $client->remaining() >= $this->reserve + 2 + ActivitiesFile::LEAST)
                    && ($this->extras($client, $token, $year, $work) || $work['tries'] >= self::TRIES)
                ) {
                    return $this->banners(['extras' => time()], $year, $end);
                }
                $wait = self::WAIT;
            }
            $this->store->write('names-download', $work);
            return ['done' => false, 'wait' => $wait] + self::progress($work);
        }) ?? ['done' => false, 'wait' => self::WAIT];
    }

    /** The pictures come last, in steps of their own. They need neither a token nor requests to vAMSYS. @param array<string, mixed> $work @return array<string, mixed> */
    private function banners(array $work, int $year, float $end): array
    {
        $work['failed'] = is_array($work['failed'] ?? null) ? $work['failed'] : [];
        $activities = ActivitiesFile::read($this->store, $year);
        // Without the activities, the old pictures stay, too.
        $progress = $activities === null ? null : Banners::load($this->store, $this->pictures, $activities, $work['failed'], $end);
        if ($progress === null) {
            $this->store->delete('names-download');
            return ['done' => true];
        }
        $this->store->write('names-download', $work);
        return ['done' => false, 'wait' => 0, 'label' => "Banners: $progress[0] of $progress[1]", 'progress' => $progress];
    }

    /** The totals and the activities are extras. If they can't be loaded, the download is still complete, and older ones stay. @return bool false if it has to wait for free requests */
    private function extras(Client $client, #[\SensitiveParameter] string $token, int $year, array &$work): bool
    {
        $time = gmdate('Y-m-d\TH:i:s\Z');
        try {
            $work['tries'] = ($work['tries'] ?? 0) + 1;
            if (!isset($work['figures'])) {
                $figures = FiguresFile::fromAnswers($year, $client->send(FiguresFile::requests($year, $token)));
                $figures === null || FiguresFile::write($this->store, $figures, $time);
                $work += $figures === null ? [] : ['figures' => true];
            }
            $activities = ActivitiesFile::load($client, $token, $year, $this->reserve);
            is_array($activities) && ActivitiesFile::write($this->store, $year, $activities, $time);
            return $activities !== false;
        } catch (Failure) {
            return true;
        }
    }

    /** @param array<string, mixed> $work */
    private function page(Client $client, #[\SensitiveParameter] string $token, array &$work): void
    {
        $fleets = array_keys($work['fleets']);
        $path = ['airports' => '/airports', 'fleets' => '/fleet', 'aircraft' => '/fleet/' . ($fleets[$work['fleet']] ?? 0) . '/aircraft'][$work['stage']];
        [$answer] = $client->send([new Request(Address::OPERATIONS . $path, ['page[size]' => 100] + ($work['cursor'] === null ? [] : ['page[cursor]' => $work['cursor']]), $token)]);
        // A fleet that was removed in the meantime is no reason to stop.
        if ($answer->status === 404 && $work['stage'] === 'aircraft') {
            [$entries, $next] = [[], null];
        } elseif ($answer->status === 200) {
            [$entries, $next] = PilotApi::page($answer);
        } else {
            throw new Failure(self::reason($answer));
        }
        $before = count($work['airports']) + count($work['fleets']) + count($work['aircraft']);
        foreach ($entries as $entry) {
            if (is_int($entry['id'] ?? null)) {
                $this->keep($work, $entry['id'], $entry, $fleets);
            }
        }
        $after = count($work['airports']) + count($work['fleets']) + count($work['aircraft']);
        // The same page again and again would never end.
        $work['cursor'] = $next !== null && $next !== $work['cursor'] && $after > $before ? $next : null;
        if ($work['cursor'] !== null) {
            return;
        }
        if ($work['stage'] === 'airports') {
            $work['stage'] = 'fleets';
        } elseif ($work['stage'] === 'fleets') {
            $work['stage'] = $work['fleets'] === [] ? 'done' : 'aircraft';
        } elseif (++$work['fleet'] >= count($work['fleets'])) {
            $work['stage'] = 'done';
        }
    }

    /**
     * Only the fields we need. Everything else is dropped.
     *
     * @param array<string, mixed> $work
     * @param array<string, mixed> $entry
     * @param list<int> $fleets
     */
    private function keep(array &$work, int $id, array $entry, array $fleets): void
    {
        $text = static fn (string $key): ?string => is_string($entry[$key] ?? null) && trim($entry[$key]) !== '' ? trim($entry[$key]) : null;
        $number = static fn (string $key): ?float => is_numeric($entry[$key] ?? null) ? round((float) $entry[$key], 4) : null;
        if ($work['stage'] === 'airports' && ($text('icao') ?? $text('iata')) !== null) {
            $work['airports'][$id] = ['icao' => $text('icao'), 'iata' => $text('iata'), 'name' => $text('name') ?? $text('iata') ?? $text('icao'), 'lat' => $number('latitude'), 'lon' => $number('longitude')];
        } elseif ($work['stage'] === 'fleets' && $text('name') !== null) {
            $work['fleets'][$id] = ['name' => $text('name'), 'code' => $text('code') ?? ''];
        } elseif ($work['stage'] === 'aircraft' && $text('registration') !== null) {
            $work['aircraft'][$id] = ['fleet_id' => $fleets[$work['fleet']], 'registration' => $text('registration')];
        }
    }

    /**
     * Entries that vAMSYS no longer returns stay, so that flights from earlier in the year keep their names.
     *
     * @param array<string, mixed> $work
     */
    private function finish(array $work, string $today): void
    {
        $old = $this->store->read('names') ?? [];
        $merged = ['downloaded' => $today];
        foreach (['airports', 'fleets', 'aircraft'] as $key) {
            $merged[$key] = $work[$key] + (is_array($old[$key] ?? null) ? $old[$key] : []);
        }
        $this->store->write('names', $merged);
        $this->store->delete('names-download');
    }

    /**
     * @param array<string, mixed> $work
     * @return array{label: string, progress: array{int, int}}
     */
    private static function progress(array $work): array
    {
        $fleets = count($work['fleets']);
        return in_array($work['stage'], ['aircraft', 'done'], true)
            ? ['label' => "Aircraft: $work[fleet] of $fleets fleets", 'progress' => [$work['fleet'], $fleets]]
            : ['label' => 'Airports: ' . count($work['airports']), 'progress' => [0, 1]];
    }
}
