<?php

declare(strict_types=1);

namespace Debrief\Tools;

use Debrief\Names\{Download, FiguresFile};
use Debrief\Stats\AirlineYear;
use Debrief\Vamsys\{Address, Client, Failure, Request, Response};

/**
 * Asks vAMSYS for the airline's totals in several ways, to answer question 16 in docs/VAMSYS-API.md.
 * Shows only numbers, times and its own sentences: never the secret, the token or a text from an answer.
 */
final class AirlineCheck
{
    /**
     * @param ?string $day such as 2026-03-14, on which the owner knows every flight
     * @return list<string> lines to show
     */
    public static function run(Client $client, int $id, #[\SensitiveParameter] string $secret, int $year, ?string $day): array
    {
        try {
            $token = Download::token($client, $id, $secret);
        } catch (Failure $failure) {
            return [$failure->reason === 'refused' ? 'vAMSYS refused the client ID, the secret or the scope ops:read.' : 'vAMSYS didn\'t answer.'];
        }
        $airline = static fn (string $from, string $to): Request => new Request(Address::OPERATIONS . '/statistics/airline', ['from' => $from, 'to' => $to], $token);
        $asked = FiguresFile::requests($year, $token) + ['first' => $airline("$year-01-01", "$year-06-30"), 'second' => $airline("$year-07-01", "$year-12-31")]
            + ($day === null ? [] : ['day' => $airline($day, $day), 'utc' => $airline("{$day}T00:00:00Z", "{$day}T23:59:59Z"), 'noon' => $airline("{$day}T12:00:00Z", "{$day}T23:59:59Z")]);
        try {
            $answers = $client->send($asked);
        } catch (Failure) {
            return ['vAMSYS didn\'t answer.'];
        }
        $works = static fn (string $key): string => $answers[$key]->status === 200 && is_array($answers[$key]->json()['data'] ?? null) ? 'works' : ($answers[$key]->status === 0 ? 'no answer' : 'HTTP ' . $answers[$key]->status);
        $all = $works('airline') === 'works' && $works('general') === 'works';
        $lines = [
            '1. Is ops:read enough?',
            '   GET /statistics/airline: ' . $works('airline'),
            '   GET /statistics/general: ' . $works('general'),
            '   ' . ($all ? 'Yes, ops:read is enough for both calls.' : 'ops:read is not enough, or something else went wrong. Look up the number of the error above.'),
        ];
        if ($works('airline') !== 'works') {
            return $lines;
        }
        $period = $answers['airline']->json()['data']['period'] ?? null;
        $pilots = self::number($answers['general'], 'pilots', 'current');
        $lines = [...$lines, '',
            "2. The year $year",
            "   Asked for \"$year-01-01\" to \"$year-12-31\". The answer says " . self::time($period['from'] ?? null) . ' to ' . self::time($period['to'] ?? null) . '.',
            '   Debrief accepts this period: ' . (FiguresFile::isPeriod($period, $year) ? 'yes' : 'no'),
            ...self::totals($answers['airline']),
            '   Current pilots: ' . self::show($pilots) . ' (at least ' . AirlineYear::PILOTS . ' are needed)', '',
            '3. Are both days included?',
        ];
        [$whole, $first, $second] = array_map(static fn (string $key): int|float|null => self::number($answers[$key], 'pireps', 'accepted'), ['airline', 'first', 'second']);
        $lines[] = '   January to June: ' . self::show($first) . ', July to December: ' . self::show($second) . ', the whole year: ' . self::show($whole);
        $lines[] = '   ' . match (true) {
            $whole === null || $first === null || $second === null => 'This can\'t be told, because a number is missing.',
            $first + $second < $whole => 'The halves are less than the whole. The last day is missing, at least of 30 June.',
            $first + $second > $whole => 'The halves are more than the whole. Some flights count twice.',
            default => 'The halves are exactly the whole. Both days are included, if somebody flew on 30 June.',
        };
        if ($day === null) {
            return [...$lines, '', "Run it again with a day on which you know every flight, for example: php tools/airline-check.php $year $year-03-14"];
        }
        [$plain, $utc, $noon] = array_map(static fn (string $key): int|float|null => self::number($answers[$key], 'pireps', 'accepted'), ['day', 'utc', 'noon']);
        // Two different days can have the same number of flights, but hardly the same flight time and averages, too.
        [$plainSet, $utcSet, $noonSet] = array_map(static fn (string $key): array => array_map(static fn (array $of): int|float|null => self::number($answers[$key], ...$of), [['pireps', 'accepted'], ['pireps', 'total'], ['pireps', 'averageLandingRate'], ['flightTime', 'seconds']]), ['day', 'utc', 'noon']);
        return [...$lines, '',
            "4. Is a day a day in UTC? ($day)",
            '   As a date: ' . self::show($plain) . ', from 00:00 to 23:59 UTC: ' . self::show($utc) . ', from 12:00 to 23:59 UTC: ' . self::show($noon),
            '   ' . match (true) {
                !$plain && !$utc => 'This can\'t be told. Choose a day with flights. If it has some, a single day is not included.',
                $plainSet !== $utcSet => 'The days are not in UTC, or the last one is not included: the numbers, flight times or averages are different.',
                $utcSet === $noonSet => 'This can\'t be told: vAMSYS may ignore the times, or nobody flew before 12:00. Try a day with flights in the morning.',
                default => 'The days are in UTC. To be sure, choose a day with flights shortly before or after midnight.',
            }, '',
            "5. Compare $day with the list of PIREPs in Orwell",
            ...self::totals($answers['day']),
            '   - Count the PIREPs of this day with the status "accepted" and those with "complete". Which of them make up the accepted ones above?',
            '   - Add up the column "Time" of the accepted PIREPs, which is the credited time. Is it the one above? The list has no seconds, so up to a minute for each flight is missing.',
            '   - Do the same with the distance. vAMSYS has a planned and a flown one, so note which of them fits.',
            '   - Do the same with passengers and cargo. The "Fleet Logbook" in the statistics shows them with the unit of the cargo, but only for at least two days, such as this one and the next. So run this for both days and add up the results.',
            '   - Work out the average landing rate from the list: with and without rates of 0, positive or missing ones, and with and without rejected PIREPs. Which one is the average above?',
        ];
    }

    /** @return list<string> */
    private static function totals(Response $answer): array
    {
        $of = static fn (string $key): string => self::show(self::number($answer, 'pireps', $key));
        return [
            '   Accepted: ' . $of('accepted') . ', rejected: ' . $of('rejected') . ', invalidated: ' . $of('invalidated') . ', manual: ' . $of('manual') . ', total: ' . $of('total'),
            '   Average landing rate: ' . $of('averageLandingRate') . ' feet per minute',
            '   Flight time: ' . self::hours(self::number($answer, 'flightTime', 'seconds')) . ', distance: ' . self::show(self::number($answer, 'transport', 'distanceFlown')) . ' NM',
            '   Passengers: ' . self::show(self::number($answer, 'transport', 'passengers')) . ', cargo: ' . self::show(self::number($answer, 'transport', 'cargo')) . ' (kg or lbs, depending on the airline)',
        ];
    }

    private static function number(Response $answer, string $group, string $key): int|float|null
    {
        $value = $answer->status === 200 ? ($answer->json()['data'][$group][$key] ?? null) : null;
        return is_int($value) || is_float($value) ? $value : null;
    }

    private static function hours(int|float|null $seconds): string
    {
        return $seconds === null ? 'no number' : sprintf('%d h %02d min', intdiv((int) $seconds, 3600), intdiv((int) $seconds % 3600, 60));
    }

    private static function show(int|float|null $value): string
    {
        return $value === null ? 'no number' : (string) $value;
    }

    /** As it was sent, but only if it is nothing else than a time. */
    private static function time(mixed $value): string
    {
        return is_string($value) && preg_match('/^[0-9T:.+\- Z]{1,40}$/D', $value) === 1 ? "\"$value\"" : 'something unexpected';
    }
}
