<?php

declare(strict_types=1);

namespace Debrief\Web;

/** Where this page is, as far as the browser says. Only for our own links and for comparing, never for calling anything. */
final class Address
{
    public static function isSecure(): bool
    {
        // Some hosts end HTTPS in front of PHP and only pass this header on.
        return !in_array(strtolower((string) ($_SERVER['HTTPS'] ?? '')), ['', 'off'], true) || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'
            || preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/', (string) ($_SERVER['HTTP_HOST'] ?? '')) === 1;
    }

    /** The folder of public/ in the address, such as "/" or "/debrief/". */
    public static function folder(): string
    {
        $path = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
        $script = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_FILENAME'] ?? ''));
        $inside = ltrim(substr($script, strlen(str_replace('\\', '/', DEBRIEF_ROOT) . '/public')), '/'); // such as staff/index.php
        $depth = substr_count($inside, '/');
        $folder = preg_replace('~[^/]*$~', '', $path);
        for ($i = 0; $i < $depth; $i++) {
            $folder = preg_replace('~[^/]+/$~', '', $folder);
        }
        return $folder === '' ? '/' : $folder;
    }

    /**
     * Where a web server points to the whole folder, pages can also be opened under "public/", for example after an
     * address without its last slash. Everything works there, but it isn't the address in the settings.
     *
     * @param string $configured our own address in the settings, where every login comes back
     */
    public static function leadToReal(string $configured, string $page): void
    {
        $real = preg_replace('~[^/]*$~', '', parse_url($configured, PHP_URL_PATH) ?: '/');
        if ($configured !== '' && ($_SERVER['REQUEST_METHOD'] ?? '') === 'GET' && self::folder() === "{$real}public/") {
            header("Location: $real$page", true, 302);
            exit;
        }
    }

    public static function origin(): string
    {
        $host = (string) ($_SERVER['HTTP_HOST'] ?? '');
        $local = preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/', $host) === 1 && in_array(strtolower((string) ($_SERVER['HTTPS'] ?? '')), ['', 'off'], true);
        return ($local ? 'http://' : 'https://') . (preg_match('/^[a-z0-9.\-]+(:\d+)?$/i', $host) ? strtolower($host) : 'invalid');
    }

    /** The address the browser opened, without a file name. */
    public static function opened(): string
    {
        return self::origin() . self::folder();
    }
}
