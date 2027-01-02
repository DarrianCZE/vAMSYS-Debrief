<?php

declare(strict_types=1);

// Says whether this version works here. Only answers while an update is being tested. The version
// before decides what happens next, so an older Debrief must understand this answer: never change it.

use Debrief\Web\{App, ConsolePage, Page, PilotPage};

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__, 2) . '/src/bootstrap.php';

Page::headers();
header('Content-Type: application/json; charset=utf-8');
if (!is_file(DEBRIEF_ROOT . '/app/testing.php')) {
    http_response_code(404);
    exit('{}');
}
$app = App::start();
// Builds everything that pilots and staff see, with the real settings.
$works = $app->state === 'ready' && $app->store->canWrite();
if ($works) {
    PilotPage::data($app);
    $app->consent();
    ConsolePage::settings($app->config->values, $app->config->inFile, $app->year());
}
echo Page::json(['version' => DEBRIEF_VERSION, 'works' => $works]);
