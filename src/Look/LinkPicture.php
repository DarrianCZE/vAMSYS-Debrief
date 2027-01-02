<?php

declare(strict_types=1);

namespace Debrief\Look;

use Debrief\Store\Store;
use Debrief\Web\App;

/**
 * What other apps, such as Discord, show for a link to Debrief: a title, a text and a picture with
 * the name or logo of the airline and the year. Nothing in it is about a pilot. Most apps want a
 * PNG, which our server can't draw with our font. So the browser of a staff member draws it in the
 * console, and it is kept here. Until then, or if it is out of date, there is only the text.
 */
final readonly class LinkPicture
{
    private const FILE = 'link-picture';
    /** Twice the usual 1200 x 630, because apps make it smaller, and thin letters of a logo would suffer. */
    private const SIZE = [2400, 1260];
    private const BYTES = 1048576;
    /** Change it with the drawing in link-picture.js, so that every airline gets the new one. */
    private const DRAWING = 2;

    public function __construct(private App $app)
    {
    }

    /** @return array<string, mixed>|null what to draw, or null if the saved picture is still right or can't be checked here */
    public function wanted(): ?array
    {
        if (!Logo::canDraw() || $this->app->look->name === '' || $this->print() !== null) {
            return null;
        }
        return ['key' => $this->key(), 'year' => $this->app->year(), 'language' => $this->app->get('app.language'), 'text' => $this->text('link.picture'), 'va' => $this->app->look->forBrowser('../')];
    }

    /** The picture is drawn again, like a logo, so nothing hidden in the file survives. */
    public function save(string $key, string $bytes): bool
    {
        // The look may have changed while it was drawn.
        if (!Logo::canDraw() || !hash_equals($this->key(), $key) || strlen($bytes) > self::BYTES) {
            return false;
        }
        $size = @getimagesizefromstring($bytes);
        if ($size === false || $size[2] !== IMAGETYPE_PNG || [$size[0], $size[1]] !== self::SIZE) {
            return false;
        }
        $picture = @imagecreatefromstring($bytes);
        if ($picture === false) {
            return false;
        }
        $copy = imagecreatetruecolor(...self::SIZE);
        imagecopy($copy, $picture, 0, 0, 0, 0, ...self::SIZE);
        ob_start();
        imagepng($copy, null, 9);
        $png = (string) ob_get_clean();
        $this->app->store->write(self::FILE, ['key' => $key, 'print' => hash('xxh3', $png), 'png' => base64_encode($png)]);
        return true;
    }

    public static function read(Store $store): ?string
    {
        $png = base64_decode((string) ($store->read(self::FILE)['png'] ?? ''), true);
        return $png === false || !str_starts_with($png, "\x89PNG\r\n\x1a\n") ? null : $png;
    }

    /** @return array<string, string> for the head of the page */
    public function tags(): array
    {
        $name = $this->app->look->name;
        if ($name === '') {
            return [];
        }
        // Other apps need whole addresses. Ours is the one in the settings, never the one in the request.
        $address = $this->app->origin() . preg_replace('~[^/]*$~', '', parse_url((string) $this->app->get('vamsys.redirect_uri'), PHP_URL_PATH) ?: '/');
        $tags = ['og:type' => 'website', 'og:site_name' => $name, 'og:title' => $this->text('link.title'), 'og:description' => $this->text('link.text'), 'og:url' => $address, 'description' => $this->text('link.text')];
        $print = $this->print();
        return $tags + ($print === null ? ['twitter:card' => 'summary'] : [
            'og:image' => "{$address}api/asset.php?link&v=$print", 'og:image:type' => 'image/png', 'og:image:width' => (string) self::SIZE[0], 'og:image:height' => (string) self::SIZE[1],
            'og:image:alt' => "$name, {$this->app->year()}, {$this->text('link.picture')}", 'twitter:card' => 'summary_large_image',
        ]);
    }

    private function text(string $key): string
    {
        return $this->app->texts()->get($key, ['year' => $this->app->year(), 'va_name' => $this->app->look->name]);
    }

    /** Everything the picture shows. It is out of date as soon as one of it changes, also with a new year. */
    private function key(): string
    {
        $look = $this->app->look;
        return hash('xxh128', json_encode([self::DRAWING, $look->name, $look->primary, $look->secondary, $look->logos, $this->app->year(), $this->text('link.picture')], JSON_THROW_ON_ERROR));
    }

    /** The fingerprint of the saved picture, or null if there is none that is still right */
    private function print(): ?string
    {
        $saved = $this->app->store->read(self::FILE);
        $print = $saved['print'] ?? null;
        return ($saved['key'] ?? null) === $this->key() && is_string($print) && preg_match('/^[0-9a-f]{16}$/', $print) === 1 ? $print : null;
    }
}
