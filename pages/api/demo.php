<?php

declare(strict_types=1);

// The story of a made-up pilot. Only works in demo mode and never uses real data.

use Debrief\Demo\DemoStory;
use Debrief\Slides\{Order, Registry};
use Debrief\Web\{Page, Setup};

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__, 2) . '/src/bootstrap.php';

Page::headers();
header('Content-Type: application/json; charset=utf-8');

$setup = Setup::read(demoRequested: true);
$pilot = $_GET['pilot'] ?? '';
$registry = Registry::standard(demo: true);
$settings = $setup->settings;
if (isset($_GET['all'])) {
    $settings['slides'] = Order::complete($settings['slides'], $settings['slide_order'], $registry->ids());
}
$story = $setup->demo && is_string($pilot) ? DemoStory::build($pilot, $setup->year, $settings, $registry) : null;
if ($story === null) {
    http_response_code(404);
    echo '{}';
    exit;
}
echo Page::json($story);
