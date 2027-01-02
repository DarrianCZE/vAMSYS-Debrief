<?php

declare(strict_types=1);

// The staff console. Every action needs a session, its request token, and our own page as the origin.

use Debrief\Setup\Checks;
use Debrief\Web\{Api, App, Session, StaffActions};

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__, 2) . '/src/bootstrap.php';

$app = App::start();
$ask = Api::question($app->origin(), 1600000);
$app->state === 'ready' || Api::refuse(403);
$do = new StaffActions($app);
$checks = new Checks($app->store, own: $app->origin());
$action = $ask['action'] ?? null;

// Before the login
match ($action) {
    'ticket' => Api::answer($do->ticket('staff')),
    'login' => Api::answer($do->login($ask)),
    default => null,
};
$session = Session::current($app->store, 'staff', $app->now, $app->people());
$valid = $session !== null && is_string($ask['token'] ?? null) && hash_equals($session->token, $ask['token']);

// The way in for the owner, and the protected settings. Without a login, the code opens only the staff list, and
// what the check of private files finds out counts for nothing but the code.
if ($action === 'private-files') {
    Api::answer($checks->privateFiles($app->now, $valid));
}
if ($action === 'private-files-seen') {
    Api::answer(['result' => $checks->browserSaw(is_string($ask['id'] ?? null) ? $ask['id'] : '', is_string($ask['text'] ?? null) ? $ask['text'] : '', $app->now, $valid)]);
}
if ($action === 'prepare-code') {
    Api::answer($do->prepareCode($valid));
}
if ($action === 'code') {
    Api::answer($do->code($ask['code'] ?? null, $valid ? $session : null));
}
if ($action === 'save-staff') {
    $owner = Session::current($app->store, 'recover', $app->now);
    if ($owner === null || !is_string($ask['token'] ?? null) || !hash_equals($owner->token, $ask['token'])) {
        Api::refuse(401, 'ended');
    }
    $answer = $do->save('staff', ['staff' => $ask['staff'] ?? null], $owner);
    if (isset($answer['ok'])) {
        $owner->end($app->now);
    }
    Api::answer($answer);
}
if (!$valid) {
    Api::refuse(401, 'ended');
}
Api::answer(match ($action) {
    'turn' => $do->turn($ask['on'] ?? null),
    'dates' => $do->dates($ask['opens'] ?? null, $ask['closes'] ?? null),
    'save' => $do->save($ask['section'] ?? null, $ask['values'] ?? null, $session),
    'look' => $do->look($ask),
    'logo' => $do->logo($ask['area'] ?? null, $ask['picture'] ?? null),
    'link' => $do->link(),
    'link-picture' => $do->linkPicture($ask['key'] ?? null, $ask['picture'] ?? null),
    'check-airline' => $do->checkAirline(),
    'check-ticket' => $do->checkTicket(),
    'check-own' => $do->checkOwn($ask),
    'check' => $checks->all($app),
    'secret' => $do->secret($ask['client'] ?? null, $ask['secret'] ?? null),
    'test-secret' => $do->testSecret($ask['client'] ?? null, $ask['secret'] ?? null),
    'remove-secret' => (static function () use ($app): array {
        $app->secret()->remove();
        return ['ok' => true];
    })(),
    'download' => $do->download(),
    'check-version' => $do->checkVersion(),
    'update' => $do->update($ask['version'] ?? null, $ask['confirmed'] ?? null),
    // While an update is tested, the browser of an older or newer version may ask for these two. Never change them.
    'update-step' => $do->updateStep($ask['works'] ?? null),
    'update-undo' => $do->undoUpdate(),
    'test-ticket' => $do->ticket('test'),
    'sign-out' => (static function () use ($session, $app): array {
        $session->end($app->now);
        return ['ok' => true];
    })(),
    default => Api::refuse(400),
});
