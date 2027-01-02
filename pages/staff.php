<?php

declare(strict_types=1);

// The staff console. With ?demo it is only a preview with made-up data. Without a session, this
// page shows nothing but the login.

use Debrief\Demo\DemoPilots;
use Debrief\Web\{Address, App, ConsolePage, Page, Session, Setup};

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__) . '/src/bootstrap.php';

Page::headers();
$setup = Setup::read(isset($_GET['demo']));
$styles = ['base', 'stage', 'save', 'ui', 'setup-page', 'console'];
if (!$setup->demo) {
    $app = App::start();
    if ($app->state === 'fresh') {
        header('Location: ../setup/', true, 302);
        exit;
    }
    if ($app->state === 'broken') {
        // Nobody can log in with broken settings, so the page says what is wrong, but never with a value.
        http_response_code(503);
        $errors = implode('', array_map(static fn (string $error): string => '<li>' . Page::e($error) . '</li>', $app->config->errors()));
        $body = $app->config->errors() === [] || $app->damaged
            ? '<h1>The settings can’t be read</h1><p>Pilots see the closed screen. Restore the folder <code>var</code> from your host’s latest backup, then reload this page.</p>'
            : "<h1>The settings need a correction</h1><p>Please correct this in <code>custom/config.php</code>:</p><ul>$errors</ul>";
        Page::render('Debrief', 'en', '../', ['base', 'setup'], 'setup', [], "<main class=\"setup\">$body</main>");
        exit;
    }
    Address::leadToReal((string) $app->get('vamsys.redirect_uri'), 'staff/');
    $session = Session::current($app->store, 'staff', $app->now, $app->people());
    $data = $session === null ? ConsolePage::outside($app) : ConsolePage::inside($app, $session);
    Page::render('Staff console', 'en', '../', $styles, 'console-live', $data, '<div id="app"></div>');
    exit;
}
$open = $setup->year + 1;
$settings = array_replace_recursive($setup->settings, ['vamsys' => ['pilot_client_id' => 42, 'redirect_uri' => 'https://debrief.example.com/']]);
$settings['staff'] = [1001, 1008, 1015, 1022];
Page::render('Staff console', 'en', '../', [...$styles, 'demo'], 'console-demo', [
    'year' => $setup->year,
    'va' => DemoPilots::VA,
    'today' => "$open-01-05",
    'dates' => ['opens' => "$open-01-05", 'closes' => "$open-01-31"],
    'on' => false,
    'waiting' => 0,
    'security' => 'fine',
    'airline' => ['airports' => 214, 'aircraft' => 63, 'downloaded' => "{$setup->year}-12-28", 'state' => null, 'progress' => null, 'revoke' => false],
    'secret' => ['saved' => "$open-01-05", 'client' => 57],
] + ConsolePage::settings($settings, [], $setup->year), '<div id="app"></div>');
