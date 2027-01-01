<?php

declare(strict_types=1);

use Debrief\Slides\{Need, Slide, SlideContext};
use Debrief\Stats\{Flight, YearStats};

defined('DEBRIEF_ROOT') || exit;

return new class implements Slide {
    public function needs(): array
    {
        return [Need::Pireps, Need::AirportNames];
    }

    public function data(YearStats $stats, SlideContext $context): ?array
    {
        $known = static fn (int $id): bool => $context->airport($id) !== null && $context->names->position($id) !== null;
        $base = $stats->mainBase()['id'] ?? null;
        $routes = $stats->routes();
        $drawn = array_values(array_filter($routes, static fn (array $r): bool => $known($r['a']) && $known($r['b'])));
        // Without the base there is no ring, and with too many gaps the map would be wrong.
        if ($base === null || !$known($base) || $drawn === []
            || !$stats->covered(static fn (Flight $f): bool => $known($f->from) && $known($f->to))
        ) {
            return null;
        }

        // The main base first: the map starts there.
        $flights = array_filter($stats->airportFlights(), $known, ARRAY_FILTER_USE_KEY);
        $flights = [$base => $flights[$base]] + $flights;
        $place = array_flip(array_keys($flights));
        $airports = [];
        foreach ($flights as $id => $count) {
            $position = $context->names->position($id);
            // Two decimals are about a kilometre, more than enough for a globe.
            $airports[] = [
                'code' => $context->airport($id)['code'],
                'lon' => round($position['lon'], 2),
                'lat' => round($position['lat'], 2),
                'flights' => $count,
            ];
        }
        return [
            'airports' => $airports,
            'routes' => array_map(static fn (array $r): array => [$place[$r['a']], $place[$r['b']], $r['count']], $drawn),
            // Airports without a position aren't drawn, but their routes were flown.
            'number' => count($routes),
        ];
    }
};
