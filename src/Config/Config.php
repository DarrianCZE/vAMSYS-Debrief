<?php

declare(strict_types=1);

namespace Debrief\Config;

use DateTimeZone;

/** Reads custom/config.php, fills in the defaults and collects every mistake. */
final class Config
{
    /** Limits a title rule needs, besides its name. */
    public const TITLE_LIMITS = [
        'long_haul' => ['percent', 'minutes'],
        'night' => ['percent'],
        'early_bird' => ['percent'],
        'shuttle' => ['percent', 'flights'],
        'one_aircraft' => ['percent', 'flights'],
        'explorer' => ['percent', 'flights'],
        'fleet_hopper' => ['types'],
        'soft_landing' => ['percent', 'fpm', 'landings'],
        'weekend' => ['percent'],
        'streak' => ['days'],
        'turnaround' => ['percent', 'per_day'],
        'one_month' => ['percent', 'flights'],
        'globetrotter' => ['laps'],
        'frequent' => ['flights'],
        'every_month' => [],
        'weekday' => ['percent'],
        'specialist' => ['percent'],
        'short_haul' => ['percent', 'minutes'],
        'medium_haul' => ['percent', 'minutes', 'under'],
        'all_rounder' => [],
    ];
    /** Smallest and largest value. The console has the same ones, in console-sections.js. */
    private const TITLE_RANGES = [
        'percent' => [1, 100],
        'minutes' => [1, 2000],
        'under' => [2, 2000],
        'flights' => [1, 2000],
        'per_day' => [2, 20],
        'days' => [2, 366],
        'laps' => [1, 100],
        'types' => [2, 50],
        'fpm' => [-500, -10],
        'landings' => [1, 2000],
    ];

    /** @var list<string> */
    private array $errors = [];

    /** @var list<string> of the errors, those about something that just isn't filled in yet */
    private array $missing = [];

    /** @var list<string> settings from custom/config.php, such as "app.title" or "slides" */
    public array $inFile = [];

    /** @param array<string, mixed> $values */
    private function __construct(public array $values)
    {
    }

    /**
     * @param string $file custom/config.php, whose values win
     * @param array<string, mixed>|null $saved the settings from the browser, or null without any
     * @return ?self null if there is neither
     */
    public static function load(string $file, ?array $saved = null): ?self
    {
        $saved = $saved === null ? null : self::known($saved);
        if (!is_file($file)) {
            return $saved === null ? null : self::fromArray($saved);
        }
        try {
            $raw = (static fn (): mixed => require $file)();
        } catch (\Throwable) {
            $raw = null;
        }
        if (!is_array($raw)) {
            $config = new self(Defaults::all());
            $config->errors[] = 'custom/config.php can\'t be read. Check it for typing mistakes.';
            return $config;
        }
        $config = self::fromArray(self::merge($saved ?? [], $raw));
        foreach ($raw as $section => $values) {
            $group = is_array($values) && $values !== [] && !array_is_list($values);
            $config->inFile = [...$config->inFile, ...($group ? array_map(static fn (int|string $key): string => "$section.$key", array_keys($values)) : [(string) $section])];
        }
        return $config;
    }

    /**
     * Leaves out what only a newer version knows. After going back, such entries stay in the file for
     * later, and must never look like a mistake. In config.php, they are one: probably a typing error.
     *
     * @param array<string, mixed> $saved
     * @return array<string, mixed>
     */
    private static function known(array $saved): array
    {
        $defaults = Defaults::all();
        $saved = array_intersect_key($saved, $defaults);
        foreach ($saved as $section => $values) {
            if (is_array($values) && !array_is_list($defaults[$section]) && $section !== 'texts') {
                $saved[$section] = array_intersect_key($values, $defaults[$section]);
            }
        }
        if (is_array($saved['titles'] ?? null)) {
            $saved['titles'] = array_values(array_filter($saved['titles'], static fn (mixed $title): bool => !is_string($title['rule'] ?? null) || isset(self::TITLE_LIMITS[$title['rule']])));
        }
        return $saved;
    }

    /**
     * @param array<string, mixed> $saved
     * @param array<mixed> $file
     * @return array<mixed>
     */
    private static function merge(array $saved, array $file): array
    {
        foreach ($file as $section => $values) {
            $both = is_array($values) && is_array($saved[$section] ?? null) && !array_is_list($values) && !array_is_list($saved[$section]);
            $saved[$section] = $both ? $values + $saved[$section] : $values;
        }
        return $saved;
    }

