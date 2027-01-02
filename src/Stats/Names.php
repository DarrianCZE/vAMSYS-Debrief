<?php

declare(strict_types=1);

namespace Debrief\Stats;

/** Names of airports, aircraft types and registrations. Everything may be missing. */
final class Names
{
    /**
     * @param array<int, array{icao: ?string, iata: ?string, name: string, lat?: mixed, lon?: mixed}> $airports by airport ID
     * @param array<int, array{name: string, code: string}> $fleets by fleet ID
     * @param array<int, array{fleet_id: int, registration: string}> $aircraft by aircraft ID
     */
    public function __construct(
        private array $airports = [],
        private array $fleets = [],
        private array $aircraft = [],
    ) {
    }

    /**
     * With the IATA code, or the ICAO code for airports that have no other.
     *
     * @return array{code: string, name: string}|null
     */
    public function airport(int $id): ?array
    {
        $airport = $this->airports[$id] ?? null;
        $code = $airport['iata'] ?? $airport['icao'] ?? null;
        return $airport === null || $code === null ? null : ['code' => $code, 'name' => $airport['name']];
    }

    /**
     * Null if it is missing, impossible, or exactly 0, 0: that is open sea, and means "not filled in".
     *
     * @return array{lat: float, lon: float}|null
     */
    public function position(int $id): ?array
    {
        $lat = $this->airports[$id]['lat'] ?? null;
        $lon = $this->airports[$id]['lon'] ?? null;
        if ((!is_int($lat) && !is_float($lat)) || (!is_int($lon) && !is_float($lon))
            || !(abs($lat) <= 90) || !(abs($lon) <= 180) || ($lat == 0 && $lon == 0)
        ) {
            return null;
        }
        return ['lat' => (float) $lat, 'lon' => (float) $lon];
    }

    /** False for a file from before the map. The console then suggests a new download. */
    public function hasPositions(): bool
    {
        foreach (array_keys($this->airports) as $id) {
            if ($this->position($id) !== null) {
                return true;
            }
        }
        return false;
    }

    public function registration(int $aircraftId): ?string
    {
        return $this->aircraft[$aircraftId]['registration'] ?? null;
    }

    public function fleet(int $aircraftId): ?int
    {
        return $this->aircraft[$aircraftId]['fleet_id'] ?? null;
    }

    /** @return array{code: string, name: string}|null */
    public function type(int $aircraftId): ?array
    {
        $fleet = $this->fleets[$this->aircraft[$aircraftId]['fleet_id'] ?? 0] ?? null;
        return $fleet === null ? null : ['code' => $fleet['code'], 'name' => $fleet['name']];
    }
}
