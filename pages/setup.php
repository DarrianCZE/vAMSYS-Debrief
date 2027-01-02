<?php

declare(strict_types=1);

// The setup page. With ?demo it is only a preview with made-up data.

use Debrief\Setup\SetupActions;
use Debrief\Text\Texts;
use Debrief\Web\{Address, App, Calendar, Page, Session, Setup};

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__) . '/src/bootstrap.php';

Page::headers();
$setup = Setup::read(isset($_GET['demo']));
$data = ['neutral' => Setup::NEUTRAL, 'texts' => Texts::load('en')->all()];
if ($setup->demo) {
    $data += ['year' => $setup->year, 'today' => ($setup->year + 1) . '-01-05'];
} else {
    $app = App::start();
    $session = Session::current($app->store, 'setup', $app->now);
    $data += ['year' => Calendar::yearShown(new DateTimeImmutable(), 'UTC'), 'opened' => Address::opened()];
    if ($app->state === 'fresh') {
        $data += [
            'setupOpen' => true,
            'blocked' => SetupActions::blocked($app),
            'session' => $session === null ? null : ['token' => $session->token, 'values' => SetupActions::values($app), 'login' => ($app->store->read('setup') ?? [])['login'] ?? null],
        ];
    } else {
        $data += ['closed' => $app->damaged ? 'damaged' : 'finished'];
    }
}
Page::render('Debrief setup', 'en', '../', ['base', 'stage', 'ui', 'setup-page', ...($setup->demo ? ['demo'] : [])], $setup->demo ? 'setup-demo' : 'setup-live', $data, '<div id="app"></div>');
