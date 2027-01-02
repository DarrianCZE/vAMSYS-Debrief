<?php

declare(strict_types=1);

// The page for pilots. Both logins, of pilots and of staff, also come back here, because vAMSYS
// sends everybody to the one registered address.

use Debrief\Consent\ConsentText;
use Debrief\Demo\DemoPilots;
use Debrief\Look\LinkPicture;
use Debrief\Slides\Registry;
use Debrief\Text\Texts;
use Debrief\Web\{Address, App, Page, PilotPage, Setup};

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__) . '/src/bootstrap.php';

Page::headers();
$setup = Setup::read(isset($_GET['demo']));

if (!$setup->demo) {
    $app = App::start();
    // A login that comes back. The browser decides whose it is, and staff may always come in, also during the setup.
    $returning = isset($_GET['state']) && (isset($_GET['code']) || isset($_GET['error']));
    if ($app->state === 'fresh' && !$returning) {
        header('Location: setup/', true, 302);
        exit;
    }
    if ($app->state === 'ready' && !$returning) {
        Address::leadToReal((string) $app->get('vamsys.redirect_uri'), '');
    }
    $phase = $app->phase();
    if ($app->state === 'broken') {
        // Pilots see the closed screen. What is wrong is explained to staff only.
        http_response_code(503);
    }
    $broken = $app->state !== 'ready';
    $data = ($broken ? ['year' => $app->year(), 'language' => 'en', 'texts' => Texts::load('en')->all(), 'distance' => 'nm', 'weight' => 'kg', 'va' => $app->look->forBrowser('')] : PilotPage::data($app))
        + ['phase' => $phase, 'opens' => $broken ? null : $app->opening()->opens]
        + ($phase === 'open' ? PilotPage::consent($app) : []);
    $title = Page::title($broken ? 'Debrief' : $app->get('app.title'), $data['year'], $app->look->name);
    $styles = ['base', 'stage', 'save', ...($returning ? ['ui', 'setup-page', 'console'] : [])];
    Page::render($title, $data['language'], '', $styles, 'start', $data, '<div class="app" id="app"></div>', $broken || $returning ? [] : (new LinkPicture($app))->tags(), covered: true);
    exit;
}

$settings = $setup->settings;
$texts = Texts::load($settings['app']['language'], $settings['texts']);
$consent = ConsentText::build($texts, Registry::standard()->needs($settings['slides']), DemoPilots::VA, $setup->year, $settings['va']['privacy_url']);
$data = [
    'demo' => true,
    'year' => $setup->year,
    'language' => $settings['app']['language'],
    'texts' => $texts->all(),
    'distance' => $settings['app']['distance'],
    'weight' => $settings['app']['weight'],
    'va' => ['name' => DemoPilots::VA, 'primary' => Setup::NEUTRAL[0], 'secondary' => Setup::NEUTRAL[1]],
    'consent' => ['heading' => $consent->heading, 'paragraphs' => $consent->paragraphs, 'privacyUrl' => $consent->privacyUrl],
    'button' => $settings['button'],
    'pilots' => array_map(static fn (array $p): string => "$p[0] – $p[1]", DemoPilots::PILOTS) + array_map(static fn (string $rule): string => 'Title: ' . $texts->get("title.$rule"), DemoPilots::forTitles()),
];
$title = Page::title($settings['app']['title'] ?: $texts->get('consent.heading', ['year' => $setup->year]), $setup->year, DemoPilots::VA);
Page::render($title, $settings['app']['language'], '', ['base', 'stage', 'save', 'demo'], 'demo', $data, '<div class="app" id="app"></div>', covered: true);
