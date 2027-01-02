<?php

declare(strict_types=1);

namespace Debrief\Names;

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
     */
    public static function fromAnswers(int $year, array $answers): ?AirlineYear
    {
        $data = array_map(static fn (Response $answer): mixed => $answer->status === 200 ? ($answer->json()['data'] ?? null) : null, $answers);
        $accepted = $data['airline']['pireps']['accepted'] ?? null;
        $pilots = $data['general']['pilots']['current'] ?? null;
        if (!is_int($accepted) || $accepted < 0 || !is_int($pilots) || !self::isPeriod($data['airline']['period'] ?? null, $year)) {
            return null;
        }
        $rate = $data['airline']['pireps']['averageLandingRate'] ?? null;
        return new AirlineYear($year, $accepted, (is_int($rate) || is_float($rate)) && $rate < 0 ? (float) $rate : null, $pilots >= AirlineYear::PILOTS);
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

    public static function write(Store $store, AirlineYear $figures, string $time): void
    {
        $store->write(self::FILE, [
            'year' => $figures->year, 'accepted' => $figures->accepted, 'landing_rate' => $figures->landingRate, 'enough_pilots' => $figures->enoughPilots, 'downloaded' => $time,
        ]);
    }

    /** Null without figures of this year, and if the file is damaged. */
    public static function read(Store $store, int $year): ?AirlineYear
    {
        $data = $store->read(self::FILE) ?? [];
        $rate = $data['landing_rate'] ?? null;
        $fine = ($data['year'] ?? null) === $year && is_int($data['accepted'] ?? null) && is_bool($data['enough_pilots'] ?? null)
            && ($rate === null || ((is_int($rate) || is_float($rate)) && $rate < 0));
        return $fine ? new AirlineYear($year, $data['accepted'], $rate === null ? null : (float) $rate, $data['enough_pilots']) : null;
    }
}
