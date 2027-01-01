<?php

declare(strict_types=1);

// Runs every test: php tests/run.php
// While working on something, "php tests/run.php php" runs only the quick PHP tests.
// Uses made-up data only, never contacts vAMSYS, and never touches custom/ or var/.

PHP_SAPI === 'cli' || exit;

error_reporting(E_ALL);
set_error_handler(static function (int $level, string $text, string $file, int $line): bool {
    if ((error_reporting() & $level) === 0) {
        return false; // the code expects this with an @
    }
    throw new ErrorException($text, 0, $level, $file, $line);
});
require dirname(__DIR__) . '/src/bootstrap.php';
ini_set('display_errors', '1');

$passed = 0;
$failed = [];
$skipped = [];

function test(string $name, callable $check): void
{
    global $passed, $failed;
    try {
        $check();
        $passed++;
    } catch (Throwable $e) {
        $failed[] = $name . "\n      " . $e->getMessage() . ' (' . basename($e->getFile()) . ':' . $e->getLine() . ')';
    }
}
function same(mixed $expected, mixed $actual, string $what = ''): void
{
    if ($expected !== $actual) {
        throw new Exception(($what === '' ? '' : "$what: ") . 'expected ' . json_encode($expected) . ', got ' . json_encode($actual));
    }
}
function yes(bool $value, string $what): void
{
    if (!$value) {
        throw new Exception($what);
    }
}

/** A store in a temporary folder that is deleted at the end. */
function temporaryStore(): Debrief\Store\Store
{
    $folder = sys_get_temp_dir() . '/debrief-store-' . bin2hex(random_bytes(6));
    mkdir($folder);
    register_shutdown_function(static function () use ($folder): void {
        array_map('unlink', glob("$folder/*") ?: []);
        @rmdir($folder);
    });
    $GLOBALS['folders'][] = $folder;
    return new Debrief\Store\Store($folder);
}
/** Starts a group of JavaScript tests in the background. */
function startNode(string $pattern): array
{
    // A file instead of a pipe: a full pipe would stop the tests until somebody reads it.
    $log = (string) tempnam(sys_get_temp_dir(), 'debrief-test');
    $files = glob(__DIR__ . $pattern) ?: throw new Exception("No tests found for $pattern");
    $process = proc_open(['node', '--test', '--test-concurrency=4', '--test-reporter=tap', ...$files], [1 => ['file', $log, 'w'], 2 => ['file', $log, 'a']], $pipes, dirname(__DIR__));
    return [$process, $log];
}
function finishNode(string $label, array $run): bool
{
    [$process, $log] = $run;
    $ok = proc_close($process) === 0;
    $output = (string) file_get_contents($log);
    unlink($log);
    $count = static fn (string $name): int => preg_match("/^# $name (\\d+)/m", $output, $m) ? (int) $m[1] : 0;
    printf("%-11s %d passed, %d failed\n", $label, $count('pass'), $count('fail'));
    if (!$ok) {
        preg_match_all('/^\s*not ok .*$(?:\n(?!\s*(?:ok|not ok) ).*){0,14}/m', $output, $failures);
        echo implode("\n", $failures[0] ?: [$output]), "\n";
    }
    // No tests at all would otherwise look like a success.
    return $ok && $count('pass') > 0;
}

// The groups don't depend on each other, so they all run at the same time.
$runs = [];
$null = PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null';
exec("node --version 2>$null", $version, $code);
if (($argv[1] ?? '') === 'php') {
    $skipped[] = 'JavaScript and browser tests: only the PHP tests were asked for.';
} elseif ($code !== 0 || (int) ltrim($version[0], 'v') < 22) {
    $skipped[] = 'JavaScript and browser tests: Node 22 or newer isn\'t installed.';
} else {
    $runs['JavaScript'] = startNode('/js/*.test.mjs');
    exec('node ' . escapeshellarg(__DIR__ . '/browser/available.mjs'), $browser, $code);
    if ($code === 0) {
        $runs['Browser'] = startNode('/browser/*.test.mjs');
    } else {
        $skipped[] = 'Browser tests: neither Chrome nor Edge was found. Set DEBRIEF_BROWSER to its path.';
    }
}

foreach (glob(__DIR__ . '/php/*.php') ?: [] as $file) {
    require $file;
}
printf("PHP         %d passed, %d failed\n", $passed, count($failed));
foreach ($failed as $failure) {
    echo "  FAILED  $failure\n";
}
$ok = $failed === [] && $passed > 0;
foreach ($runs as $label => $run) {
    $ok = finishNode($label, $run) && $ok;
}
foreach ($skipped as $reason) {
    echo "SKIPPED     $reason\n";
}
echo $ok ? ($skipped === [] ? "All tests passed.\n" : "No failures, but some tests were skipped.\n") : "Some tests FAILED.\n";
exit($ok ? 0 : 1);
