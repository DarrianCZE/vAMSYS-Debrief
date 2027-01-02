<?php

declare(strict_types=1);

namespace Debrief\Web;

use DateTimeImmutable;
use Debrief\Config\{Config, Secret};
use Debrief\Consent\ConsentText;
use Debrief\Look\Look;
use Debrief\Names\{ActivitiesFile, NamesFile};
use Debrief\Queue\Queue;
use Debrief\Slides\{Need, Registry};
use Debrief\Store\Store;
use Debrief\Text\Texts;
use Debrief\Update\{CurlFetch, Keys, Updater};

/** This installation: its settings, look and files. */
final readonly class App
{
    public int $now;

    private function __construct(
        public Store $store,
        public Config $config,
        /** fresh: not set up yet. broken: was set up, but the settings can't be used. ready: everything is there */
        public string $state,
        public Look $look,
        public bool $damaged,
    ) {
        $this->now = time();
    }

    public static function start(): self
    {
        $store = Store::standard();
        $file = DEBRIEF_ROOT . '/custom/config.php';
        $saved = $store->read('settings');
        $installed = $store->exists('installed');
        $damaged = $saved === null && ($installed || $store->exists('settings'));
        unset($saved['format']);
        $config = Config::load($file, $saved) ?? Config::fromArray([]);
        $fine = $config->errors() === [];
        // Whoever can write config.php has access to the server, so a complete one needs no setup code.
        $ready = $fine && !($damaged && $installed && !is_file($file)) && ($installed || is_file($file));
        // Once it was set up, missing or damaged settings never open the setup again.
        $state = $ready ? 'ready' : ($installed || !$config->onlyMissing() ? 'broken' : 'fresh');
        return new self($store, $config, $state, Look::read($store), $damaged);
    }

    /** @return mixed a setting such as "app.title" */
    public function get(string $path): mixed
    {
        return array_reduce(explode('.', $path), static fn (mixed $group, string $key): mixed => $group[$key], $this->config->values);
    }

    public function time(): DateTimeImmutable
    {
        return new DateTimeImmutable("@$this->now");
    }

    public function timezone(): string
    {
        return $this->get('va.timezone');
    }

    public function today(): string
    {
        return $this->time()->setTimezone(new \DateTimeZone($this->timezone()))->format('Y-m-d');
    }

    public function year(): int
    {
        return Calendar::yearShown($this->time(), $this->timezone());
    }

    public function opening(): Opening
    {
        return Opening::read($this->store);
    }

    public function phase(): string
    {
        return $this->state === 'ready' ? $this->opening()->phase(new DateTimeImmutable(), $this->timezone()) : 'off';
    }

    public function texts(): Texts
    {
        return Texts::load($this->get('app.language'), $this->get('texts'));
    }

    public function secret(): Secret
    {
        return new Secret($this->store, $this->config);
    }

    /** @return list<Need> what the slides in use really need */
    public function needs(): array
    {
        $needs = Registry::standard()->needs($this->get('slides'));
        // Without featured activities, nothing about them is loaded, so the consent text must not say so.
        return array_values(array_filter($needs, fn (Need $need): bool => $need !== Need::Activities || $this->get('activities') !== []));
    }

    public function consent(bool $staff = false): ConsentText
    {
        return ConsentText::build($this->texts(), $this->needs(), $this->look->name, $this->year(), $this->get('va.privacy_url'), $staff);
    }

    /** @return array<string, mixed> the airline data, for the console */
    public function airline(): array
    {
        $compares = in_array('airline', $this->get('slides'), true) && Registry::standard()->get('airline') !== null;
        return NamesFile::status($this->store, $compares ? $this->year() : null);
    }

    /** @return list<string> the permissions a pilot is asked for */
    public function scopes(bool $staff = false): array
    {
        $needs = $this->needs();
        return [
            'identity:basic', 'flights:read',
            ...(in_array(Need::Activities, $needs, true) || in_array(Need::Participation, $needs, true) ? ['activities:read'] : []),
            ...($staff || in_array(Need::Badges, $needs, true) ? ['pilot:read'] : []),
        ];
    }

    /** Expected requests of one visit: the login, the name, two pages of flights, and what the slides add. */
    public function visitCost(): int
    {
        $needs = $this->needs();
        $own = $this->get('vamsys.visit_cost');
        if ($own !== null) {
            return $own;
        }
        $all = in_array(Need::Participation, $needs, true);
        $featured = in_array(Need::Activities, $needs, true) ? array_column($this->get('activities'), 'id') : [];
        // Most activities are compared with the flights, which costs nothing. The others need a request each.
        [$free, $others] = $all || $featured !== [] ? ActivitiesFile::costs($this->store, $this->year()) : [[], 0];
        return 4
            + count(array_diff($featured, $free))
            + ($all ? 2 + min(3, $others) : 0)
            + (in_array(Need::Bookings, $needs, true) ? 2 : 0)
            + (in_array(Need::Badges, $needs, true) ? 1 : 0);
    }

    public function queue(): Queue
    {
        return new Queue($this->store, $this->get('vamsys.rate_reserve'), $this->visitCost(), $this->get('queue.max_waiting'));
    }

    public function updater(): Updater
    {
        return new Updater($this->store, DEBRIEF_ROOT, DEBRIEF_VERSION, new CurlFetch(), Keys::PUBLIC, $this->now, $this->timezone(), isRelease: DEBRIEF_RELEASE);
    }

    /** Staff sessions end when the list changes. */
    public function people(): string
    {
        $ids = $this->get('staff');
        sort($ids);
        return hash('sha256', implode(',', $ids));
    }

    /** Our own address: the configured one, never the one in the request. */
    public function origin(): string
    {
        $parts = parse_url((string) $this->get('vamsys.redirect_uri'));
        return isset($parts['scheme'], $parts['host']) ? "$parts[scheme]://$parts[host]" . (isset($parts['port']) ? ":$parts[port]" : '') : '';
    }
}
