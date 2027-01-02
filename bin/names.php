<?php

declare(strict_types=1);

// Downloads the airline data from the command line, for example with cron. More is in pages/names.php.
PHP_SAPI === 'cli' || exit;
(require dirname(__DIR__) . '/public/start.php')('names');
