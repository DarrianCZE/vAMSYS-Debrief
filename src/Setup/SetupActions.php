<?php

declare(strict_types=1);

namespace Debrief\Setup;

use Debrief\Config\{Config, Editor};
use Debrief\Look\Look;
use Debrief\Web\{Address, Api, App, Session, StaffActions};

/** The setup, until it is finished. After that, every one of its addresses refuses. */
final readonly class SetupActions
{
    private const STEPS = ['server' => 2, 'connect' => 3, 'client' => 4, 'staff' => 5, 'names' => 6, 'look' => 7];

    public function __construct(private App $app)
    {
    }

    /** What blocks the setup before it starts: https, write, or null. Private files are checked separately. */
    public static function blocked(App $app): ?string
    {
        return match (true) {
            !Address::isSecure() => 'https',
            !$app->store->canWrite() => 'write',
            default => null,
        };
    }

    /** @return array<string, mixed> what was filled in so far. Never the secret */
    public static function values(App $app): array
    {
        $progress = $app->store->read('setup') ?? [];
        $secret = $app->secret()->status();
        return [
            'step' => is_int($progress['step'] ?? null) ? $progress['step'] : 1,
            'me' => is_int($progress['me'] ?? null) ? $progress['me'] : null,
            'redirect' => $app->get('vamsys.redirect_uri') ?: Address::opened(),
            'privacy' => $app->get('va.privacy_url'),
            'client' => (string) ($app->get('vamsys.pilot_client_id') ?? ''),
            'staff' => $app->get('staff'),
            'opsClient' => (string) ($secret['client'] ?? ''),
            'secretSaved' => $secret['saved'],
            'looked' => $app->look->chosen,
            'look' => $app->look->forBrowser('../'),
        ];
    }

    /** @return array<string, mixed> */
    public function start(#[\SensitiveParameter] mixed $code): array
    {
        $result = (new SetupCode($this->app->store))->check(Api::text($code, '/^.{0,80}$/us'), $this->app->now);
        if ($result !== 'fine') {
            return ['error' => $result];
        }
        return ['token' => Session::start($this->app->store, 'setup', $this->app->now)->token, 'values' => self::values($this->app)];
    }

    /** Saves one step. What config.php sets is left alone. @return array<string, mixed> */
    public function save(mixed $step, #[\SensitiveParameter] array $v): array
    {
        $app = $this->app;
        $change = match ($step) {
            'server', 'names' => [],
            'connect' => ['vamsys.redirect_uri' => $v['redirect'] ?? null, 'va.privacy_url' => $v['privacy'] ?? null],
            'client' => ['vamsys.pilot_client_id' => self::number($v['client'] ?? null)],
            'staff' => ['staff' => $v['staff'] ?? null],
            'look' => [],
            default => Api::refuse(400),
        };
        if ($step === 'look') {
            $name = Look::cleanName($v['name'] ?? null);
            if ($name === null || $name === '') {
                return ['error' => 'wrong'];
            }
            // Without a choice, no colours are saved, so the neutral ones stay.
            $colours = ($v['chosen'] ?? false) === true ? [$v['primary'] ?? null, $v['secondary'] ?? null] : ['', ''];
            if (($v['chosen'] ?? false) === true && (!Look::isColour($colours[0]) || !Look::isColour($colours[1]))) {
                return ['error' => 'wrong'];
            }
            Look::save($app->store, $name, $colours[0], $colours[1], ($v['chosen'] ?? false) === true ? $app->look->logos : []);
        }
        foreach (array_keys($change) as $path) {
            if (in_array($path, $app->config->inFile, true)) {
                unset($change[$path]);
            }
        }
        if ((new Editor($app->store, $app->config))->write($change, unfinished: true) !== null) {
            return ['error' => 'wrong'];
        }
        if (($v['stay'] ?? false) === true) {
            return ['ok' => true];
        }
        $progress = $app->store->read('setup') ?? [];
        unset($progress['login']);
        $app->store->write('setup', ['step' => max(self::STEPS[$step], is_int($progress['step'] ?? null) ? $progress['step'] : 1)] + $progress);
        return ['ok' => true];
    }

    /** The owner logs in to add themselves. Only the pilot ID is read. @return array<string, mixed> */
    public function login(#[\SensitiveParameter] array $ask): array
    {
        $who = (new StaffActions($this->app))->who('setup', $ask['code'] ?? null, $ask['verifier'] ?? null, $ask['ticket'] ?? null);
        if (is_int($who)) {
            $ids = $this->app->get('staff');
            if (!in_array($who, $ids, true) && !in_array('staff', $this->app->config->inFile, true)) {
                (new Editor($this->app->store, $this->app->config))->write(['staff' => [...$ids, $who]], unfinished: true);
            }
            $who_ = ['me' => $who];
        } else {
            $who_ = ['login' => in_array($who, ['client', 'no_pilot'], true) ? $who : 'error'];
        }
        $this->app->store->write('setup', $who_ + array_diff_key($this->app->store->read('setup') ?? [], ['login' => 1]));
        return ['ok' => true];
    }

    /** @return array<string, mixed> */
    public function finish(Checks $checks): array
    {
        $app = App::start();
        if ($app->config->errors() !== [] || $app->look->name === '') {
            return ['error' => 'wrong'];
        }
        if (!$checks->privateFilesFine($app->now)) {
            return ['error' => 'check'];
        }
        $app->store->write('installed', ['finished' => $app->today()]);
        if (!$app->store->exists('settings')) {
            $app->store->write('settings', []);
        }
        // From now on, nothing in the setup works any more.
        (new SetupCode($app->store))->remove();
        $app->store->delete('setup');
        Session::current($app->store, 'setup', $app->now)?->end($app->now);
        return ['ok' => true];
    }

    private static function number(mixed $value): mixed
    {
        return is_string($value) && preg_match('/^[1-9]\d{0,14}$/', $value) ? (int) $value : $value;
    }
}
