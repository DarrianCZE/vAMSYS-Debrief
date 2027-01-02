<?php

declare(strict_types=1);

// For the owner only: what do the airline's totals of vAMSYS really contain?
//
//   php tools/airline-check.php 2026 2026-03-14
//
// The year, and a day on which you know every flight of the airline. It asks for a client ID and its
// secret, sends at most 8 requests, shows only figures of the whole airline, and saves nothing.
// It calls the real vAMSYS, so agents never run it. It isn't part of a release.

use Debrief\Names\Download;
use Debrief\Tools\{AirlineCheck, Terminal};
use Debrief\Vamsys\CurlHttp;

PHP_SAPI === 'cli' || exit;
require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/AirlineCheck.php';
require __DIR__ . '/Terminal.php';

$stop = static function (string $why): never {
    fwrite(STDERR, "$why\n");
    exit(1);
};
$year = $argv[1] ?? (string) ((int) gmdate('Y') - 1);
$day = $argv[2] ?? null;
preg_match('/^20\d\d$/D', $year) === 1 || $stop('The year must look like 2026.');
$day === null || (preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D', $day, $m) === 1 && checkdate((int) $m[2], (int) $m[3], (int) $m[1])) || $stop('The day must look like 2026-03-14.');
Terminal::isPerson() || $stop('Run this yourself in a terminal window, because it asks for a secret.');

[$id, $secret] = Terminal::askClient() ?? $stop('The client ID is a number, and the secret can\'t be empty.');

// On Windows, PHP often has no certificates of its own. Those of Windows are checked just as strictly.
$client = Download::client(new CurlHttp(windowsStore: PHP_OS_FAMILY === 'Windows'), static function (): void {});
echo "\n", implode("\n", AirlineCheck::run($client, $id, $secret, (int) $year, $day)), "\n";
