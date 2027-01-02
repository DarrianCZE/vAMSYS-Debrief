<?php

declare(strict_types=1);

namespace Debrief\Consent;

use Debrief\Slides\Need;
use Debrief\Text\Texts;

/** The consent text, put together from the data the active slides really use. See docs/GDPR.md. */
final readonly class ConsentText
{
    /** @param list<string> $paragraphs */
    private function __construct(
        public string $heading,
        public array $paragraphs,
        public string $privacyUrl,
        public string $version,
    ) {
    }

    /** @param list<Need> $needs */
    public static function build(Texts $texts, array $needs, string $vaName, int $year, string $privacyUrl, bool $staff = false): self
    {
        // The name and the flights are always loaded.
        $data = [$texts->get('consent.data.name'), $texts->get('consent.data.flights')];
        $has = static fn (Need ...$any): bool => array_filter($any, static fn (Need $need): bool => in_array($need, $needs, true)) !== [];
        foreach ([
            'bookings' => $has(Need::Bookings), 'activities' => $has(Need::Activities, Need::Participation), 'registrations' => $has(Need::Participation), 'rosters' => $has(Need::Participation), 'badges' => $has(Need::Badges),
        ] as $key => $used) {
            if ($used) {
                $data[] = $texts->get("consent.data.$key");
            }
        }
        if ($staff) {
            $data[] = $texts->get('consent.data.staff');
        }
        $join = static function (array $words) use ($texts): string {
            $last = array_pop($words);
            return $words === [] ? $last : $texts->get('list.and', ['first' => implode(', ', $words), 'last' => $last]);
        };
        $list = $join($data);
        // What of the pilot is compared with the totals of the airline.
        $compared = array_filter([
            'flights' => $has(Need::AirlineTotals), 'time' => $has(Need::AirlineTime), 'distance' => $has(Need::AirlineDistance),
            'passengers' => $has(Need::AirlinePassengers), 'cargo' => $has(Need::AirlineCargo), 'landings' => $has(Need::AirlineTotals),
        ]);
        $comparison = $compared === [] ? '' : ' ' . $texts->get('consent.compare', ['data' => $join(array_map(static fn (string $key): string => $texts->get("consent.compare.$key"), array_keys($compared)))]);

        $heading = $texts->get('consent.heading', ['year' => $year]);
        $paragraphs = [
            $texts->get('consent.load', ['va_name' => $vaName, 'data' => $list]) . $comparison,
            $texts->get('consent.discard'),
            $texts->get('consent.use'),
            $texts->get('consent.withdraw'),
        ];
        $version = hash('sha256', json_encode([$heading, $paragraphs, $privacyUrl], JSON_THROW_ON_ERROR));
        return new self($heading, $paragraphs, $privacyUrl, $version);
    }
}
