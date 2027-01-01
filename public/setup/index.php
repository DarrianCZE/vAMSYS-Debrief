<?php

declare(strict_types=1);

// Phase 2: only the look of the setup, with made-up data. The setup code, the checks and saving
// come in phase 3; until then nothing here can read or change anything on the server.

use Debrief\Web\{Page, Setup};

require dirname(__DIR__, 2) . '/src/bootstrap.php';

Page::headers();
$setup = Setup::read(isset($_GET['demo']));
if (!$setup->demo) {
    http_response_code(404);
    Page::render('Debrief', 'en', '../assets', ['base', 'setup'], 'setup', [], '<main class="setup"><h1>The setup page isn’t ready yet</h1><p>For now, it can only be seen in demo mode.</p></main>');
    exit;
}
Page::render('Debrief setup', 'en', '../assets', ['base', 'stage', 'ui', 'setup-page', 'demo'], 'setup-demo', [
    'neutral' => Setup::NEUTRAL,
    'year' => $setup->year,
    'today' => ($setup->year + 1) . '-01-05',
    'texts' => \Debrief\Text\Texts::load('en')->all(),
], '<div id="app"></div>');
