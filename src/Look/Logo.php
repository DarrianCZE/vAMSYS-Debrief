<?php

declare(strict_types=1);

namespace Debrief\Look;

use Debrief\Store\Store;

/** Uploaded logos. The picture is always drawn again, so nothing hidden in the file survives. */
final class Logo
{
    public const BYTES = 1048576;
    private const PIXELS = 2000;
    private const TYPES = [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP];

    public static function canDraw(): bool
    {
        return function_exists('imagecreatefromstring') && function_exists('imagepng');
    }

    /** @return string the fingerprint, or the reason after a "!" */
    public static function save(Store $store, string $area, string $bytes): string
    {
        if (!self::canDraw()) {
            return '!Your server can’t read pictures. Ask your host for PHP’s gd extension, or place the logo by hand as custom/theme/logo-' . $area . '.svg.';
        }
        if (strlen($bytes) > self::BYTES) {
            return '!The file is larger than 1 MB.';
        }
        // The size is read before drawing: a small file can contain a picture that needs gigabytes.
        $size = @getimagesizefromstring($bytes);
        if ($size === false || !in_array($size[2], self::TYPES, true)) {
            return '!Please use PNG, JPEG or WebP.';
        }
        if ($size[0] > self::PIXELS || $size[1] > self::PIXELS || $size[0] < 1 || $size[1] < 1) {
            return '!The picture is larger than 2000 × 2000 pixels.';
        }
        $picture = @imagecreatefromstring($bytes);
        if ($picture === false) {
            return '!This file isn’t a picture we can read.';
        }
        $copy = imagecreatetruecolor($size[0], $size[1]);
        imagealphablending($copy, false);
        imagesavealpha($copy, true);
        imagefill($copy, 0, 0, (int) imagecolorallocatealpha($copy, 0, 0, 0, 127));
        imagecopy($copy, $picture, 0, 0, 0, 0, $size[0], $size[1]);
        ob_start();
        imagepng($copy, null, 9);
        $png = (string) ob_get_clean();
        $store->write("logo-$area", ['png' => base64_encode($png)]);
        return hash('xxh3', $png);
    }

    public static function read(Store $store, string $area): ?string
    {
        $png = base64_decode((string) ($store->read("logo-$area")['png'] ?? ''), true);
        return $png === false || !str_starts_with($png, "\x89PNG\r\n\x1a\n") ? null : $png;
    }
}
