<?php

declare(strict_types=1);

namespace Debrief\Web;

use Debrief\Check\ApiCheck;
use Debrief\Config\Editor;
use Debrief\Look\{LinkPicture, Logo, Look};
use Debrief\Names\{ActivitiesFile, Download};
use Debrief\Setup\{Checks, SetupCode};
use Debrief\Vamsys\{Client, CurlHttp, CurlPictures, Failure, Http, PilotApi, Pictures};

/** Everything the console can do. Each action is checked here, whatever the page shows. */
final readonly class StaffActions
{
    public function __construct(private App $app, private Http $http = new CurlHttp(), private Pictures $pictures = new CurlPictures())
    {
    }

    // --- Before the login ---------------------------------------------------------------------------

    /** @param string $scope the permissions this login asks for @return array<string, mixed> */
    public function ticket(string $kind, string $scope = 'identity:basic pilot:read'): array
    {
        $ticket = (new Logins($this->app->store))->ticket($kind, $this->app->now);
        return $ticket === null ? ['error' => 'busy'] : ['ticket' => $ticket, 'login' => PilotPage::login($this->app, $scope)];
    }

    /**
     * Reads the pilot ID of the person who logged in, and drops everything else.
     *
     * @param string $kind staff or setup
     * @return int|string the pilot ID, or an error
     */
    public function who(string $kind, #[\SensitiveParameter] mixed $code, #[\SensitiveParameter] mixed $verifier, #[\SensitiveParameter] mixed $ticket): int|string
    {
        $code = Api::text($code, '/^[\x21-\x7e]{1,4096}$/');
        $verifier = Api::text($verifier, '/^[A-Za-z0-9\-._~]{43,128}$/');
        // Without a ticket of the right kind, vAMSYS isn't even asked.
        if (!(new Logins($this->app->store))->accept($ticket, $kind, $this->app->now)) {
            return 'expired';
        }
        try {
            $client = new Client($this->http, 2, microtime(true) + 40, static fn (): ?string => null, $this->report(...));
            $api = new PilotApi($client);
            $api->signIn($this->app->get('vamsys.pilot_client_id'), $this->app->get('vamsys.redirect_uri'), $code, $verifier);
            $profile = PilotApi::object($api->get(['/profile'])[0]);
            $id = $profile['id'] ?? null;
            if (($profile['banned'] ?? false) !== false && $profile['banned'] !== null) {
                return 'banned';
            }
            return is_int($id) && $id > 0 ? $id : 'error';
        } catch (Failure $failure) {
            return $failure->reason;
        }
    }

    /** @return array<string, mixed> */
    public function login(#[\SensitiveParameter] array $ask): array
    {
        $who = $this->who('staff', $ask['code'] ?? null, $ask['verifier'] ?? null, $ask['ticket'] ?? null);
        if (!is_int($who)) {
            return ['error' => in_array($who, ['busy', 'no_pilot', 'banned', 'expired'], true) ? $who : 'error'];
        }
        if (!in_array($who, $this->app->get('staff'), true)) {
            return ['error' => 'refused', 'id' => $who];
        }
        Session::start($this->app->store, 'staff', $this->app->now, $this->app->people());
        return ['ok' => true];
    }

    // --- Setup code -----------------------------------------------------------------------------------

    /** Writes a new code into var/, but only if nobody can open that folder from the web. @param bool $known with a session @return array<string, mixed> */
    public function prepareCode(bool $known): array
    {
        if (!(new Checks($this->app->store))->privateFilesFine($this->app->now, $known)) {
            return ['error' => 'check'];
        }
        (new SetupCode($this->app->store))->prepare($this->app->now);
        return ['ok' => true];
    }

    /** With the code, but without a login, only the staff list opens. @return array<string, mixed> */
    public function code(#[\SensitiveParameter] mixed $code, ?Session $session): array
    {
        $result = (new SetupCode($this->app->store))->check(Api::text($code, '/^.{0,80}$/us'), $this->app->now);
        if ($result !== 'fine') {
            return ['error' => $result];
        }
        if ($session !== null) {
            $session = $session->openProtected($this->app->now, $this->app->people());
            return ['token' => $session->token, 'seconds' => Session::LIFE];
        }
        $session = Session::start($this->app->store, 'recover', $this->app->now);
        return ['token' => $session->token, 'staff' => $this->app->get('staff')];
    }

    // --- Main switch and dates --------------------------------------------------------------------------

    /** @return array<string, mixed> */
    public function turn(mixed $on): array
    {
        $app = $this->app;
        $opening = $app->opening();
        if ($on === true) {
            if ($app->updater()->isRunning()) {
                return ['problem' => 'Finish or undo the update first.'];
            }
            if ($app->look->name === '') {
                return ['problem' => 'Enter the VA name first. The consent text needs it.'];
            }
            $problems = (new Checks($app->store))->all($app)['problems'];
            if ($problems !== []) {
                return ['problem' => $problems[0]];
            }
        }
        $opening = $opening->turn($on === true, $app->today());
        $opening->save($app->store);
        if (!$opening->on) {
            $app->queue()->clear();
        }
        return ['dates' => ['opens' => $opening->opens ?? '', 'closes' => $opening->closes ?? '']];
    }

    /** @return array<string, mixed> */
    public function dates(mixed $opens, mixed $closes): array
    {
        $opening = $this->app->opening()->dates($opens, $closes) ?? Api::refuse(400);
        $opening->save($this->app->store);
        return ['ok' => true];
    }

    // --- Settings and look -------------------------------------------------------------------------------

    /** @return array<string, mixed> */
    public function save(mixed $section, mixed $values, Session $session): array
    {
        $app = $this->app;
        if (!is_string($section) || !is_array($values)) {
            Api::refuse(400);
        }
        $protected = $session->protectedOpen($app->now) || $session->kind === 'recover';
        $refused = (new Editor($app->store, $app->config))->save($section, $values, $app->opening()->on, $protected);
        if ($refused !== null) {
            return ['error' => $refused];
        }
        $fresh = App::start();
        $answer = ['ok' => true, 'texts' => ConsolePage::texts($fresh->get('app.language'))];
        if ($fresh->people() !== $app->people() && $session->kind === 'staff') {
            // Everybody is signed out, except for the person who changed the list with a setup code.
            $session->end($app->now);
            $answer['token'] = Session::start($app->store, 'staff', $app->now, $fresh->people(), true)->token;
        }
        return $answer;
    }

    /** @return array<string, mixed> */
    public function look(#[\SensitiveParameter] array $ask): array
    {
        $app = $this->app;
        $name = Look::cleanName($ask['name'] ?? null);
        if ($name === null || $name === '' || !Look::isColour($ask['primary'] ?? null) || !Look::isColour($ask['secondary'] ?? null)) {
            return ['error' => 'wrong'];
        }
        if ($name !== $app->look->name && $app->opening()->on) {
            return ['error' => 'on'];
        }
        Look::save($app->store, $name, $ask['primary'], $ask['secondary'], $app->look->logos);
        return ['ok' => true];
    }

    /** @return array<string, mixed> */
    public function logo(mixed $area, mixed $picture): array
    {
        $app = $this->app;
        $bytes = is_string($picture) ? base64_decode($picture, true) : false;
        if (!in_array($area, ['light', 'dark'], true) || $bytes === false) {
            Api::refuse(400);
        }
        $print = Logo::save($app->store, $area, $bytes);
        if (str_starts_with($print, '!')) {
            return ['problem' => substr($print, 1)];
        }
        Look::save($app->store, $app->look->name, $app->look->primary, $app->look->secondary, [$area => $print] + $app->look->logos);
        return ['address' => "../api/asset.php?logo=$area&v=$print"];
    }

    /** What the picture for links has to show, if the saved one is out of date. The browser of a staff member draws it. @return array<string, mixed> */
    public function link(): array
    {
        return ['wanted' => (new LinkPicture($this->app))->wanted()];
    }

    /** @return array<string, mixed> */
    public function linkPicture(mixed $key, mixed $picture): array
    {
        $bytes = is_string($picture) ? base64_decode($picture, true) : false;
        return ['ok' => is_string($key) && is_string($bytes) && (new LinkPicture($this->app))->save($key, $bytes)];
    }

    // --- Updates -------------------------------------------------------------------------------------------

    /** @return array<string, mixed> */
    public function checkVersion(): array
    {
        if ($this->app->get('app.updates')) {
            Api::allowTime(60);
            $this->app->updater()->check();
        }
        return ['version' => $this->app->updater()->status($this->app->get('app.updates'))];
    }

    /** Installing and going back are the same, except for the version. @return array<string, mixed> */
    public function update(mixed $version, mixed $confirmed): array
    {
        if ($confirmed !== true || !is_string($version) || !$this->app->get('app.updates')) {
            Api::refuse(400);
        }
        if ($this->app->opening()->on) {
            return ['error' => 'on'];
        }
        return $this->app->updater()->start($version, (new Checks($this->app->store))->all($this->app)['problems']) ? ['ok' => true] : ['error' => 'changed'];
    }

    /** @return array<string, mixed> */
    public function updateStep(mixed $works): array
    {
        if ($this->app->opening()->on) {
            return ['error' => 'on'];
        }
        Api::allowTime(150);
        // A closed page must not stop a step halfway.
        ignore_user_abort(true);
        return $this->app->updater()->step($works === true, $works === true ? (new Checks($this->app->store))->all($this->app)['problems'] : []);
    }

    /** @return array<string, mixed> */
    public function undoUpdate(): array
    {
        ignore_user_abort(true);
        return $this->app->updater()->undo();
    }

    // --- Airline data -------------------------------------------------------------------------------------

    /** @return array<string, mixed> */
    public function secret(mixed $client, #[\SensitiveParameter] mixed $secret): array
    {
        if ($this->app->secret()->inFile()) {
            return ['error' => 'file'];
        }
        [$client, $secret] = self::credentials($client, $secret);
        $this->app->secret()->save($client, $secret, $this->app->today());
        return ['saved' => $this->app->today()];
    }

    /** @return array<string, mixed> */
    public function testSecret(mixed $client, #[\SensitiveParameter] mixed $secret): array
    {
        $pair = $secret === null ? $this->app->secret()->reveal() : self::credentials($client, $secret);
        $pair ?? Api::refuse(400);
        return ['result' => Download::test(Download::client($this->http, $this->report(...)), ...$pair)];
    }

    /** @return array<string, mixed> */
    public function download(): array
    {
        $app = $this->app;
        $pair = $app->secret()->reveal() ?? Api::refuse(400);
        Api::allowTime(90);
        try {
            $answer = (new Download($app->store, $app->get('vamsys.rate_reserve'), $this->pictures))->step(Download::client($this->http, $this->report(...)), ...[...$pair, $app->today(), $app->year()]);
        } catch (Failure $failure) {
            return ['airline' => ['state' => $failure->reason === 'refused' ? 'refused' : 'silent'] + $app->airline()];
        }
        if (!$answer['done']) {
            return $answer;
        }
        // If the totals are still missing, the secret is needed once more, so don't offer to remove it.
        $airline = $app->airline();
        return $answer + ['activityList' => ActivitiesFile::forConsole($app->store, $app->year()), 'airline' => ['state' => $airline['state'] === 'figures' ? 'figures' : ($app->secret()->inFile() ? null : 'done')] + $airline];
    }

    // --- Check of the vAMSYS API ----------------------------------------------------------------------------

    /** Pilots need the requests while Debrief is on. @return array<string, mixed> */
    public function checkAirline(): array
    {
        $app = $this->app;
        if ($app->opening()->on) {
            return ['state' => 'on'];
        }
        $pair = $app->secret()->reveal();
        if ($pair === null) {
            return ['state' => 'no_secret'];
        }
        Api::allowTime(90);
        return (new ApiCheck($app->store, $app->today(), $app->year()))->operations(Download::client($this->http, $this->report(...)), ...$pair);
    }

    /** @return array<string, mixed> */
    public function checkTicket(): array
    {
        return $this->app->opening()->on ? ['error' => 'on'] : $this->ticket('check', 'identity:basic flights:read activities:read pilot:read');
    }

    /** With the staff member's own login. Nothing of it is saved, and only the form of their data is in the answer. @return array<string, mixed> */
    public function checkOwn(#[\SensitiveParameter] array $ask): array
    {
        $app = $this->app;
        $code = Api::text($ask['code'] ?? null, '/^[\x21-\x7e]{1,4096}$/');
        $verifier = Api::text($ask['verifier'] ?? null, '/^[A-Za-z0-9\-._~]{43,128}$/');
        if (!(new Logins($app->store))->accept($ask['ticket'] ?? null, 'check', $app->now)) {
            return ['state' => 'refused'];
        }
        if ($app->opening()->on) {
            return ['state' => 'on'];
        }
        Api::allowTime(90);
        $client = Download::client($this->http, $this->report(...));
        $api = new PilotApi($client);
        try {
            $api->signIn($app->get('vamsys.pilot_client_id'), $app->get('vamsys.redirect_uri'), $code, $verifier);
        } catch (Failure $failure) {
            return ['state' => $failure->reason === 'busy' ? 'silent' : 'refused'];
        }
        return (new ApiCheck($app->store, $app->today(), $app->year()))->pilot($client, $api, $app->get('staff'));
    }

    /** @return array{int, string} */
    private static function credentials(mixed $client, #[\SensitiveParameter] mixed $secret): array
    {
        $client = is_string($client) && ctype_digit($client) ? (int) $client : $client;
        if (!is_int($client) || $client < 1) {
            Api::refuse(400);
        }
        return [$client, Api::text($secret, '/^[\x21-\x7e]{1,500}$/')];
    }

    private function report(int $left): void
    {
        try {
            $this->app->queue()->report($left, time());
        } catch (\RuntimeException) {
            // Without a writable file there is no queue.
        }
    }
}
