<?php

declare(strict_types=1);

namespace Debrief\Web;

use Debrief\Look\Look;

/** Headers, escaping and the frame of every page. */
final class Page
{
    public static function e(string $text): string
    {
        return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5, 'UTF-8');
    }

    /** JSON that is safe inside a script element. */
    public static function json(mixed $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR | JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    }

    /** The title of the tab, with the name of the airline. Staff can put {va_name} into the page title to choose its place. */
    public static function title(string $own, int $year, string $va): string
    {
        $title = trim(strtr($own, ['{year}' => (string) $year, '{va_name}' => $va]));
        return $va === '' || stripos($title, $va) !== false ? $title : implode(' – ', array_filter([$title, $va]));
    }

    public static function headers(bool $mayConnect = true): void
    {
        header_remove('X-Powered-By');
        header('Cache-Control: no-store');
        header('Referrer-Policy: no-referrer');
        header('X-Content-Type-Options: nosniff');
        header('Cross-Origin-Opener-Policy: same-origin');
        header('Permissions-Policy: camera=(), geolocation=(), microphone=()');
        if (Address::isSecure()) {
            // 30 days, and only this host: it affects everything on the same name.
            header('Strict-Transport-Security: max-age=2592000');
        }
        header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; "
            . "img-src 'self' blob: data:; connect-src " . ($mayConnect ? "'self'" : "'none'")
            . "; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    }

    /**
     * @param string $root the way from this page to public/, such as "../"
     * @param array<string, mixed> $data read by the script, never executed
     * @param list<string> $styles
     * @param array<string, string> $link what other apps show for a link to this page, such as "og:title"
     * @param bool $covered whether the body covers the whole background from the start, so that its colour is only seen behind the bars of a phone
     */
    public static function render(string $title, string $language, string $root, array $styles, string $script, array $data, string $body, array $link = [], bool $covered = false): void
    {
        $e = self::e(...);
        $assets = $root . DEBRIEF_ASSETS;
        // The bar with the time on a phone has the right colour at once. From then on, browser-bar.js looks after it.
        $primary = is_array($data['va'] ?? null) ? ($data['va']['primary'] ?? null) : null;
        $bar = Look::isColour($primary) ? "<meta name=\"theme-color\" content=\"{$e($primary)}\">\n" : '';
        // Safari looks at the background instead. The old attribute, because our security rules allow no style in the page.
        $ground = $bar !== '' && $covered ? " bgcolor=\"{$e($primary)}\"" : '';
        header('Content-Type: text/html; charset=utf-8');
        echo "<!doctype html>\n<html lang=\"{$e($language)}\">\n<head>\n<meta charset=\"utf-8\">\n"
            . "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n"
            . "$bar<meta name=\"robots\" content=\"noindex\">\n<title>{$e($title)}</title>\n"
            . "<link rel=\"icon\" href=\"{$e($assets)}/icon.svg\" type=\"image/svg+xml\">\n";
        foreach ($link as $name => $content) {
            echo '<meta ' . (str_starts_with($name, 'og:') ? 'property' : 'name') . "=\"{$e($name)}\" content=\"{$e($content)}\">\n";
        }
        foreach ($styles as $style) {
            echo "<link rel=\"stylesheet\" href=\"{$e($assets)}/css/{$e($style)}.css\">\n";
        }
        echo "</head>\n<body$ground>\n$body\n<script type=\"application/json\" id=\"data\">" . self::json($data) . "</script>\n"
            . "<script type=\"module\" src=\"{$e($assets)}/js/{$e($script)}.js\"></script>\n</body>\n</html>\n";
    }
}
