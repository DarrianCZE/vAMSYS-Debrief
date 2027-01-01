<?php

declare(strict_types=1);

namespace Debrief\Visit;

use Closure;
use DateTimeImmutable;
use DateTimeZone;
use Debrief\Slides\Need;
use Debrief\Vamsys\{Client, Failure, PilotApi};

/** Loads one pilot's year. Only what the slides in use need, and never a part as the whole. */
final readonly class Loader
{
    public const REQUESTS = 60;
    public const SECONDS = 90;
    private const PAGE = ['page[size]' => 100, 'sort' => '-id'];

    /**
     * @param list<Need> $needs
     * @param list<int> $activities their IDs
     * @param int $reserve requests the VA keeps for its other tools
     */
    public function __construct(
        private Client $client,
        private PilotApi $api,
        private array $needs,
        private array $activities,
        private int $year,
        private int $reserve,
    ) {
    }

    /**
     * @param list<int>|null $staff for a staff test: only these people, checked before any flight is loaded
     * @param Closure(): void $signedIn called when the name is known
     * @return array{first_name: string, pireps: list<array<string, mixed>>, bookings: list<array<string, mixed>>, progress: array<int, array<string, mixed>>, badges: list<array<string, mixed>>}
     */
    public function load(?array $staff, Closure $signedIn): array
    {
        $paths = ['user' => '/user', 'pireps' => '/pireps'];
        $name = null;
        if ($staff !== null) {
            [$name, $pilot] = $this->user($this->api->get(['user' => '/user'])['user']);
            if (!in_array($pilot, $staff, true)) {
                throw new Failure('not_staff');
            }
            unset($paths['user']);
        }
        $optional = $this->optional();
        $answers = $this->api->get($paths + $optional, ['pireps' => self::PAGE]);
        $name ??= $this->user($answers['user'])[0];
        $signedIn();
        $pireps = $this->pireps($answers['pireps']);
        return [
            'first_name' => $name,
            'pireps' => $pireps,
            'bookings' => $this->bookings($pireps),
            'progress' => $this->progress($answers),
            'badges' => isset($optional['badges']) ? $this->badges($answers['badges']) : [],
        ];
    }

    /** @return array{string, ?int} the first name and the pilot ID. Everything else, such as the email address, is dropped here */
    private function user(\Debrief\Vamsys\Response $answer): array
    {
        $user = PilotApi::object($answer);
        $name = is_string($user['first_name'] ?? null) ? trim($user['first_name']) : '';
        $pilot = $user['pilot']['id'] ?? null;
        // A very long name would fill the screen. No extra PHP extension is needed this way.
        return [preg_match('/^.{1,60}/us', $name, $match) ? $match[0] : '', is_int($pilot) ? $pilot : null];
    }

    /** @return array<string, string> calls that are left out first when few requests are left */
    private function optional(): array
    {
        $paths = [];
        if (in_array(Need::Activities, $this->needs, true)) {
            foreach ($this->activities as $id) {
                $paths["activity $id"] = "/activities/$id/progress";
            }
        }
        if (in_array(Need::Badges, $this->needs, true)) {
            $paths['badges'] = '/badges';
        }
        $left = $this->client->remaining();
        return $left !== null && $left - $this->reserve < count($paths) + 2 ? [] : $paths;
    }

    /** @return list<array<string, mixed>> */
    private function pireps(\Debrief\Vamsys\Response $answer): array
    {
        // A flight can't be reported before it happens. Two days are enough for wrong clocks.
        $first = (new DateTimeImmutable("$this->year-01-01", new DateTimeZone('UTC')))->modify('-2 days');
        $all = [];
        $seen = [];
        for (;;) {
            [$entries, $next] = PilotApi::page($answer);
            foreach ($entries as $pirep) {
                $created = is_string($pirep['created_at'] ?? null) ? date_create_immutable($pirep['created_at']) : null;
                if ($created && $created < $first) {
                    return $all;
                }
                $all[] = $pirep;
            }
            if ($next === null) {
                return $all;
            }
            if (isset($seen[$next])) {
                throw new Failure('error'); // the same page again and again
            }
            $seen[$next] = true;
            [$answer] = $this->api->get(['/pireps'], [self::PAGE + ['page[cursor]' => $next]]);
        }
    }

    /**
     * @param list<array<string, mixed>> $pireps
     * @return list<array<string, mixed>> empty if they aren't needed or can't be loaded: the slides are then left out
     */
    private function bookings(array $pireps): array
    {
        $needed = [];
        foreach ($pireps as $pirep) {
            if (is_int($pirep['booking_id'] ?? null)) {
                $needed[$pirep['booking_id']] = true;
            }
        }
        if ($needed === [] || !in_array(Need::Bookings, $this->needs, true)) {
            return [];
        }
        $lowest = min(array_keys($needed));
        $found = $seen = [];
        $cursor = null;
        try {
            for (;;) {
                $left = $this->client->remaining();
                if ($this->client->free() < 1 || ($left !== null && $left <= $this->reserve)) {
                    return array_values($found);
                }
                [$answer] = $this->api->get(['/bookings'], [self::PAGE + ['filter[status]' => 'completed'] + ($cursor === null ? [] : ['page[cursor]' => $cursor])]);
                [$entries, $next] = PilotApi::page($answer);
                foreach ($entries as $booking) {
                    $id = $booking['id'] ?? null;
                    if (is_int($id) && $id < $lowest) {
                        return array_values($found);
                    }
                    if (is_int($id) && isset($needed[$id])) {
                        $found[$id] = $booking;
                    }
                }
                if ($next === null || isset($seen[$next]) || count($found) === count($needed)) {
                    return array_values($found);
                }
                $seen[$cursor = $next] = true;
            }
        } catch (Failure $failure) {
            return self::orStop($failure, array_values($found));
        }
    }

    /**
     * @param array<string, \Debrief\Vamsys\Response> $answers
     * @return array<int, array<string, mixed>>
     */
    private function progress(array $answers): array
    {
        $progress = [];
        foreach ($this->activities as $id) {
            $answer = $answers["activity $id"] ?? null;
            // 404 is normal: the pilot took no part.
            if ($answer === null || $answer->status === 404) {
                continue;
            }
            try {
                $progress[$id] = PilotApi::object($answer);
            } catch (Failure) {
                return []; // one missing activity would make the number on the slide wrong
            }
        }
        return $progress;
    }

    /** @return list<array<string, mixed>> */
    private function badges(\Debrief\Vamsys\Response $answer): array
    {
        try {
            $all = [];
            $seen = [];
            for (;;) {
                [$entries, $next] = PilotApi::page($answer);
                $all = [...$all, ...$entries];
                $last = end($entries);
                // Newest first, so older years don't matter.
                if ($next === null || isset($seen[$next]) || $this->client->free() < 1 || (is_string($last['earned_at'] ?? null) && $last['earned_at'] < (string) $this->year)) {
                    return $all;
                }
                $seen[$next] = true;
                [$answer] = $this->api->get(['/badges'], [['page[size]' => 100, 'page[cursor]' => $next]]);
            }
        } catch (Failure $failure) {
            return self::orStop($failure, []);
        }
    }

    /**
     * Extras may fail, but a visit that was stopped must not go on.
     *
     * @template T
     * @param T $otherwise
     * @return T
     */
    private static function orStop(Failure $failure, mixed $otherwise): mixed
    {
        return in_array($failure->reason, ['stopped', 'left'], true) ? throw $failure : $otherwise;
    }
}
