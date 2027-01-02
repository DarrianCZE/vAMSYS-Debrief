<?php

declare(strict_types=1);

namespace Debrief\Setup;

/**
 * Asks our own server for a page, like a visitor would. It connects only to this server's own IP
 * address, whatever the address in the request says, so nobody can make it call another site.
 */
final class OwnSite
{
    /** @return array{int, string, string}|null status, where it leads to, and the start of the text. null if the host doesn't allow it */
    public static function get(string $origin, string $path): ?array
    {
        $ip = (string) ($_SERVER['SERVER_ADDR'] ?? '');
        $parts = parse_url($origin);
        $port = $parts['port'] ?? ($parts['scheme'] === 'https' ? 443 : 80);
        if (filter_var($ip, FILTER_VALIDATE_IP) === false || !isset($parts['host']) || !in_array($port, [80, 443, (int) ($_SERVER['SERVER_PORT'] ?? 0)], true)) {
            return null;
        }
        // Only ports of this web server: nobody can use this to feel for other services.
        $address = str_contains($ip, ':') ? "[$ip]" : $ip;
        $text = $location = '';
        $handle = curl_init("$parts[scheme]://$parts[host]:$port$path");
        curl_setopt_array($handle, [
            // Whatever name or number the address has: CURLOPT_RESOLVE would let other spellings of an IP address pass.
            CURLOPT_CONNECT_TO => ["::$address:$port"],
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false,
            // Nothing secret is sent, and we know which server this is. Another name in the certificate doesn't matter here.
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => 0,
            CURLOPT_PROXY => '',
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => 6,
            CURLOPT_USERAGENT => 'Debrief/' . DEBRIEF_VERSION,
            CURLOPT_HEADERFUNCTION => static function (\CurlHandle $h, string $line) use (&$location): int {
                if (stripos($line, 'location:') === 0) {
                    $location = trim(substr($line, 9));
                }
                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION => static function (\CurlHandle $h, string $part) use (&$text): int {
                $text .= $part;
                return strlen($text) > 200000 ? 0 : strlen($part);
            },
        ]);
        curl_exec($handle);
        $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        return $status === 0 ? null : [$status, $location, $text];
    }
}
