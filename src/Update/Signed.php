<?php

declare(strict_types=1);

namespace Debrief\Update;

/** The signed information about a release (release.json). Nothing in it is used before the signature was checked. */
final readonly class Signed
{
    public const MOST_BYTES = 20000;

    private function __construct(
        public string $version,
        public string $sha256,
        public int $size,
        /** The oldest PHP version it runs on, such as "8.3". */
        public string $php,
        /** The oldest version of Debrief without a known serious security hole. */
        public string $oldestSafe,
        /** What staff have to know before installing. Empty without anything to say. */
        public bool $security,
        public string $privacy,
        public string $manual,
        /** @var list<array{version: string, security: bool, privacy: string, manual: string}> the same about earlier versions, as far as they have something to say */
        private array $earlier = [],
    ) {
    }

    /**
     * What staff have to know who come from an older version. An update can skip several versions, and
     * what was important in one of them is still important.
     *
     * @return array{security: bool, privacy: string, manual: string}
     */
    public function since(string $installed): array
    {
        $skipped = array_filter($this->earlier, fn (array $e): bool => version_compare($e['version'], $installed, '>') && version_compare($e['version'], $this->version, '<'));
        usort($skipped, static fn (array $a, array $b): int => version_compare($a['version'], $b['version']));
        $all = [...$skipped, ['version' => $this->version, 'security' => $this->security, 'privacy' => $this->privacy, 'manual' => $this->manual]];
        $text = function (string $name) use ($all): string {
            $said = array_filter(array_column($all, $name, 'version'), static fn (string $text): bool => $text !== '');
            return array_keys($said) === [$this->version] ? $said[$this->version] : implode("\n", array_map(static fn (string $version, string $text): string => "Version $version: $text", array_keys($said), $said));
        };
        return ['security' => in_array(true, array_column($all, 'security'), true), 'privacy' => $text('privacy'), 'manual' => $text('manual')];
    }

    /**
     * @param list<string> $keys public keys, base64
     * @return self|null null if the signature, the form or the version is wrong
     */
    public static function read(string $json, string $signature, array $keys, string $version): ?self
    {
        $signature = base64_decode(trim($signature), true);
        if (!self::canCheck() || strlen($json) > self::MOST_BYTES || $signature === false || strlen($signature) !== SODIUM_CRYPTO_SIGN_BYTES) {
            return null;
        }
        $valid = false;
        foreach ($keys as $key) {
            $key = base64_decode($key, true);
            $valid = $valid || ($key !== false && strlen($key) === SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES && sodium_crypto_sign_verify_detached($signature, $json, $key));
        }
        $v = $valid ? json_decode($json, true, 8) : null;
        $fine = is_array($v) && ($v['version'] ?? null) === $version && self::isVersion($version) && self::isVersion($v['oldest_safe'] ?? null)
            && is_string($v['sha256'] ?? null) && preg_match('/^[0-9a-f]{64}$/', $v['sha256']) && is_int($v['size'] ?? null) && $v['size'] > 0 && $v['size'] <= Package::MOST_BYTES
            && is_string($v['php'] ?? null) && preg_match('/^\d{1,2}\.\d{1,2}$/', $v['php']) && is_bool($v['security'] ?? null) && is_string($v['privacy'] ?? null) && is_string($v['manual'] ?? null)
            // Releases before 0.12.0 don't have it.
            && self::isHistory($v['earlier'] ?? []);
        return $fine ? new self($v['version'], $v['sha256'], $v['size'], $v['php'], $v['oldest_safe'], $v['security'], $v['privacy'], $v['manual'], $v['earlier'] ?? []) : null;
    }

    private static function isHistory(mixed $list): bool
    {
        if (!is_array($list) || !array_is_list($list)) {
            return false;
        }
        foreach ($list as $e) {
            if (!is_array($e) || !self::isVersion($e['version'] ?? null) || !is_bool($e['security'] ?? null) || !is_string($e['privacy'] ?? null) || !is_string($e['manual'] ?? null)) {
                return false;
            }
        }
        return true;
    }

    public static function canCheck(): bool
    {
        return function_exists('sodium_crypto_sign_verify_detached');
    }

    public static function isVersion(mixed $value): bool
    {
        return is_string($value) && preg_match('/^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/', $value) === 1;
    }
}
