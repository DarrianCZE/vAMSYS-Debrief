<?php

declare(strict_types=1);

namespace Debrief\Look;

use Debrief\Store\Store;
use Debrief\Web\Setup;

/** The VA's name, colours and logos. A damaged file falls back to neutral colours. */
final readonly class Look
{
    private function __construct(
        public string $name,
        public string $primary,
        public string $secondary,
        /** @var array<string, string> light and dark: a fingerprint of the picture, for its address */
        public array $logos,
        /** False until the VA has chosen its colours. */
        public bool $chosen,
    ) {
    }

    public static function read(Store $store): self
    {
        $data = $store->read('look') ?? [];
        $logos = [];
        foreach (['light', 'dark'] as $area) {
            // A picture that the owner placed on the server wins over an uploaded one.
            $file = self::file($area);
            $print = $file !== null ? hash_file('xxh3', $file) : ($data['logos'][$area] ?? null);
            if (is_string($print) && preg_match('/^[0-9a-f]{8,64}$/', $print)) {
                $logos[$area] = $print;
            }
        }
        $chosen = self::isColour($data['primary'] ?? null) && self::isColour($data['secondary'] ?? null);
        return new self(self::cleanName($data['name'] ?? '') ?? '', $chosen ? $data['primary'] : Setup::NEUTRAL[0], $chosen ? $data['secondary'] : Setup::NEUTRAL[1], $logos, $chosen);
    }

    public static function file(string $area): ?string
    {
        $file = DEBRIEF_ROOT . "/custom/theme/logo-$area.svg";
        return is_file($file) ? $file : null;
    }

    public static function isColour(mixed $value): bool
    {
        return is_string($value) && preg_match('/^#[0-9a-f]{6}$/', $value) === 1;
    }

    /** One line of up to 60 characters, or null */
    public static function cleanName(mixed $value): ?string
    {
        return is_string($value) && preg_match('/^[^\p{Cc}\p{Zl}\p{Zp}]{0,60}$/u', trim($value)) ? trim($value) : null;
    }

    /** @param array<string, string> $logos */
    public static function save(Store $store, string $name, string $primary, string $secondary, array $logos): void
    {
        $store->write('look', ['name' => $name, 'primary' => $primary, 'secondary' => $secondary, 'logos' => $logos] + ($store->read('look') ?? []));
    }

    /** @return array<string, mixed> for the browser */
    public function forBrowser(string $root): array
    {
        $address = static fn (string $area, string $print): string => "{$root}api/asset.php?logo=$area&v=$print";
        $logos = [];
        foreach ($this->logos as $area => $print) {
            $logos[$area] = $address($area, $print);
        }
        return ['name' => $this->name, 'primary' => $this->primary, 'secondary' => $this->secondary, 'logos' => $logos === [] ? null : $logos];
    }
}
