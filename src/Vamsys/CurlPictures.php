<?php

declare(strict_types=1);

namespace Debrief\Vamsys;

// Opened on its own, the file would otherwise end with an error that shows its path.
\defined('DEBRIEF_ROOT') || exit;

/** Only from the picture server of vAMSYS, with checked certificates, no redirects, and limits for time and size. */
final class CurlPictures implements Pictures
{
    private const SECONDS = 15;

    public function load(array $addresses, int $mostBytes): array
    {
        $multi = curl_multi_init();
        $handles = $bodies = [];
        foreach (array_filter($addresses, Address::isPicture(...)) as $address) {
            $bodies[$address] = '';
            $handle = curl_init($address);
            curl_setopt_array($handle, [
                CURLOPT_PROTOCOLS => Address::PROTOCOL,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_SSL_VERIFYHOST => 2,
                CURLOPT_CONNECTTIMEOUT => 8,
                CURLOPT_TIMEOUT => self::SECONDS,
                CURLOPT_USERAGENT => 'Debrief/' . DEBRIEF_VERSION,
                CURLOPT_HTTPHEADER => ['Accept: image/jpeg, image/png, image/webp'],
                CURLOPT_WRITEFUNCTION => static function (\CurlHandle $h, string $part) use (&$bodies, $address, $mostBytes): int {
                    $bodies[$address] .= $part;
                    return strlen($bodies[$address]) > $mostBytes ? 0 : strlen($part);
                },
            ]);
            curl_multi_add_handle($multi, $handle);
            $handles[$address] = $handle;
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
        $pictures = array_fill_keys($addresses, null);
        foreach ($handles as $address => $handle) {
            if (!($failed[spl_object_id($handle)] ?? true) && curl_getinfo($handle, CURLINFO_RESPONSE_CODE) === 200) {
                $pictures[$address] = $bodies[$address];
            }
            curl_multi_remove_handle($multi, $handle);
        }
        curl_multi_close($multi);
        return $pictures;
    }
}
