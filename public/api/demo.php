<?php

declare(strict_types=1);

// The story of a made-up pilot. Only works in demo mode and never uses real data.

use Debrief\Demo\DemoStory;
use Debrief\Slides\Registry;
use Debrief\Web\{Page, Setup};

require dirname(__DIR__, 2) . '/src/bootstrap.php';

Page::headers();
header('Content-Type: application/json; charset=utf-8');

$setup = Setup::read(demoRequested: true);
$pilot = $_GET['pilot'] ?? '';
$registry = Registry::standard();
$settings = $setup->settings;
if (isset($_GET['all'])) {
    $extra = ['passengers' => 'distance', 'cargo' => 'passengers', 'networks' => 'activities', 'badges' => 'networks'];
    foreach ($extra as $id => $after) {
        $at = array_search($after, $settings['slides'], true);
        if ($at !== false && !in_array($id, $settings['slides'], true)) {
            array_splice($settings['slides'], $at + 1, 0, [$id]);
        }
    }
}
$story = $setup->demo && is_string($pilot) ? DemoStory::build($pilot, $setup->year, $settings, $registry) : null;
if ($story === null) {
    http_response_code(404);
    echo '{}';
    exit;
}
echo Page::json($story);
