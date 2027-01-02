<?php

declare(strict_types=1);

// For the owner only: has vAMSYS changed the Operations API, and what does it send about activities?
//
//   php tools/api-check.php 2026
//
// The year is the one Debrief shows. It asks for a client ID and its secret, sends about 15 requests
// and writes a report without names, IDs or secrets to var/api-check.txt, which isn't published.
// It calls the real vAMSYS, so agents never run it. It isn't part of a release.

use Debrief\Check\ApiCheck;
use Debrief\Names\Download;
use Debrief\Store\Store;
use Debrief\Tools\Terminal;
use Debrief\Vamsys\CurlHttp;

PHP_SAPI === 'cli' || exit;
require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/Terminal.php';

$stop = static function (string $why): never {
    fwrite(STDERR, "$why\n");
    exit(1);
};
$year = $argv[1] ?? (string) ((int) gmdate('Y') - 1);
preg_match('/^20\d\d$/D', $year) === 1 || $stop('The year must look like 2026.');
Terminal::isPerson() || $stop('Run this yourself in a terminal window, because it asks for a secret.');
[$id, $secret] = Terminal::askClient() ?? $stop('The client ID is a number, and the secret can\'t be empty.');

// On Windows, PHP often has no certificates of its own. Those of Windows are checked just as strictly.
$client = Download::client(new CurlHttp(windowsStore: PHP_OS_FAMILY === 'Windows'), static function (): void {});
$answer = (new ApiCheck(Store::standard(), gmdate('Y-m-d'), (int) $year))->operations($client, $id, $secret);
$file = DEBRIEF_ROOT . '/var/api-check.txt';
file_put_contents($file, $answer['report']);
echo "\n", ['fine' => 'Everything is fine.', 'changed' => 'Something has changed.', 'problem' => 'There are problems.', 'refused' => 'vAMSYS refused the client.', 'silent' => 'vAMSYS didn\'t answer.'][$answer['state']], "\nThe report is in $file\n";
