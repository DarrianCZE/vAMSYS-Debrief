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
use Debrief\Tools\AirlineCheck;
use Debrief\Vamsys\CurlHttp;

PHP_SAPI === 'cli' || exit;
require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/AirlineCheck.php';

$stop = static function (string $why): never {
    fwrite(STDERR, "$why\n");
    exit(1);
};
$year = $argv[1] ?? (string) ((int) gmdate('Y') - 1);
$day = $argv[2] ?? null;
preg_match('/^20\d\d$/D', $year) === 1 || $stop('The year must look like 2026.');
$day === null || (preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D', $day, $m) === 1 && checkdate((int) $m[2], (int) $m[3], (int) $m[1])) || $stop('The day must look like 2026-03-14.');
// The secret is typed by a person. Never through a pipe, where it could end up in a log.
stream_isatty(STDIN) || $stop('Run this yourself in a terminal window, because it asks for a secret.');

/** Nothing is shown while typing. tools/release.php does the same, and stays apart because it handles the signing keys. */
$askSecret = static function (): string {
    echo 'Secret (nothing appears while you type or paste): ';
    if (PHP_OS_FAMILY === 'Windows') {
        $script = '$p = Read-Host -AsSecureString; $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($p); $t = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b); [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b); "<<" + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($t)) + ">>"';
        $process = proc_open(['powershell', '-NoProfile', '-Command', $script], [0 => STDIN, 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        $output = $process === false ? '' : (string) stream_get_contents($pipes[1]);
        $process === false || proc_close($process);
        echo "\n";
        return preg_match('~<<([A-Za-z0-9+/=]*)>>~', $output, $m) === 1 ? (string) base64_decode($m[1]) : '';
    }
    shell_exec('stty -echo 2>/dev/null');
    $secret = (string) fgets(STDIN);
    shell_exec('stty echo 2>/dev/null');
    echo "\n";
    return $secret;
};
echo "Use the client that has only ops:read.\nClient ID: ";
$id = trim((string) fgets(STDIN));
ctype_digit($id) || $stop('The client ID is a number.');
$secret = trim($askSecret());
preg_match('/^[\x21-\x7e]{1,500}$/D', $secret) === 1 || $stop('No secret was entered.');

// On Windows, PHP often has no certificates of its own. Those of Windows are checked just as strictly.
$client = Download::client(new CurlHttp(windowsStore: PHP_OS_FAMILY === 'Windows'), static function (): void {});
echo "\n", implode("\n", AirlineCheck::run($client, (int) $id, $secret, (int) $year, $day)), "\n";
