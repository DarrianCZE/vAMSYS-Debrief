<?php

declare(strict_types=1);

namespace Debrief\Names;

use Debrief\Slides\Comparisons;
use Debrief\Stats\AirlineYear;
use Debrief\Store\Store;
use Debrief\Vamsys\{Address, Request, Response};

/**
 * The totals of the airline for one year, for the comparison with its average. vAMSYS calculates
 * them, so nothing about a single pilot ever gets here.
 */
final class FiguresFile
{
    private const FILE = 'airline';
    /** Where the answer has the totals for the lines with a comparison. */
    private const LINES = ['seconds' => ['flightTime', 'seconds'], 'distance' => ['transport', 'distanceFlown'], 'passengers' => ['transport', 'passengers'], 'cargo' => ['transport', 'cargo']];

    /** @return array{airline: Request, general: Request} */
    public static function requests(int $year, #[\SensitiveParameter] string $token): array
    {
        return [
            'airline' => new Request(Address::OPERATIONS . '/statistics/airline', ['from' => "$year-01-01", 'to' => "$year-12-31"], $token),
            'general' => new Request(Address::OPERATIONS . '/statistics/general', [], $token),
        ];
    }

    /**
     * Null unless both answers are complete and about exactly this year.
     *
     * @param array{airline: Response, general: Response} $answers
     * @param bool $lines whether also the totals for the lines with a comparison are needed. Nothing is kept that isn't
     */
    public static function fromAnswers(int $year, array $answers, bool $lines = Comparisons::LIVE): ?AirlineYear
    {
        $data = array_map(static fn (Response $answer): mixed => $answer->status === 200 ? ($answer->json()['data'] ?? null) : null, $answers);
        $accepted = $data['airline']['pireps']['accepted'] ?? null;
        $pilots = $data['general']['pilots']['current'] ?? null;
        if (!is_int($accepted) || $accepted < 0 || !is_int($pilots) || !self::isPeriod($data['airline']['period'] ?? null, $year)) {
            return null;
        }
        $rate = $data['airline']['pireps']['averageLandingRate'] ?? null;
        $more = $lines ? array_map(static fn (array $of): ?int => self::total($data['airline'][$of[0]][$of[1]] ?? null), self::LINES) : [];
        return new AirlineYear($year, $accepted, (is_int($rate) || is_float($rate)) && $rate < 0 ? (float) $rate : null, $pilots >= AirlineYear::PILOTS, ...$more);
    }

    /** With times, they must cover both days completely, in UTC. A last day that ends at 00:00 could be missing. */
    public static function isPeriod(mixed $period, int $year): bool
    {
        $from = $period['from'] ?? null;
        $to = $period['to'] ?? null;
        return is_string($from) && is_string($to)
            && preg_match("/^$year-01-01(T00:00:00(\\.0+)?(Z|\\+00:00))?\$/D", $from) === 1
            && preg_match("/^$year-12-31(T23:59:59(\\.\\d+)?(Z|\\+00:00))?\$/D", $to) === 1;
    }

    private static function total(mixed $value): ?int
    {
        return is_int($value) && $value > 0 ? $value : null;
    }

    public static function write(Store $store, AirlineYear $figures, string $time, bool $lines = Comparisons::LIVE): void
    {
        $more = $lines ? ['seconds' => $figures->seconds, 'distance' => $figures->distance, 'passengers' => $figures->passengers, 'cargo' => $figures->cargo] : [];
        $store->write(self::FILE, [
            'year' => $figures->year, 'accepted' => $figures->accepted, 'landing_rate' => $figures->landingRate, 'enough_pilots' => $figures->enoughPilots, ...$more, 'downloaded' => $time,
        ]);
    }

    /** Whether another download would help: there are no figures of this year, or they are from before the lines. */
    public static function isMissing(Store $store, int $year, bool $lines = Comparisons::LIVE): bool
    {
        return self::read($store, $year) === null || ($lines && array_diff_key(self::LINES, $store->read(self::FILE) ?? []) !== []);
    }

    /** Null without figures of this year, and if the file is damaged. */
    public static function read(Store $store, int $year): ?AirlineYear
    {
        $data = $store->read(self::FILE) ?? [];
        $rate = $data['landing_rate'] ?? null;
        $fine = ($data['year'] ?? null) === $year && is_int($data['accepted'] ?? null) && is_bool($data['enough_pilots'] ?? null)
            && ($rate === null || ((is_int($rate) || is_float($rate)) && $rate < 0));
        $more = array_map(self::total(...), array_intersect_key($data, self::LINES));
        return $fine ? new AirlineYear($year, $data['accepted'], $rate === null ? null : (float) $rate, $data['enough_pilots'], ...$more) : null;
    }
}
