<?php

declare(strict_types=1);

// The setup. Works only until it is finished, and nothing but the first checks without the setup code.

use Debrief\Setup\{Checks, SetupActions, SetupCode};
use Debrief\Web\{Address, Api, App, Session, StaffActions};

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__, 2) . '/src/bootstrap.php';

$app = App::start();
$ask = Api::question(Address::origin(), 1600000);
$app->state === 'fresh' || Api::refuse(403);
$checks = new Checks($app->store);
$do = new SetupActions($app);
$staff = new StaffActions($app);
$action = $ask['action'] ?? null;

$blocked = SetupActions::blocked($app);
if ($blocked !== null) {
    Api::answer(['blocked' => $blocked]);
}
$session = Session::current($app->store, 'setup', $app->now);
$valid = $session !== null && is_string($ask['token'] ?? null) && hash_equals($session->token, $ask['token']);
// The code is written only after private files were found to be closed. The setup itself believes only the person with the code.
$found = match ($action) {
    'blocked' => $checks->privateFiles($app->now, $valid),
    'blocked-seen' => ['result' => $checks->browserSaw(is_string($ask['id'] ?? null) ? $ask['id'] : '', is_string($ask['text'] ?? null) ? $ask['text'] : '', $app->now, $valid)],
    default => null,
};
if ($found !== null) {
    if ($found['result'] === 'fine') {
        (new SetupCode($app->store))->prepare($app->now);
    }
    Api::answer($found['result'] === 'ask' ? ['ask' => $found['addresses'], 'id' => $found['id']] : ['blocked' => $found['result'] === 'open' ? 'private' : null]);
}
if ($action === 'code') {
    Api::answer($do->start($ask['code'] ?? null));
}
if (!$valid) {
    Api::refuse(401, 'ended');
}
Api::answer(match ($action) {
    'checks' => ['rows' => $checks->server($app->now)],
    'save' => $do->save($ask['step'] ?? null, is_array($ask['values'] ?? null) ? $ask['values'] : []),
    'ticket' => $app->get('vamsys.pilot_client_id') === null ? Api::refuse(400) : $staff->ticket('setup'),
    'login' => $do->login($ask),
    'login-failed' => (static function () use ($app): array {
        // vAMSYS sent the owner back without a code: they didn't give access.
        $app->store->write('setup', ['login' => 'refused'] + ($app->store->read('setup') ?? []));
        return ['ok' => true];
    })(),
    'secret' => $staff->secret($ask['client'] ?? null, $ask['secret'] ?? null),
    'test-secret' => $staff->testSecret($ask['client'] ?? null, $ask['secret'] ?? null),
    'remove-secret' => (static function () use ($app): array {
        $app->store->delete('secret');
        return ['ok' => true];
    })(),
    'logo' => $staff->logo($ask['area'] ?? null, $ask['picture'] ?? null),
    'finish' => $do->finish($checks),
    default => Api::refuse(400),
});
