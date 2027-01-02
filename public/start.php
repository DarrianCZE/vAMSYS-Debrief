<?php

declare(strict_types=1);

// Starts a page of the active version. Every other PHP file in this folder only calls this one, so
// an update can switch to another version by replacing the one file that holds its number.

return static function (string $page): void {
    $root = dirname(__DIR__);
    // The number is read as text and never run. Anything but a version number is refused.
    $version = static fn (string $name): ?string => preg_match('/^<\?php exit; \?>\s*(\d{1,4}\.\d{1,4}\.\d{1,4})\s*$/', (string) @file_get_contents("$root/app/$name.php"), $m) ? $m[1] : null;
    // While an update is being tested, the version before it stays in charge of finishing or undoing it.
    $before = $page === 'api/staff' && isset($_GET['previous']) ? $version('testing') : null;
    $number = $before ?? $version('active');
    // In a copy of the repository there is no folder "app", and the pages are right beside this folder.
    $file = is_dir("$root/app") ? "$root/app/$number/pages/$page.php" : "$root/pages/$page.php";
    if (!is_file($file)) {
        http_response_code(503);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Debrief is not complete. Please upload all files of a release again, except for the folders "custom" and "var".';
        return;
    }
    define('DEBRIEF_PAGE', $page);
    require $file;
};
