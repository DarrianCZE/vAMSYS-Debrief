<?php

declare(strict_types=1);

namespace Debrief\Update;

// Opened on its own, the file would otherwise end with an error that shows its path.
\defined('DEBRIEF_ROOT') || exit;

/** HTTPS only, certificates checked, limits for time and size, and redirects only to GitHub's own hosts. */
final class CurlFetch implements Fetch
{
    public function text(string $url, int $mostBytes): ?string
    {
        $text = '';
        $fine = $this->load($url, $mostBytes, 15, static function (string $part) use (&$text): int {
            $text .= $part;
            return strlen($part);
        });
        return $fine ? $text : null;
    }

    public function file(string $url, string $file, int $mostBytes): bool
    {
        $target = @fopen($file, 'wb');
        if ($target === false) {
            return false;
        }
        $fine = $this->load($url, $mostBytes, 90, static fn (string $part): int => (int) @fwrite($target, $part));
        return fclose($target) && $fine;
    }

    /** @param \Closure(string): int $write */
    private function load(string $url, int $mostBytes, int $seconds, \Closure $write): bool
    {
        $until = microtime(true) + $seconds;
        for ($hop = 0; $hop < 4; $hop++) {
            $left = (int) ceil($until - microtime(true));
            if (!Address::isAllowed($url) || $left < 1) {
                return false;
            }
            $bytes = 0;
            $location = '';
            $handle = curl_init($url);
            curl_setopt_array($handle, [
                CURLOPT_PROTOCOLS => Address::SCHEME === 'https' ? CURLPROTO_HTTPS : CURLPROTO_HTTP,
                CURLOPT_FOLLOWLOCATION => false, // every next address is checked first
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_SSL_VERIFYHOST => 2,
                CURLOPT_CONNECTTIMEOUT => 8,
                CURLOPT_TIMEOUT => $left,
                CURLOPT_USERAGENT => 'Debrief/' . DEBRIEF_VERSION,
                CURLOPT_HTTPHEADER => ['Accept: ' . (str_starts_with($url, Address::LIST) ? 'application/vnd.github+json' : '*/*')],
                CURLOPT_HEADERFUNCTION => static function (\CurlHandle $h, string $line) use (&$location): int {
                    if (stripos($line, 'location:') === 0) {
                        $location = trim(substr($line, 9));
                    }
                    return strlen($line);
                },
                CURLOPT_WRITEFUNCTION => static function (\CurlHandle $h, string $part) use (&$bytes, $mostBytes, $write): int {
                    if (curl_getinfo($h, CURLINFO_RESPONSE_CODE) !== 200) {
                        return strlen($part); // the text of a redirect or an error isn't what we asked for
                    }
                    $bytes += strlen($part);
                    return $bytes > $mostBytes ? 0 : $write($part);
                },
            ]);
            $done = curl_exec($handle) !== false;
            $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
            if (!$done || $status === 200) {
                return $done;
            }
            if (!in_array($status, [301, 302, 303, 307, 308], true)) {
                return false;
            }
            $url = $location;
        }
        return false;
    }
}
