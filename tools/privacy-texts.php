<?php

declare(strict_types=1);

// Writes the texts that airlines copy into their privacy policy: php tools/privacy-texts.php
// They are in docs/privacy-policy/, and a test checks that they are up to date. Change them in tools/PrivacyTexts.php.

use Debrief\Tools\PrivacyTexts;

PHP_SAPI === 'cli' || exit;
require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/PrivacyTexts.php';

$folder = dirname(__DIR__) . '/docs/privacy-policy';
is_dir($folder) || mkdir($folder);
$files = PrivacyTexts::files();
foreach (glob("$folder/*.md") ?: [] as $old) {
    isset($files[basename($old)]) || unlink($old);
}
foreach ($files as $name => $content) {
    file_put_contents("$folder/$name", $content);
}
echo count($files), " files written: docs/privacy-policy/\n";
