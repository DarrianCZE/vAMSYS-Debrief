<?php

declare(strict_types=1);

namespace Debrief\Check;

use Debrief\Names\{Download, FiguresFile};
use Debrief\Store\Store;
use Debrief\Vamsys\{Address, Client, Failure, PilotApi, Request, Response};

/**
 * Notices when vAMSYS changes its API. Compares real answers with what Debrief needs and with the
 * last check, and writes a report that can be given to others: it has names and types of fields,
 * numbers of entries and a few fixed words, but never a value, an ID or a name of somebody.
 */
final class ApiCheck
{
    private const FILE = 'api-shape';
    /** So many activities are tried to see whether their progress is still there. */
    private const SAMPLE = 12;
    /** Servers of pictures that have nothing to do with one airline: the one of vAMSYS, and the one of its placeholders. */
    private const PICTURES = [Address::PICTURES, 'https://placehold.co/'];

    /** @var list<array{string, string}> the call, and what is wrong */
    private array $problems = [];
    /** @var list<array{string, string}> */
    private array $changes = [];
    /** @var list<string> */
    private array $calls = [];
    /** @var array<string, array<string, array<string, int>>> */
    private array $shapes = [];

    /** @param int $year the one Debrief shows */
    public function __construct(private readonly Store $store, private readonly string $today, private readonly int $year)
    {
    }