    /** @param array<mixed> $raw */
    public static function fromArray(array $raw): self
    {
        $defaults = Defaults::all();
        $config = new self($defaults);
        foreach ($raw as $section => $value) {
            if (!array_key_exists($section, $defaults)) {
                $config->errors[] = "Unknown setting \"$section\".";
                continue;
            }
            if (!is_array($value)) {
                $config->errors[] = "\"$section\" must be a list in square brackets.";
                continue;
            }
            // Lists replace the default. Groups are filled up, key by key.
            if (array_is_list($defaults[$section]) || $section === 'texts') {
                $config->values[$section] = $value;
                continue;
            }
            foreach ($value as $key => $entry) {
                if (!array_key_exists($key, $defaults[$section])) {
                    $config->errors[] = "Unknown setting \"$section.$key\".";
                    continue;
                }
                $config->values[$section][$key] = $entry;
            }
        }
        $config->check();
        $config->addMinus();
        return $config;
    }

    /** Landing rates are negative. Written by hand, they may be without the minus. */
    private function addMinus(): void
    {
        $above = &$this->values['stats']['landing_above_fpm'];
        $above = is_int($above) ? -abs($above) : $above;
        foreach ($this->values['titles'] as &$title) {
            if (is_array($title) && is_int($title['fpm'] ?? null)) {
                $title['fpm'] = -abs($title['fpm']);
            }
        }
    }

    /** @return list<string> */
    public function errors(): array
    {
        return $this->errors;
    }

    /** Nothing is wrong, but the setup isn't finished yet. */
    public function onlyMissing(): bool
    {
        return array_diff($this->errors, $this->missing) === [];
    }

    public function isDemo(): bool
    {
        return $this->values['app']['demo'] === true;
    }

    private function check(): void
    {
        $v = $this->values;
        $demo = $v['app']['demo'] === true;

        foreach (['va.privacy_url', 'vamsys.redirect_uri', 'button.url'] as $path) {
            [$section, $key] = explode('.', $path);
            $required = in_array($path, ['va.privacy_url', 'vamsys.redirect_uri'], true) && !$demo;
            $this->checkUrl($path, $v[$section][$key], $required);
        }
        foreach (['app.title', 'app.language', 'thanks.message', 'thanks.signed', 'button.label'] as $path) {
            [$section, $key] = explode('.', $path);
            if (!is_string($v[$section][$key])) {
                $this->errors[] = "\"$path\" must be text.";
            }
        }
        if (is_string($v['thanks']['message']) && !in_array(preg_match_all('/./su', $v['thanks']['message']), range(0, 400), true)) {
            $this->errors[] = '"thanks.message" can have up to 400 characters.';
        }
        if (!is_string($v['va']['timezone']) || !in_array($v['va']['timezone'], DateTimeZone::listIdentifiers(), true)) {
            $this->errors[] = '"va.timezone" must be a time zone name such as Europe/London or UTC.';
        }
        if (!preg_match('/^[a-z]{2}(-[A-Z]{2})?$/', (string) (is_string($v['app']['language']) ? $v['app']['language'] : ''))) {
            $this->errors[] = '"app.language" must be a language code such as en.';
        }
        $this->checkChoice('app.distance', $v['app']['distance'], ['nm', 'km']);
        $this->checkChoice('app.weight', $v['app']['weight'], ['kg', 'lbs']);
        foreach (['demo', 'updates'] as $key) {
            if (!is_bool($v['app'][$key])) {
                $this->errors[] = "\"app.$key\" must be true or false.";
            }
        }

        $this->checkNumber('vamsys.pilot_client_id', $v['vamsys']['pilot_client_id'], 1, PHP_INT_MAX, $demo);
        $this->checkNumber('vamsys.ops_client_id', $v['vamsys']['ops_client_id'], 1, PHP_INT_MAX, true);
        $this->checkNumber('vamsys.rate_reserve', $v['vamsys']['rate_reserve'], 0, 90);
        $this->checkNumber('vamsys.visit_cost', $v['vamsys']['visit_cost'], 1, 60, true);
        $this->checkNumber('queue.max_waiting', $v['queue']['max_waiting'], 1, 500);
        $this->checkNumber('stats.min_coverage', $v['stats']['min_coverage'], 0, 100);
        $this->checkNumber('stats.landing_above_fpm', $v['stats']['landing_above_fpm'], -500, 500);
        $secret = $v['vamsys']['ops_client_secret'];
        if ($secret !== null && !is_string($secret)) {
            $this->errors[] = '"vamsys.ops_client_secret" must be text or null.';
        }
        if (($secret === null) !== ($v['vamsys']['ops_client_id'] === null)) {
            $this->errors[] = 'Set both "vamsys.ops_client_id" and "vamsys.ops_client_secret", or neither.';
        }

        foreach ($v['staff'] as $id) {
            if (!is_int($id) || $id < 1) {
                $this->errors[] = '"staff" must contain pilot IDs, which are whole numbers.';
                break;
            }
        }
        foreach (['slides', 'slide_order'] as $list) {
            foreach ($v[$list] as $id) {
                if (!is_string($id) || !preg_match('/^[a-z][a-z0-9_]{0,40}$/', $id)) {
                    $this->errors[] = "\"$list\" must contain slide names such as 'welcome'.";
                    break;
                }
            }
        }
        if ($v['slides'] === [] || count($v['slides']) !== count(array_unique($v['slides'], SORT_REGULAR))) {
            $this->errors[] = '"slides" must contain at least one slide, and each slide only once.';
        }
        $statuses = $v['stats']['statuses'];
        if (!is_array($statuses) || $statuses === [] || array_filter($statuses, 'is_string') !== $statuses) {
            $this->errors[] = '"stats.statuses" must be a list of texts.';
        }
        $this->checkTitles($v['titles']);

        if (count($v['activities']) > 10) {
            $this->errors[] = '"activities" can contain up to 10 activities.';
        }
        foreach ($v['activities'] as $activity) {
            if (!is_array($activity) || !is_int($activity['id'] ?? null) || !is_string($activity['name'] ?? null) || $activity['name'] === '') {
                $this->errors[] = 'Every entry in "activities" needs an id (a number) and a name.';
                break;
            }
        }
        foreach ($v['texts'] as $key => $text) {
            // A text with a plural has several forms, and every language needs "other".
            $plural = is_array($text) && isset($text['other']) && !array_is_list($text) && array_filter($text, 'is_string') === $text;
            if (!is_string($key) || !(is_string($text) || $plural)) {
                $this->errors[] = '"texts" must look like this: \'welcome.heading\' => \'Hello!\'.';
                break;
            }
        }
    }

