<?php

declare(strict_types=1);

// Optional: downloads the names of airports and aircraft from the command line, for example once a
// week by cron: php bin/names.php
// The secret must then stay on the server. Everything else can be done in the staff console.

PHP_SAPI === 'cli' || exit;

use Debrief\Names\{Download, NamesFile};
use Debrief\Vamsys\{CurlHttp, CurlPictures, Failure};
use Debrief\Web\App;

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__) . '/src/bootstrap.php';

$app = App::start();
$pair = $app->state === 'ready' ? $app->secret()->reveal() : null;
if ($pair === null) {
    fwrite(STDERR, $app->state === 'ready' ? "There is no secret for the download. Add one in the staff console.\n" : "Debrief isn't set up yet.\n");
    exit(1);
}
$report = static function (int $left) use ($app): void {
    $app->queue()->report($left, time());
};
$download = new Download($app->store, $app->get('vamsys.rate_reserve'), new CurlPictures());
try {
    for ($step = 0; $step < 1000; $step++) {
        $answer = $download->step(Download::client(new CurlHttp(), $report), $pair[0], $pair[1], $app->today(), $app->year());
        if ($answer['done']) {
            $status = NamesFile::status($app->store);
            echo "Done: $status[airports] airports and $status[aircraft] aircraft.\n";
            exit(0);
        }
        sleep($answer['wait']);
    }
} catch (Failure $failure) {
    fwrite(STDERR, $failure->reason === 'refused' ? "vAMSYS refused the secret. The old names stay.\n" : "vAMSYS didn't answer. The old names stay. Run this again to continue.\n");
}
exit(1);