    /** @return array<string, mixed> state: fine, changed, problem, refused or silent. See finish() and stopped() */
    public function operations(Client $client, int $id, #[\SensitiveParameter] string $secret): array
    {
        try {
            $token = Download::token($client, $id, $secret);
            $ask = static fn (string $path, array $query = ['page[size]' => 100]): Request => new Request(Address::OPERATIONS . $path, $query, $token);
            // The newest ones first. Never the general list, GET /activities: it also has the personal rosters of pilots.
            $past = ['page[size]' => 100, 'filter[include_past]' => 'true', 'sort' => '-end'];
            $lists = array_filter(array_keys(Expected::NEEDS['operations']), static fn (string $call): bool => str_starts_with($call, '/activities/'));
            $answers = $client->send(['/airports' => $ask('/airports'), '/fleet' => $ask('/fleet')])
                + array_combine(['/statistics/airline', '/statistics/general'], $client->send(array_values(FiguresFile::requests($this->year, $token))))
                + $client->send(array_combine($lists, array_map(static fn (string $call): Request => $ask($call, $past), $lists)));
            // Some fleets have no aircraft, so look into a few.
            $fleets = array_slice(array_filter(array_column(self::entries($answers['/fleet']) ?? [], 'id'), 'is_int'), 0, 3);
            $aircraft = $fleets === [] ? [] : $client->send(array_map(static fn (int $id): Request => $ask("/fleet/$id/aircraft"), $fleets));
            self::notBusy([...array_values($answers), ...$aircraft]);
            foreach ($aircraft as $answer) {
                if (!isset($answers['/fleet/{fleet_id}/aircraft']) || (self::entries($answer) ?? []) !== []) {
                    $answers['/fleet/{fleet_id}/aircraft'] = $answer;
                }
            }
        } catch (Failure $failure) {
            return $this->stopped('operations', $failure);
        }
        $activities = array_merge(...array_map(static fn (string $list): array => self::entries($answers[$list]) ?? [], array_values($lists)));
        $more = array_filter($lists, static fn (string $list): bool => ($answers[$list]->json()['meta']['next_cursor'] ?? '') !== '') !== [];
        $facts = $this->activityFacts($activities, $more);
        foreach ($answers as $call => $answer) {
            $this->look('operations', $call, $answer);
        }
        $sample = [];
        foreach ($activities as $activity) {
            $ended = is_string($activity['end'] ?? null) && str_starts_with($activity['end'], (string) $this->year);
            $type = self::word($activity['type'] ?? null);
            // A few of each kind, so that the other check sees all of them.
            if ($ended && is_int($activity['id'] ?? null) && $type !== null && count(array_keys($sample, $type, true)) < 2 && count($sample) < self::SAMPLE) {
                $sample[$activity['id']] = $type;
            }
        }
        return $this->finish('operations', $facts, ['activities' => $sample]);
    }

    /**
     * With the login of a staff member. What is loaded is theirs, and only its shape leaves this class.
     *
     * @param list<int> $staff nothing else is loaded for anybody who isn't on this list
     * @return array<string, mixed> like operations()
     */
    public function pilot(Client $client, PilotApi $api, array $staff): array
    {
        $calls = ['/user', '/pireps', '/bookings', '/badges', '/activities/registrations', '/rosters/personal'];
        $page = ['page[size]' => 100];
        try {
            $profile = $api->get(['/profile' => '/profile']);
            self::notBusy($profile);
            if (!in_array(self::entries($profile['/profile'])[0]['id'] ?? null, $staff, true)) {
                throw new Failure('no_pilot');
            }
            $answers = $profile + $api->get(array_combine($calls, $calls), ['/pireps' => $page, '/bookings' => $page + ['filter[status]' => 'completed'], '/badges' => $page, '/activities/registrations' => $page, '/rosters/personal' => $page]);
            $types = array_filter((array) ($this->store->read(self::FILE)['activities'] ?? []), 'is_string');
            $own = array_filter(array_column(self::entries($answers['/activities/registrations']) ?? [], 'activity_id'), 'is_int');
            $ids = array_slice(array_values(array_unique([...array_slice($own, 0, intdiv(self::SAMPLE, 2)), ...array_keys($types)])), 0, self::SAMPLE);
            $progress = $ids === [] ? [] : $api->get(array_combine($ids, array_map(static fn (int $id): string => "/activities/$id/progress", $ids)));
            self::notBusy($answers + $progress);
        } catch (Failure $failure) {
            return $this->stopped('pilot', $failure);
        }
        foreach ($answers as $call => $answer) {
            $this->look('pilot', $call, $answer);
        }
        $entries = $found = [];
        foreach ($progress as $id => $answer) {
            $entry = self::entries($answer)[0] ?? null;
            // 404 is normal and means: nothing flown. Anything else that isn't an entry is a problem.
            if ($entry === null && $answer->status !== 404) {
                $this->look('pilot', '/activities/{id}/progress', $answer);
            } else {
                $entries = $entry === null ? $entries : [...$entries, $entry];
                $found[$types[$id] ?? 'Unknown type'][] = $entry === null ? 'without' : 'with progress';
            }
        }
        if ($entries !== []) {
            $this->look('pilot', '/activities/{id}/progress', null, $entries);
        }
        $facts = ['Progress of ' . count($ids) . ' activities that were tried:'];
        foreach ($found as $type => $results) {
            $counts = array_count_values($results);
            $facts[] = "   $type: " . implode(', ', array_map(static fn (string $what, int $n): string => "$n $what", array_keys($counts), $counts));
        }
        return $this->finish('pilot', $facts);
    }

    /** If other tools have used up the requests, that says nothing about the API. @param array<array-key, Response> $answers */
    private static function notBusy(array $answers): void
    {
        foreach ($answers as $answer) {
            if ($answer->status === 429) {
                throw new Failure('busy');
            }
        }
    }

    /** @return list<array<string, mixed>>|null null if this is no usable answer. One object counts as a list of one */
    private static function entries(Response $answer): ?array
    {
        $data = $answer->status === 200 ? ($answer->json()['data'] ?? null) : null;
        return !is_array($data) ? null : ($data === [] || array_is_list($data) ? array_values(array_filter($data, 'is_array')) : [$data]);
    }

    /** @param list<array<string, mixed>>|null $entries if they are known already */
    private function look(string $api, string $call, ?Response $answer, ?array $entries = null): void
    {
        $entries ??= $answer === null ? null : self::entries($answer);
        if ($entries === null) {
            $why = $answer->status === 0 ? 'no answer' : ($answer->status !== 200 ? "HTTP $answer->status" : 'no JSON, or without "data"');
            $this->problems[] = [$call, $why];
            $this->shapes[$call] ??= $this->saved()[$api][$call] ?? [];
            return;
        }
        $shape = Shape::of($entries);
        $old = $this->saved()[$api][$call] ?? [];
        $name = static fn (string $line): array => [$call, $line];
        $this->problems = [...$this->problems, ...array_map($name, Shape::problems($shape, Expected::NEEDS[$api][$call] ?? []))];
        $this->changes = [...$this->changes, ...array_map($name, Shape::changes($old, $shape))];
        $this->shapes[$call] = Shape::remember($old, $shape);
        $lines = array_map(static fn (string $line): string => "   $line", Shape::describe($shape));
        foreach (Expected::WORDS[$call] ?? [] as $field => $known) {
            $words = self::words($entries, $field);
            foreach (array_diff($words, $known) as $new) {
                $this->changes[] = $name("\"$field\" has a new value: $new");
            }
            $lines[] = "   Values of $field: " . implode(', ', $words);
        }
        if ($call === '/pireps') {
            $rates = array_map(static fn (array $pirep): string => match (true) {
                !is_int($pirep['landing_rate'] ?? null) => 'empty', $pirep['landing_rate'] < 0 => 'negative', $pirep['landing_rate'] === 0 => 'zero', default => 'positive',
            }, $entries);
            $counts = array_count_values($rates) + ['negative' => 0, 'zero' => 0, 'positive' => 0, 'empty' => 0];
            $lines[] = "   landing_rate: $counts[negative] negative, $counts[zero] zero, $counts[positive] positive, $counts[empty] empty";
        }
        $this->calls = [...$this->calls, '', "GET $call: " . count($entries) . (count($entries) === 1 ? ' entry' : ' entries'), ...$lines];
    }

    /** @param list<array<string, mixed>> $entries @return list<string> each word once */
    private static function words(array $entries, string $field): array
    {
        [$list, $inside] = [...explode('[].', $field, 2), null];
        $values = $inside === null ? array_column($entries, $field) : array_merge([], ...array_map(static fn (array $entry): array => is_array($entry[$list] ?? null) ? array_column($entry[$list], $inside) : [], $entries));
        $words = array_values(array_unique(array_map(static fn (mixed $value): string => self::word($value) ?? 'something else', array_filter($values, static fn (mixed $value): bool => $value !== null))));
        sort($words);
        return array_slice($words, 0, 20);
    }

    private static function word(mixed $value): ?string
    {
        return is_string($value) && preg_match('/^[A-Za-z][A-Za-z0-9 _\-]{0,30}$/D', $value) === 1 ? $value : null;
    }

    /** @param list<array<string, mixed>> $activities @return list<string> */
    private function activityFacts(array $activities, bool $more): array
    {
        $year = (string) $this->year;
        $in = static fn (array $activity): bool => str_starts_with((string) self::text($activity, 'start'), $year) || str_starts_with((string) self::text($activity, 'end'), $year);
        $lines = ['Activities: ' . count($activities) . ($more ? ' and more' : '') . ', of these in ' . $year . ': ' . count(array_filter($activities, $in))];
        $kinds = [];
        foreach ($activities as $activity) {
            $kinds[self::word($activity['type'] ?? null) ?? 'something else'][] = $activity;
        }
        ksort($kinds);
        foreach ($kinds as $type => $all) {
            $without = static fn (string $field): int => count(array_filter($all, static fn (array $a): bool => self::text($a, $field) === null));
            $lines[] = "   $type: " . count($all) . ", in $year: " . count(array_filter($all, $in)) . ', without a picture: ' . $without('image') . ', without a start: ' . $without('start') . ', without an end: ' . $without('end');
        }
        $hosts = [];
        foreach ($activities as $activity) {
            foreach (['image', 'image_dark'] as $field) {
                $host = parse_url((string) self::text($activity, $field), PHP_URL_HOST);
                if (is_string($host)) {
                    $hosts[strtolower($host)] = true;
                }
            }
        }
        // The name of any other server could say which airline this is, or even belong to a person.
        $known = array_intersect(array_map(static fn (string $address): string => (string) parse_url($address, PHP_URL_HOST), self::PICTURES), array_map(strval(...), array_keys($hosts)));
        $others = count($hosts) - count($known);
        $names = [...$known, ...($others === 0 ? [] : [$others === 1 ? '1 other server' : "$others other servers"])];
        return [...$lines, '   Pictures come from: ' . (implode(', ', $names) ?: 'nowhere')];
    }

    private static function text(array $entry, string $field): ?string
    {
        return is_string($entry[$field] ?? null) && $entry[$field] !== '' ? $entry[$field] : null;
    }

    /** @return array<string, mixed> refused or silent, and a report that says so */
    private function stopped(string $api, Failure $failure): array
    {
        $refused = in_array($failure->reason, ['refused', 'expired', 'client', 'banned', 'no_pilot'], true);
        return ['state' => $refused ? 'refused' : 'silent', 'report' => implode("\n", [...$this->head($api), $refused ? 'vAMSYS refused the login, so nothing could be checked.' : 'vAMSYS didn\'t answer, so nothing could be checked.', ''])];
    }

    /**
     * @param list<string> $facts
     * @param array<string, mixed> $keep also saved for the next check
     * @return array<string, mixed> state, report, and for the console: problems and changes as [call, text], lists: how many calls were looked at, and since: the day of the last check or null
     */
    private function finish(string $api, array $facts, array $keep = []): array
    {
        $saved = $this->saved();
        $last = is_string($saved['checked'][$api] ?? null) ? $saved['checked'][$api] : null;
        $list = static fn (array $lines): array => array_map(static fn (array $line): string => "- GET $line[0]: $line[1]", $lines);
        $report = [
            ...$this->head($api),
            'PROBLEMS', ...($this->problems === [] ? ['Everything Debrief needs is there.'] : $list($this->problems)), '',
            'CHANGES', ...($this->changes !== [] ? $list($this->changes) : [$last === null ? 'First check, so there is nothing to compare yet.' : "Nothing has changed since $last."]), '',
            'FACTS', ...$facts, '',
            'FIELDS: how many entries have which type', ...array_slice($this->calls, 1), '',
        ];
        $this->store->write(self::FILE, $keep + ['checked' => [$api => $this->today] + ($saved['checked'] ?? []), $api => $this->shapes + ($saved[$api] ?? [])] + $saved);
        return [
            'state' => $this->problems !== [] ? 'problem' : ($this->changes !== [] ? 'changed' : 'fine'), 'report' => implode("\n", $report),
            'problems' => $this->problems, 'changes' => $this->changes, 'lists' => count($this->shapes), 'since' => $last,
        ];
    }

    /**
     * What earlier checks have saved. Versions before 0.13.2 also saved names that we don't know, and
     * a list that is no longer checked. Neither is used or saved again.
     *
     * @return array<string, mixed>
     */
    private function saved(): array
    {
        $saved = $this->store->read(self::FILE) ?? [];
        unset($saved['format']);
        foreach (Expected::NEEDS as $api => $calls) {
            if (isset($saved[$api])) {
                $saved[$api] = array_map(Shape::clean(...), array_filter(array_intersect_key((array) $saved[$api], $calls), 'is_array'));
            }
        }
        return $saved;
    }

    /** The day of the last check, or null */
    public static function last(Store $store): ?string
    {
        $days = array_filter((array) ($store->read(self::FILE)['checked'] ?? []), 'is_string');
        return $days === [] ? null : max($days);
    }

    /** @return list<string> */
    private function head(string $api): array
    {
        return [
            'DEBRIEF: CHECK OF THE VAMSYS API', 'Debrief ' . DEBRIEF_VERSION . ', PHP ' . PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION . ", $this->today", $api === 'pilot' ? 'Pilot API, with the login of a staff member' : 'Operations API',
            'This report has names and types of fields, numbers of entries and a few fixed words. It has no names, IDs, flights or secrets.', '',
        ];
    }
}
