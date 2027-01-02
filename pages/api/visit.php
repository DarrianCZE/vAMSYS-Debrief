<?php

declare(strict_types=1);

// One visit: gets the code from the login and answers with finished slides. Every line of the
// answer is JSON, so that the browser can show real progress. Nothing is saved.

use Debrief\Vamsys\{CurlHttp, Failure};
use Debrief\Visit\{Loader, Visit};
use Debrief\Web\{Api, App, Opening, Page};

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__, 2) . '/src/bootstrap.php';

$app = App::start();
$ask = Api::question($app->origin(), 8192);
$app->state === 'ready' || Api::refuse(403);
$ticket = Api::text($ask['ticket'] ?? null, '/^[0-9a-f]{40}$/');
$code = Api::text($ask['code'] ?? null, '/^[\x21-\x7e]{1,4096}$/');
$verifier = Api::text($ask['verifier'] ?? null, '/^[A-Za-z0-9\-._~]{43,128}$/');
$zone = Api::text($ask['zone'] ?? '', '~^[A-Za-z0-9_+\-/]{0,64}$~');
$version = Api::text($ask['consent'] ?? null, '/^[0-9a-f]{64}$/');
unset($ask);

$queue = $app->queue();
// Without the current consent, nothing is loaded. This comes before everything else.
if (!hash_equals($app->consent()->version, $version) && !($queue->isTest($ticket) && hash_equals($app->consent(staff: true)->version, $version))) {
    Api::answer(['error' => 'consent']);
}
try {
    $kind = $queue->begin($ticket, $app->now);
} catch (RuntimeException) {
    $kind = 'pilot'; // no queue, see queue.php
}
// Turning Debrief off empties the queue, so the place is gone, too. Then there is nothing to come back to.
$kind !== null || Api::answer(['error' => $app->phase() === 'open' ? 'expired' : 'stopped']);
$test = $kind === 'test';
if (!$test && ($app->phase() !== 'open' || !hash_equals($app->consent()->version, $version))) {
    $queue->leave($ticket, $app->now);
    Api::answer(['error' => 'stopped']);
}

// The visit must be tidied up even if the pilot closes the page.
ignore_user_abort(true);
Api::allowTime(Loader::SECONDS + 30);
header('Content-Type: application/x-ndjson; charset=utf-8');
header('X-Accel-Buffering: no');
while (ob_get_level() > 0) {
    ob_end_clean();
}
$say = static function (array $line): void {
    // Some servers hold back short answers. Spaces at the end of a line don't matter in JSON.
    echo str_pad(Page::json($line), 2048), "\n";
    flush();
};
$leave = static function () use ($queue, $ticket): void {
    try {
        $queue->leave($ticket, time());
    } catch (RuntimeException) {
        // It expires by itself.
    }
};
register_shutdown_function($leave);

try {
    $stop = static function () use ($app, $test): ?string {
        // Only after sending something does PHP notice that nobody is listening.
        echo "\n";
        flush();
        return match (true) {
            connection_aborted() === 1 => 'left',
            !$test && !Opening::read($app->store)->on => 'stopped',
            default => null,
        };
    };
    $say(['step' => 0]);
    $story = (new Visit($app, new CurlHttp()))->run($code, $verifier, $zone, $test, $stop, static fn (int $step) => $say(['step' => $step]));
    // The place is free as soon as the slides are made. Looking at them needs none.
    $leave();
    $say(['story' => $story]);
} catch (Failure $failure) {
    // "client" is for the VA, not for the pilot, so it looks like any other mistake.
    $say(['error' => in_array($failure->reason, ['busy', 'expired', 'stopped', 'too_many', 'no_pilot', 'banned', 'not_staff'], true) ? $failure->reason : 'error']);
} catch (Throwable $problem) {
    error_log('Debrief: ' . $problem::class . ' in ' . basename($problem->getFile()) . ':' . $problem->getLine());
    $say(['error' => 'error']);
}
