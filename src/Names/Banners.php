<?php

declare(strict_types=1);

namespace Debrief\Names;

use Debrief\Store\Store;
use Debrief\Vamsys\{Address, Pictures};

/**
 * The pictures of the airline's activities. Our server keeps small copies, because the picture server
 * of vAMSYS must not learn who opens Debrief. Like a logo, each is drawn again, so nothing hidden in
 * the file survives. During a visit, only the finished slide gets one, as part of its data: with an
 * address of its own, the log of the web server would show which pilot took part in which activity.
 */
final class Banners
{
    /** So many are kept, those of the latest activities. */
    public const MOST = 300;
    private const BYTES = 6 * 1024 * 1024;
    /** Drawing needs about 5 bytes of memory for each pixel. */
    private const PIXELS = 12_000_000;
    /** The longest side of a copy: three times the width on the slide, for sharp phones and saved pictures. */
    private const SIDE = 1098;
    private const AT_ONCE = 4;
    private const TYPES = [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP];

    /**
     * Loads missing ones until the time is over. One that fails is left out until the next download.
     *
     * @param array<int, array<string, mixed>> $activities of the year
     * @param list<string> $failed in this download, gets more
     * @return array{int, int}|null how many of how many are done, or null if it is finished
     */
    public static function load(Store $store, Pictures $source, array $activities, array &$failed, float $end): ?array
    {
        $wanted = self::wanted($activities);
        $names = array_map(self::name(...), $wanted);
        foreach (glob("$store->folder/banner-*.php") ?: [] as $file) {
            in_array(basename($file, '.php'), $names, true) || $store->delete(basename($file, '.php'));
        }
        if (!function_exists('imagecreatefromstring') || !function_exists('imagejpeg')) {
            return null;
        }
        $missing = array_values(array_filter($wanted, static fn (string $address): bool => !in_array(self::name($address), $failed, true) && !$store->exists(self::name($address))));
        while ($missing !== [] && microtime(true) < $end) {
            foreach ($source->load(array_splice($missing, 0, self::AT_ONCE), self::BYTES) as $address => $bytes) {
                $copy = $bytes === null ? null : self::draw($bytes);
                $copy === null ? $failed[] = self::name($address) : $store->write(self::name($address), $copy);
            }
        }
        return $missing === [] ? null : [count($wanted) - count($missing), count($wanted)];
    }

    /** @return array{src: string, width: int, height: int}|null for the slide of one pilot */
    public static function read(Store $store, ?string $address): ?array
    {
        $data = $address === null ? null : $store->read(self::name($address));
        $fine = is_string($data['jpeg'] ?? null) && preg_match('~^/9j/[A-Za-z0-9+/]+=*$~D', $data['jpeg']) === 1
            && is_int($data['width'] ?? null) && $data['width'] > 0 && is_int($data['height'] ?? null) && $data['height'] > 0;
        return $fine ? ['src' => "data:image/jpeg;base64,$data[jpeg]", 'width' => $data['width'], 'height' => $data['height']] : null;
    }

    /** @param array<int, array<string, mixed>> $activities @return list<string> addresses. Many activities can share one picture */
    private static function wanted(array $activities): array
    {
        $activities = array_filter($activities, static fn (array $a): bool => is_string($a['picture']) && Address::isPicture($a['picture']));
        // Without an end, an activity still goes on.
        uasort($activities, static fn (array $a, array $b): int => ($b['end'] ?? '9999') <=> ($a['end'] ?? '9999'));
        return array_slice(array_values(array_unique(array_column($activities, 'picture'))), 0, self::MOST);
    }

    private static function name(string $address): string
    {
        return 'banner-' . substr(hash('sha256', $address), 0, 24);
    }

    /** @return array{jpeg: string, width: int, height: int}|null */
    private static function draw(string $bytes): ?array
    {
        // The size is read before drawing: a small file can contain a picture that needs gigabytes.
        $size = @getimagesizefromstring($bytes);
        if ($size === false || !in_array($size[2], self::TYPES, true) || $size[0] < 1 || $size[1] < 1 || $size[0] * $size[1] > self::PIXELS) {
            return null;
        }
        $picture = @imagecreatefromstring($bytes);
        if ($picture === false) {
            return null;
        }
        $scale = min(1, self::SIDE / max($size[0], $size[1]));
        [$width, $height] = [max(1, (int) round($size[0] * $scale)), max(1, (int) round($size[1] * $scale))];
        $copy = imagecreatetruecolor($width, $height);
        imagefill($copy, 0, 0, (int) imagecolorallocate($copy, 255, 255, 255));
        imagecopyresampled($copy, $picture, 0, 0, 0, 0, $width, $height, $size[0], $size[1]);
        ob_start();
        $fine = imagejpeg($copy, null, 82);
        $jpeg = (string) ob_get_clean();
        return $fine ? ['jpeg' => base64_encode($jpeg), 'width' => $width, 'height' => $height] : null;
    }
}
