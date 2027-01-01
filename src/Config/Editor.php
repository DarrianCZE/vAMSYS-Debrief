<?php

declare(strict_types=1);

namespace Debrief\Config;

use Debrief\Store\Store;

/** Changes the settings that are saved in the browser. Every change is checked as a whole before it is written. */
final readonly class Editor
{
    /** What each section of the console may change. */
    public const SECTIONS = [
        'slides' => ['slides', 'slide_order'],
        'activities' => ['activities'],
        'titles' => ['titles', 'stats.landing_above_fpm'],
        'messages' => ['thanks', 'button'],
        'texts' => ['texts'],
        'language' => ['app.language', 'app.distance', 'app.weight', 'va.timezone', 'app.title'],
        'more' => ['queue.max_waiting', 'vamsys.rate_reserve', 'stats.min_coverage'],
        'protected' => ['vamsys.pilot_client_id', 'vamsys.redirect_uri', 'va.privacy_url', 'staff', 'app.updates'],
        'staff' => ['staff'],
    ];
    /** Part of the consent text, or needed for it. Pilots who already agreed would be refused after their login. */
    private const ONLY_WHILE_OFF = ['slides', 'activities', 'va.privacy_url', 'app.language'];

    /** Texts the consent text is made of. */
    public static function isConsent(string $key): bool
    {
        return str_starts_with($key, 'consent.') || $key === 'list.and';
    }

    public function __construct(private Store $store, private Config $config)
    {
    }

    /**
     * @param array<mixed> $values by path, as sent by the browser
     * @param bool $on whether Debrief is on
     * @param bool $protected whether a setup code was entered a short time ago
     * @return string|null why it was refused: on, code, file or wrong
     */
    public function save(string $section, array $values, bool $on, bool $protected): ?string
    {
        $paths = self::SECTIONS[$section] ?? null;
        if ($paths === null || array_diff(array_keys($values), $paths) !== []) {
            return 'wrong';
        }
        $now = $this->config->values;
        $changed = [];
        foreach ($values as $path => $value) {
            if ($value !== self::read($now, $path) && !($value == self::read($now, $path) && is_array($value) && $path === 'texts')) {
                $changed[$path] = $value;
            }
        }
        foreach (array_keys($changed) as $path) {
            if ($this->isInFile($path, $changed[$path])) {
                return 'file';
            }
            if (in_array($path, self::SECTIONS['protected'], true) && !$protected) {
                return 'code';
            }
            if ($on && in_array($path, self::ONLY_WHILE_OFF, true)) {
                return 'on';
            }
        }
        if (isset($changed['texts'])) {
            if (!is_array($changed['texts'])) {
                return 'wrong';
            }
            foreach (array_keys($changed['texts'] + $now['texts']) as $key) {
                if (self::isConsent((string) $key) && ($changed['texts'][$key] ?? null) !== ($now['texts'][$key] ?? null)) {
                    if (!$protected || $on) {
                        return $protected ? 'on' : 'code';
                    }
                }
            }
        }
        return $this->write($changed);
    }

    /**
     * @param array<string, mixed> $changed by path
     * @param bool $unfinished during the setup, something may still be missing
     */
    public function write(array $changed, bool $unfinished = false): ?string
    {
        return $this->store->change('settings', function (?array $saved) use ($changed, $unfinished): array {
            $saved ??= [];
            unset($saved['format']);
            foreach ($changed as $path => $value) {
                [$section, $key] = [...explode('.', $path, 2), null];
                if ($key === null) {
                    $saved[$section] = $value;
                } else {
                    $saved[$section] = [$key => $value] + (is_array($saved[$section] ?? null) ? $saved[$section] : []);
                }
            }
            // Together with config.php, which may fill in what is missing here.
            $check = Config::load(DEBRIEF_ROOT . '/custom/config.php', self::known($saved));
            return $check->errors() === [] || ($unfinished && $check->onlyMissing()) ? [$saved, null] : [null, 'wrong'];
        });
    }

    /** Fields that only a newer version knows are kept in the file, but not checked here. */
    private static function known(array $saved): array
    {
        $defaults = Defaults::all();
        foreach ($saved as $section => $values) {
            if (!array_key_exists($section, $defaults)) {
                unset($saved[$section]);
            } elseif (is_array($values) && !array_is_list($defaults[$section]) && $section !== 'texts') {
                $saved[$section] = array_intersect_key($values, $defaults[$section]);
            }
        }
        return $saved;
    }

    private function isInFile(string $path, mixed $value): bool
    {
        if ($path !== 'texts') {
            return (bool) array_filter($this->config->inFile, static fn (string $entry): bool => $entry === $path || str_starts_with($path, "$entry.") || str_starts_with($entry, "$path."));
        }
        // Single texts can be set in the file, and the others here.
        foreach ($this->config->inFile as $entry) {
            $key = str_starts_with($entry, 'texts.') ? substr($entry, 6) : null;
            if ($key !== null && (!is_array($value) || ($value[$key] ?? null) !== ($this->config->values['texts'][$key] ?? null))) {
                return true;
            }
        }
        return false;
    }

    /** @param array<string, mixed> $values */
    public static function read(array $values, string $path): mixed
    {
        return array_reduce(explode('.', $path), static fn (mixed $group, string $key): mixed => $group[$key] ?? null, $values);
    }
}
