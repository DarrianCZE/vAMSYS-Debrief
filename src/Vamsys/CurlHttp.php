<?php

declare(strict_types=1);

namespace Debrief\Vamsys;

// Opened on its own, the file would otherwise end with an error that shows its path.
\defined('DEBRIEF_ROOT') || exit;

/** HTTPS only, certificates checked, no redirects, and limits for time and size. */
final class CurlHttp implements Http
{
    private const BYTES = 8 * 1024 * 1024;

    /** @param bool $windowsStore checks certificates against those of Windows, for tools on the owner's computer */
    public function __construct(private readonly int $seconds = 20, private readonly bool $windowsStore = false)
    {
    }

    public function send(#[\SensitiveParameter] array $requests): array
    {
        $multi = curl_multi_init();
        $handles = $headers = $bodies = [];
        foreach ($requests as $key => $request) {
            $url = Address::BASE . $request->path . ($request->query === [] ? '' : '?' . http_build_query($request->query, '', '&', PHP_QUERY_RFC3986));
            $headers[$key] = [];
            $bodies[$key] = '';
            $handle = curl_init($url);
            curl_setopt_array($handle, [
                CURLOPT_PROTOCOLS => Address::PROTOCOL,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_SSL_VERIFYHOST => 2,
                CURLOPT_CONNECTTIMEOUT => 8,
                CURLOPT_TIMEOUT => $this->seconds,
                CURLOPT_ENCODING => '',
                // vAMSYS blocks the default names of some libraries. Ours says nothing about the VA.
                CURLOPT_USERAGENT => 'Debrief/' . DEBRIEF_VERSION,
                CURLOPT_HTTPHEADER => ['Accept: application/json', ...($request->token === null ? [] : ["Authorization: Bearer $request->token"])],
                CURLOPT_HEADERFUNCTION => static function (\CurlHandle $h, string $line) use (&$headers, $key): int {
                    $parts = explode(':', $line, 2);
                    if (isset($parts[1])) {
                        $headers[$key][strtolower(trim($parts[0]))] = trim($parts[1]);
                    }
                    return strlen($line);
                },
                CURLOPT_WRITEFUNCTION => static function (\CurlHandle $h, string $part) use (&$bodies, $key): int {
                    $bodies[$key] .= $part;
                    return strlen($bodies[$key]) > self::BYTES ? 0 : strlen($part);
                },
            ]);
            if ($this->windowsStore) {
                curl_setopt($handle, CURLOPT_SSL_OPTIONS, CURLSSLOPT_NATIVE_CA);
            }
            if ($request->form !== null) {
                curl_setopt($handle, CURLOPT_POSTFIELDS, http_build_query($request->form, '', '&'));
            }
            curl_multi_add_handle($multi, $handle);
            $handles[$key] = $handle;
        }
        do {
            $status = curl_multi_exec($multi, $running);
            if ($running > 0) {
                curl_multi_select($multi, 0.5);
            }
        } while ($running > 0 && $status === CURLM_OK);
        $failed = [];
        while (($info = curl_multi_info_read($multi)) !== false) {
            $failed[spl_object_id($info['handle'])] = $info['result'] !== CURLE_OK;
        }
        $responses = [];
        foreach ($handles as $key => $handle) {
            $responses[$key] = ($failed[spl_object_id($handle)] ?? true) ? new Response(0) : new Response((int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE), $headers[$key], $bodies[$key]);
            curl_multi_remove_handle($multi, $handle);
        }
        curl_multi_close($multi);
        return $responses;
    }
}