    /** @param array<mixed> $titles */
    private function checkTitles(array $titles): void
    {
        // No rule after this one could ever win, and without it some pilots would have no title.
        $rules = array_map(static fn (mixed $title): mixed => is_array($title) ? ($title['rule'] ?? null) : null, array_values($titles));
        if ($rules === [] || array_search('all_rounder', $rules, true) !== count($rules) - 1) {
            $this->errors[] = '"titles" must end with the rule \'all_rounder\', and contain it only once.';
        }
        foreach ($titles as $title) {
            $rule = is_array($title) ? ($title['rule'] ?? null) : null;
            if (!is_string($rule) || !isset(self::TITLE_LIMITS[$rule])) {
                $this->errors[] = '"titles" contains an unknown rule.';
                return;
            }
            $name = $title['name'] ?? null;
            if ($name !== null && !is_string($name)) {
                $this->errors[] = "The name of the title \"$rule\" must be text or null.";
            }
            foreach (self::TITLE_LIMITS[$rule] as $limit) {
                $value = $title[$limit] ?? null;
                $this->checkNumber("titles.$rule.$limit", $limit === 'fpm' && is_int($value) ? -abs($value) : $value, ...self::TITLE_RANGES[$limit]);
            }
            if (in_array('under', self::TITLE_LIMITS[$rule], true) && is_int($title['minutes'] ?? null) && is_int($title['under'] ?? null) && $title['minutes'] >= $title['under']) {
                $this->errors[] = "\"titles.$rule.minutes\" must be lower than \"titles.$rule.under\".";
            }
        }
    }

    /** Logins and links must be protected on their way. */
    private const SECURE = 'https://';

    private function checkUrl(string $path, mixed $value, bool $required): void
    {
        if ($value === '' || $value === null) {
            if ($required) {
                $this->errors[] = $this->missing[] = "\"$path\" is missing.";
            }
            return;
        }
        if (!is_string($value) || !str_starts_with($value, self::SECURE) || filter_var($value, FILTER_VALIDATE_URL) === false) {
            $this->errors[] = "\"$path\" must be a full address that starts with https://.";
        }
    }

    /** @param list<string> $choices */
    private function checkChoice(string $path, mixed $value, array $choices): void
    {
        if (!in_array($value, $choices, true)) {
            $this->errors[] = "\"$path\" must be " . implode(' or ', $choices) . '.';
        }
    }

    private function checkNumber(string $path, mixed $value, int $min, int $max, bool $optional = false): void
    {
        if ($optional && $value === null) {
            return;
        }
        if ($value === null) {
            $this->errors[] = $this->missing[] = "\"$path\" is missing.";
            return;
        }
        if (!is_int($value) || $value < $min || $value > $max) {
            $range = $max === PHP_INT_MAX ? '' : " from $min to $max";
            $this->errors[] = "\"$path\" must be a whole number$range.";
        }
    }
}
