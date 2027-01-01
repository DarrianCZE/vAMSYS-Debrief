<?php

declare(strict_types=1);

// Phase 2: only the look of the console, with made-up values. The login, the session
// and the real actions come in phase 3; until then nothing here can change anything.

use Debrief\Demo\DemoPilots;
use Debrief\Web\{Page, Setup};

require dirname(__DIR__, 2) . '/src/bootstrap.php';

Page::headers();
$setup = Setup::read(isset($_GET['demo']));
if (!$setup->demo) {
    http_response_code(404);
    Page::render('Debrief', 'en', '../assets', ['base', 'setup'], 'setup', [], '<main class="setup"><h1>The staff console isn’t ready yet</h1><p>For now, it can only be seen in demo mode.</p></main>');
    exit;
}
$open = $setup->year + 1;
Page::render('Staff console', 'en', '../assets', ['base', 'stage', 'console'], 'console', [
    'year' => $setup->year,
    'va' => ['name' => DemoPilots::VA, 'primary' => '#00594f', 'secondary' => '#ffc72c'],
    'today' => "$open-01-12",
    'opens' => "$open-01-05",
    'closes' => "$open-01-31",
    'airline' => ['airports' => 214, 'aircraft' => 63, 'downloaded' => "{$setup->year}-12-28"],
    'queue' => 4,
], '<div id="app"></div>');
