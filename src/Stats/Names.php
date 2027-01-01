<?php

declare(strict_types=1);

namespace Debrief\Stats;

/** Names of airports, aircraft types and registrations. Everything may be missing. */
final class Names
{
    /**
     * @param array<int, array{icao: ?string, iata: ?string, name: string}> $airports by airport ID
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

    public function registration(int $aircraftId): ?string
    {
        return $this->aircraft[$aircraftId]['registration'] ?? null;
    }

    /** @return array{code: string, name: string}|null */
    public function type(int $aircraftId): ?array
    {
        $fleet = $this->fleets[$this->aircraft[$aircraftId]['fleet_id'] ?? 0] ?? null;
        return $fleet === null ? null : ['code' => $fleet['code'], 'name' => $fleet['name']];
    }
}
