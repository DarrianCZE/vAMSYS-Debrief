<?php

declare(strict_types=1);

namespace Debrief\Names;

use Debrief\Stats\Names;
use Debrief\Store\Store;

/** Airports, aircraft types and registrations, as downloaded. Contains nothing about people. */
final class NamesFile
{
    public static function read(Store $store): Names
    {
        $data = $store->read('names') ?? [];
        $list = static function (string $key, callable $fine) use ($data): array {
            $entries = is_array($data[$key] ?? null) ? $data[$key] : [];
            return array_filter($entries, static fn (mixed $entry, int|string $id): bool => is_int($id) && is_array($entry) && $fine($entry), ARRAY_FILTER_USE_BOTH);
        };
        $text = static fn (mixed $value): bool => is_string($value) && $value !== '';
        return new Names(
            $list('airports', static fn (array $a): bool => $text($a['name'] ?? null) && ($text($a['icao'] ?? null) || $text($a['iata'] ?? null))),
            $list('fleets', static fn (array $f): bool => $text($f['name'] ?? null) && is_string($f['code'] ?? null)),
            $list('aircraft', static fn (array $a): bool => is_int($a['fleet_id'] ?? null) && $text($a['registration'] ?? null)),
        );
    }

    /**
     * @param ?int $figuresOf the year whose totals of the airline are needed, or null if no slide uses them
     * @return array<string, mixed> for the console
     */
    public static function status(Store $store, ?int $figuresOf = null): array
    {
        $data = $store->read('names') ?? [];
        $count = static fn (string $key): int => is_array($data[$key] ?? null) ? count($data[$key]) : 0;
        $downloaded = is_string($data['downloaded'] ?? null) ? $data['downloaded'] : null;
        return [
            'airports' => $count('airports'), 'aircraft' => $count('aircraft'), 'downloaded' => $downloaded, 'progress' => null, 'revoke' => false,
            'state' => match (true) {
                $store->exists('names-download') => 'stopped',
                $downloaded === null => null,
                !self::read($store)->hasPositions() => 'positions',
                $figuresOf !== null && FiguresFile::read($store, $figuresOf) === null => 'figures',
                default => null,
            },
        ];
    }
}
