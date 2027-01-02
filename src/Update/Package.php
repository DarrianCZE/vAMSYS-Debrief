<?php

declare(strict_types=1);

namespace Debrief\Update;

use RuntimeException;
use ZipArchive;

/** The files of a version: the ZIP of a release, and the list of its files in app/1.2.3/files.php. */
final class Package
{
    public const MOST_BYTES = 30 * 1024 * 1024;
    /** Unpacked */
    private const MOST_CONTENT = 120 * 1024 * 1024;
    private const MOST_FILES = 5000;

    /**
     * @return array{version: string, oldest_safe: string, files: array<string, string>, starters: array<string, string>}|null
     *     files: path and SHA-256 of everything in the release. starters: the small files in public/, outside assets
     */
    public static function read(string $file): ?array
    {
        return self::parse((string) @file_get_contents($file));
    }

    private static function parse(string $text): ?array
    {
        if (!str_starts_with($text, '<?php exit; ?>')) {
            return null;
        }
        $v = json_decode(substr($text, 14), true, 8);
        $texts = static fn (mixed $list): bool => is_array($list) && array_filter($list, 'is_string') === $list;
        return is_array($v) && Signed::isVersion($v['version'] ?? null) && Signed::isVersion($v['oldest_safe'] ?? null) && $texts($v['files'] ?? null) && $texts($v['starters'] ?? null) ? $v : null;
    }

    /** @param array<string, mixed> $values */
    public static function write(array $values): string
    {
        return "<?php exit; ?>\n" . json_encode($values, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_HEX_TAG | JSON_UNESCAPED_SLASHES) . "\n";
    }

    /** A plain relative path, without any trick to leave the folder. */
    public static function isPath(string $path): bool
    {
        return preg_match('~^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$~', $path) === 1 && array_intersect(explode('/', $path), ['.', '..']) === [] && strlen($path) < 200;
    }

    /**
     * Checks every file in the ZIP, and then unpacks the new folders app/1.2.3 and public/assets/1.2.3.
     * The other files are only for an installation by hand.
     *
     * @return bool false if the content isn't what the release says
     * @throws RuntimeException if something can't be written
     */
    public static function unpack(string $zip, string $root, string $version): bool
    {
        $archive = new ZipArchive();
        if ($archive->open($zip, ZipArchive::RDONLY) !== true) {
            return false;
        }
        $listName = "app/$version/files.php";
        $info = self::parse((string) $archive->getFromName($listName, self::MOST_BYTES));
        if ($info === null || $info['version'] !== $version || $archive->numFiles > self::MOST_FILES) {
            return false;
        }
        $left = $info['files'];
        $total = 0;
        $names = [];
        for ($i = 0; $i < $archive->numFiles; $i++) {
            $stat = $archive->statIndex($i);
            $name = (string) ($stat['name'] ?? '');
            $total += (int) ($stat['size'] ?? 0);
            // Links would let a later file end up somewhere else.
            $system = $attributes = 0;
            $archive->getExternalAttributesIndex($i, $system, $attributes);
            $isLink = $system === ZipArchive::OPSYS_UNIX && (($attributes >> 16) & 0170000) === 0120000;
            if (!self::isPath($name) || $isLink || $total > self::MOST_CONTENT || isset($names[strtolower($name)]) || ($name !== $listName && !isset($left[$name]))) {
                return false;
            }
            $names[strtolower($name)] = true;
            if ($name !== $listName) {
                if (!hash_equals($left[$name], hash('sha256', (string) $archive->getFromIndex($i)))) {
                    return false;
                }
                unset($left[$name]);
            }
        }
        foreach ($info['starters'] as $path => $content) {
            if (!self::isStarter($path) || hash('sha256', $content) !== ($info['files']["public/$path"] ?? '')) {
                return false;
            }
        }
        if ($left !== []) {
            return false;
        }
        for ($i = 0; $i < $archive->numFiles; $i++) {
            $name = (string) $archive->getNameIndex($i);
            if (str_starts_with($name, "app/$version/") || str_starts_with($name, "public/assets/$version/")) {
                self::put("$root/$name", (string) $archive->getFromIndex($i));
            }
        }
        $archive->close();
        return true;
    }

    public static function isStarter(string $path): bool
    {
        return self::isPath($path) && !str_starts_with($path, 'assets/');
    }

    /** Writes a file completely or not at all. */
    public static function put(string $file, string $content): void
    {
        $folder = dirname($file);
        if (!is_dir($folder) && !@mkdir($folder, 0755, true) && !is_dir($folder)) {
            throw new RuntimeException('A folder can\'t be created.');
        }
        $temporary = $folder . '/.' . bin2hex(random_bytes(6)) . '.tmp';
        if (@file_put_contents($temporary, $content) !== strlen($content)) {
            @unlink($temporary);
            throw new RuntimeException('A file can\'t be written.');
        }
        @chmod($temporary, 0644);
        for ($try = 0; $try < 20; $try++) {
            if (@rename($temporary, $file)) {
                if (function_exists('opcache_invalidate')) {
                    @opcache_invalidate($file, true);
                }
                return;
            }
            usleep(10000);
        }
        @unlink($temporary);
        throw new RuntimeException('A file can\'t be replaced.');
    }

    /** Deletes a folder that the updater made itself. Links are removed, never followed. */
    public static function remove(string $folder): void
    {
        if (is_link($folder) || is_file($folder)) {
            @unlink($folder);
            return;
        }
        foreach (is_dir($folder) ? scandir($folder) ?: [] : [] as $name) {
            if ($name !== '.' && $name !== '..') {
                self::remove("$folder/$name");
            }
        }
        @rmdir($folder);
    }

    /** @return list<string> every file in a folder, as paths inside it. Links aren't followed */
    public static function files(string $folder, string $inside = ''): array
    {
        $files = [];
        foreach (is_dir("$folder/$inside") ? scandir("$folder/$inside") ?: [] : [] as $name) {
            $path = ltrim("$inside/$name", '/');
            if ($name === '.' || $name === '..') {
                continue;
            }
            $files = is_dir("$folder/$path") && !is_link("$folder/$path") ? [...$files, ...self::files($folder, $path)] : [...$files, $path];
        }
        return $files;
    }
}
