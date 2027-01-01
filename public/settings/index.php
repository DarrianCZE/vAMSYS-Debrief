<?php

declare(strict_types=1);

// The settings page. Everything happens in the browser: the page gets only defaults and
// made-up data, never the settings of this installation, and may not connect anywhere.

use Debrief\Config\{Config, Defaults};
use Debrief\Demo\{DemoPilots, DemoStory};
use Debrief\Slides\Registry;
use Debrief\Text\Texts;
use Debrief\Web\{Calendar, Page, Setup};

require dirname(__DIR__, 2) . '/src/bootstrap.php';

Page::headers(mayConnect: false);

$config = Config::load(DEBRIEF_ROOT . '/custom/config.php');
if ($config?->values['app']['settings_page'] === false) {
    http_response_code(404);
    Page::render('Debrief', 'en', '../assets', ['base', 'setup'], 'setup', [], '<main class="setup"><h1>This page is switched off</h1><p>Set <code>settings_page</code> to <code>true</code> in <code>custom/config.php</code> to use it.</p></main>');
    exit;
}

$year = Calendar::yearShown(new DateTimeImmutable(), 'UTC');
$order = ['welcome', 'flights', 'distance', 'passengers', 'cargo', 'airports', 'map', 'guess', 'aircraft', 'activities', 'networks',
    'badges', 'month', 'records', 'longest', 'landing', 'title', 'thanks', 'summary'];
$demo = Config::fromArray(DemoPilots::settings() + ['slides' => $order])->values;
Page::render('Debrief settings', 'en', '../assets', ['base', 'stage', 'save', 'settings'], 'settings', [
    'defaults' => ['texts' => new stdClass()] + Defaults::all(),
    'limits' => Config::TITLE_LIMITS,
    'timezones' => DateTimeZone::listIdentifiers(),
    'texts' => Texts::load('en')->all(),
    'order' => $order,
    'story' => DemoStory::build('alex', $year, $demo, Registry::standard()),
    'example' => array_intersect_key($demo, ['activities' => 1, 'thanks' => 1, 'button' => 1]),
    'va' => ['name' => DemoPilots::VA, 'website' => '', 'primary' => Setup::NEUTRAL[0], 'secondary' => Setup::NEUTRAL[1]],
], '<div id="app"></div>');
