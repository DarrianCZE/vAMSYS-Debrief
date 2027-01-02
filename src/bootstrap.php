<?php

declare(strict_types=1);

// Visitors must never see error details, and traces must never contain
// arguments, because those could be tokens.
ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');
error_reporting(E_ALL);

// The program: src, slides, lang and pages. In a release it is app/1.2.3, in a copy of the repository everything.
define('DEBRIEF_APP', dirname(__DIR__));
// Only a release has a list of its files. Anything else is a development copy and can't be updated.
define('DEBRIEF_RELEASE', is_file(DEBRIEF_APP . '/files.php'));
// The Debrief folder, with custom, var and public.
define('DEBRIEF_ROOT', DEBRIEF_RELEASE ? dirname(DEBRIEF_APP, 2) : DEBRIEF_APP);
define('DEBRIEF_VERSION', trim((string) @file_get_contents(DEBRIEF_APP . '/VERSION')));
// Where the browser finds styles and scripts, inside public. Every version has its own folder.
define('DEBRIEF_ASSETS', DEBRIEF_RELEASE ? 'assets/' . DEBRIEF_VERSION : 'assets');

spl_autoload_register(static function (string $class): void {
    if (!str_starts_with($class, 'Debrief\\')) {
        return;
    }
    $file = __DIR__ . '/' . str_replace('\\', '/', substr($class, 8)) . '.php';
    if (is_file($file)) {
        require $file;
    }
});
