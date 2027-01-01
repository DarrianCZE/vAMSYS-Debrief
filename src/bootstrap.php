<?php

declare(strict_types=1);

// Visitors must never see error details, and traces must never contain
// arguments, because those could be tokens.
ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');
error_reporting(E_ALL);

const DEBRIEF_VERSION = '0.1.0';
define('DEBRIEF_ROOT', dirname(__DIR__));

spl_autoload_register(static function (string $class): void {
    if (!str_starts_with($class, 'Debrief\\')) {
        return;
    }
    $file = __DIR__ . '/' . str_replace('\\', '/', substr($class, 8)) . '.php';
    if (is_file($file)) {
        require $file;
    }
});
