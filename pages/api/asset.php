<?php

declare(strict_types=1);

// Files that aren't in a public folder: the logos, the picture for links, and slides of the VA's own. Only names from a
// fixed list, never a path.

use Debrief\Look\{LinkPicture, Logo, Look};
use Debrief\Slides\Registry;
use Debrief\Store\Store;
use Debrief\Web\Page;

defined('DEBRIEF_PAGE') || exit;
require dirname(__DIR__, 2) . '/src/bootstrap.php';

Page::headers();
// Opened on its own, a picture can't run anything.
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox");
$send = static function (string $type, string $content): never {
    header("Content-Type: $type");
    // The address changes with the content, so the browser may keep it.
    header('Cache-Control: public, max-age=31536000, immutable');
    echo $content;
    exit;
};
$area = $_GET['logo'] ?? null;
if ($area === 'light' || $area === 'dark') {
    $file = Look::file($area);
    $content = $file !== null ? file_get_contents($file) : Logo::read(Store::standard(), $area);
    if (is_string($content)) {
        $send($file !== null ? 'image/svg+xml' : 'image/png', $content);
    }
}
if (isset($_GET['link'])) {
    $content = LinkPicture::read(Store::standard());
    if ($content !== null) {
        $send('image/png', $content);
    }
}
$slide = $_GET['slide'] ?? null;
if (is_string($slide) && Registry::standard()->isOwn($slide)) {
    $file = DEBRIEF_ROOT . "/custom/slides/$slide/slide.js";
    if (is_file($file)) {
        header('Cache-Control: no-store');
        header('Content-Type: text/javascript; charset=utf-8');
        readfile($file);
        exit;
    }
}
http_response_code(404);
