<?php

declare(strict_types=1);

// A place in line before the login. Uses no vAMSYS requests and knows nothing about the pilot.

use Debrief\Web\{Api, App, Logins, PilotPage};

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__, 2) . '/src/bootstrap.php';

$app = App::start();
$ask = Api::question($app->origin(), 2048);
$action = $ask['action'] ?? null;
$logins = new Logins($app->store);

if ($action === 'test') {
    // The staff member's own consent text. The ticket is used up only after they have agreed.
    $logins->accept($ask['test'] ?? null, 'test', $app->now, keep: true) || Api::refuse(403);
    Api::answer(PilotPage::consent($app, staff: true));
}
if ($action === 'join') {
    $test = isset($ask['test']);
    if ($test && !$logins->accept($ask['test'], 'test', $app->now, keep: true)) {
        Api::refuse(403);
    }
    if (!is_string($ask['consent'] ?? null) || !hash_equals($app->consent($test)->version, $ask['consent'])) {
        Api::answer(['status' => 'consent']); // the text has changed since it was shown
    }
    if ($test) {
        $logins->accept($ask['test'], 'test', $app->now) || Api::refuse(403);
    } elseif ($app->phase() !== 'open') {
        Api::answer(['status' => 'closed', 'phase' => $app->phase()]);
    }
    try {
        Api::answer($app->queue()->join($app->now, $test));
    } catch (RuntimeException) {
        // Without a writable file there is no queue, and everybody may continue.
        Api::answer(['status' => 'admitted', 'ticket' => str_repeat('0', 40), 'seconds' => 180]);
    }
}
$ticket = Api::text($ask['ticket'] ?? null, '/^[0-9a-f]{40}$/');
if ($action === 'leave') {
    $app->queue()->leave($ticket, $app->now);
    Api::answer([]);
}
if ($action === 'away') {
    $app->queue()->away($ticket, $app->now);
    Api::answer([]);
}
if ($action === 'check') {
    if ($app->phase() !== 'open' && !$app->queue()->isTest($ticket)) {
        Api::answer(['status' => 'closed', 'phase' => $app->phase()]);
    }
    Api::answer($app->queue()->check($ticket, $app->now));
}
Api::refuse(400);
