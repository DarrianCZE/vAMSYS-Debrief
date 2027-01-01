<?php

declare(strict_types=1);

use Debrief\Consent\ConsentText;
use Debrief\Demo\DemoPilots;
use Debrief\Slides\Registry;
use Debrief\Text\Texts;
use Debrief\Web\{Page, Setup};

require dirname(__DIR__) . '/src/bootstrap.php';

Page::headers();
$setup = Setup::read(isset($_GET['demo']));
$e = Page::e(...);

// Mistakes in the settings are shown, but never the values.
if (!$setup->demo && ($setup->config === null || $setup->config->errors() !== [])) {
    http_response_code(503);
    $errors = $setup->config?->errors();
    $body = '<main class="setup"><h1>' . ($errors === null ? 'Debrief isn\'t set up yet' : 'The settings need a correction') . '</h1>';
    if ($errors === null) {
        $body .= '<p>The setup page is still being built. Until then, you can look at it, at the staff console and at the demo, all with made-up data.</p>'
            . '<p class="setup-links"><a class="button" href="setup/?demo">Preview the setup</a>'
            . '<a class="button is-outline" href="?demo">Look at the demo</a>'
            . '<a class="button is-outline" href="staff/?demo">Preview the staff console</a></p>';
    } else {
        $body .= '<p>Please correct this in <code>custom/config.php</code>:</p><ul>';
        foreach ($errors as $error) {
            $body .= "<li>{$e($error)}</li>";
        }
        $body .= '</ul>';
    }
    Page::render('Debrief', 'en', 'assets', ['base', 'setup'], 'setup', [], $body . '</main>');
    exit;
}

$settings = $setup->settings;
$texts = Texts::load($settings['app']['language'], $settings['texts']);
$data = [
    'demo' => $setup->demo,
    'year' => $setup->year,
    'language' => $settings['app']['language'],
    'texts' => $texts->all(),
    'distance' => $settings['app']['distance'],
    'weight' => $settings['app']['weight'],
    'va' => [
        'name' => $setup->demo ? DemoPilots::VA : '',
        'website' => $settings['va']['website'],
        'primary' => Setup::NEUTRAL[0],
        'secondary' => Setup::NEUTRAL[1],
    ],
];
if ($setup->demo) {
    $consent = ConsentText::build($texts, Registry::standard()->needs($settings['slides']), DemoPilots::VA, $setup->year, $settings['va']['privacy_url']);
    $data['consent'] = ['heading' => $consent->heading, 'paragraphs' => $consent->paragraphs, 'privacyUrl' => $consent->privacyUrl];
    $data['button'] = $settings['button'];
    $data['pilots'] = array_map(static fn (array $p): string => "$p[0] – $p[1]", DemoPilots::PILOTS);
}
$title = $texts->get('consent.heading', ['year' => $setup->year]);
$title = strtr($settings['app']['title'], ['{year}' => (string) $setup->year]) ?: $title;
Page::render($title, $settings['app']['language'], 'assets', ['base', 'stage', 'save', ...($setup->demo ? ['demo'] : [])], $setup->demo ? 'demo' : 'closed', $data, '<div class="app" id="app"></div>');
