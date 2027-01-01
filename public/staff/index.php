<?php

declare(strict_types=1);

// Phase 2: only the look of the console, with made-up values. The login, the session
// and the real actions come in phase 3; until then nothing here can change anything.

use Debrief\Config\Defaults;
use Debrief\Demo\{DemoPilots, DemoStory};
use Debrief\Slides\{Order, Registry};
use Debrief\Text\Texts;
use Debrief\Web\{Page, Setup};

require dirname(__DIR__, 2) . '/src/bootstrap.php';

Page::headers();
$setup = Setup::read(isset($_GET['demo']));
if (!$setup->demo) {
    http_response_code(404);
    Page::render('Debrief', 'en', '../assets', ['base', 'setup'], 'setup', [], '<main class="setup"><h1>The staff console isn’t ready yet</h1><p>For now, it can only be seen in demo mode.</p></main>');
    exit;
}
$registry = Registry::standard();
$settings = $setup->settings;
$settings['slide_order'] = Order::complete($settings['slides'], $settings['slide_order'], $registry->ids());
$settings['slides'] = array_values(array_intersect($settings['slide_order'], $settings['slides']));
$settings['staff'] = [1001, 1008, 1015, 1022];
// Never the secret, in no form.
$settings['vamsys'] = ['pilot_client_id' => 42, 'redirect_uri' => 'https://debrief.example.com/', 'rate_reserve' => $settings['vamsys']['rate_reserve']];
// Older and hand-written settings may have it without the minus.
$settings['stats']['landing_above_fpm'] = -abs($settings['stats']['landing_above_fpm']);
foreach (['texts', 'activities', 'titles'] as $list) {
    $settings[$list] = $list === 'texts' ? (object) $settings[$list] : array_values($settings[$list]);
}
$languages = array_map(static fn (string $file): string => basename($file, '.php'), [...glob(DEBRIEF_ROOT . '/lang/*.php') ?: [], ...glob(DEBRIEF_ROOT . '/custom/lang/*.php') ?: []]);
$open = $setup->year + 1;
Page::render('Staff console', 'en', '../assets', ['base', 'stage', 'save', 'ui', 'setup-page', 'console', 'demo'], 'console-demo', [
    'year' => $setup->year,
    'va' => DemoPilots::VA,
    'today' => "$open-01-05",
    'dates' => ['opens' => "$open-01-05", 'closes' => "$open-01-31"],
    'on' => false,
    'waiting' => 0,
    'security' => 'fine',
    'airline' => ['airports' => 214, 'aircraft' => 63, 'downloaded' => "{$setup->year}-12-28", 'state' => null, 'progress' => null, 'revoke' => false],
    'secret' => ['saved' => "$open-01-05", 'client' => 57],
    'settings' => $settings,
    'inFile' => [],
    'texts' => Texts::load(is_string($settings['app']['language']) ? $settings['app']['language'] : 'en')->all(),
    'standardTitles' => Defaults::all()['titles'],
    'languages' => array_values(array_unique($languages)),
    'timezones' => DateTimeZone::listIdentifiers(),
    'story' => DemoStory::build('alex', $setup->year, ['slides' => $settings['slide_order']] + $setup->settings, $registry),
], '<div id="app"></div>');
