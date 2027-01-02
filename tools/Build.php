<?php

declare(strict_types=1);

namespace Debrief\Tools;

use Debrief\Update\{Package, Signed};
use RuntimeException;
use ZipArchive;

\defined('DEBRIEF_ROOT') || exit;

/** Sorts the files of the repository into a release, packs and signs it. Used by tools/release.php and by the tests. */
final class Build
{
    /** Only these are part of a release. Tests, tools, documents and designs are not. */
    private const PROGRAM = ['src/', 'slides/', 'lang/', 'pages/'];
    private const BESIDE = ['.htaccess', 'LICENSE', 'CHANGELOG.md', 'bin/names.php'];

    /**
     * @param array<string, string> $files path in the repository and content
     * @return array<string, string> path in the release and content
     */
    public static function sort(array $files, string $oldestSafe): array
    {
        $version = trim($files['VERSION'] ?? '');
        if (!Signed::isVersion($version) || !Signed::isVersion($oldestSafe) || version_compare($oldestSafe, $version, '>')) {
            throw new RuntimeException('VERSION or the oldest safe version is wrong.');
        }
        $release = ["app/active.php" => "<?php exit; ?>\n$version\n", "app/$version/VERSION" => "$version\n"];
        $starters = [];
        foreach ($files as $path => $content) {
            if (str_starts_with($path, 'public/assets/')) {
                $release["public/assets/$version/" . substr($path, 14)] = $content;
            } elseif (str_starts_with($path, 'public/')) {
                $release[$path] = $starters[substr($path, 7)] = $content;
            } elseif (in_array($path, self::BESIDE, true)) {
                $release[$path] = $content;
            } elseif (array_filter(self::PROGRAM, static fn (string $folder): bool => str_starts_with($path, $folder)) !== []) {
                $release["app/$version/$path"] = $content;
            }
        }
        foreach (['public/start.php', 'public/index.php', 'bin/names.php', ".htaccess", "app/$version/src/bootstrap.php", "app/$version/pages/index.php", "public/assets/$version/js/start.js"] as $needed) {
            isset($release[$needed]) || throw new RuntimeException("$needed is missing.");
        }
        foreach (array_keys($release) as $path) {
            Package::isPath($path) || throw new RuntimeException("The name $path isn't allowed in a release.");
        }
        ksort($release);
        ksort($starters);
        $release["app/$version/files.php"] = Package::write(['version' => $version, 'oldest_safe' => $oldestSafe, 'files' => array_map(static fn (string $c): string => hash('sha256', $c), $release), 'starters' => $starters]);
        return $release;
    }

    /** @param array<string, string> $release */
    public static function zip(array $release, string $file): void
    {
        @unlink($file);
        $zip = new ZipArchive();
        $zip->open($file, ZipArchive::CREATE | ZipArchive::EXCL) === true || throw new RuntimeException('The ZIP can\'t be created.');
        foreach ($release as $path => $content) {
            $zip->addFromString($path, $content);
            // The same content always gives the same ZIP. Readable for everybody, as on most hosts.
            $zip->setMtimeName($path, 1767225600);
            $zip->setExternalAttributesName($path, ZipArchive::OPSYS_UNIX, 0100644 << 16);
        }
        $zip->close() || throw new RuntimeException('The ZIP can\'t be written.');
    }

    /** @param array{php: string, security: bool, privacy: string, manual: string, earlier?: list<array<string, mixed>>} $info */
    public static function information(string $version, string $zip, string $oldestSafe, array $info): string
    {
        $json = json_encode(['version' => $version, 'sha256' => hash_file('sha256', $zip), 'size' => filesize($zip), 'php' => $info['php'], 'oldest_safe' => $oldestSafe,
            'security' => $info['security'], 'privacy' => $info['privacy'], 'manual' => $info['manual'], 'earlier' => $info['earlier'] ?? []], JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
        // Installed copies refuse anything larger.
        return strlen($json) <= Signed::MOST_BYTES ? $json : throw new RuntimeException('release.json is too large. Shorten the warnings in CHANGELOG.md.');
    }

    /**
     * The warnings of all earlier versions that have one, newest first. Airlines can skip versions, and
     * must still see them.
     *
     * @return list<array{version: string, security: bool, privacy: string, manual: string}>
     */
    public static function earlier(string $changelog, string $version): array
    {
        preg_match_all('/^## (\d+\.\d+\.\d+)(?: .*)?\r?$/m', $changelog, $found);
        $list = [];
        foreach ($found[1] as $one) {
            if (version_compare($one, $version, '<')) {
                $entry = ['version' => $one] + array_diff_key(self::changes($changelog, $one), ['notes' => 1]);
                $entry['security'] || $entry['privacy'] !== '' || $entry['manual'] !== '' ? $list[] = $entry : null;
            }
        }
        return $list;
    }

    /**
     * The part of CHANGELOG.md about one version, with its three fixed lines.
     *
     * @return array{notes: string, security: bool, privacy: string, manual: string}
     */
    public static function changes(string $changelog, string $version): array
    {
        $changelog = str_replace("\r\n", "\n", $changelog);
        if (!preg_match('/^## ' . preg_quote($version, '/') . '(?: [^\n]*)?\n(.*?)(?=^## |\z)/ms', $changelog, $m)) {
            throw new RuntimeException("CHANGELOG.md has no entry \"## $version\".");
        }
        $line = static function (string $name) use ($m, $version): string {
            preg_match('/^- \*\*' . preg_quote($name, '/') . ':\*\* (.+)$/m', $m[1], $found) || throw new RuntimeException("CHANGELOG.md: version $version needs a line \"- **$name:** ...\", even if the answer is \"None.\"");
            return preg_match('/^none\.?$/i', trim($found[1])) ? '' : trim($found[1]);
        };
        $values = ['security' => $line('Security fixes') !== '', 'privacy' => $line('Privacy changes'), 'manual' => $line('Manual steps')];
        // The console shows plain text, so the marks for bold letters go.
        return ['notes' => trim(str_replace('**', '', $m[1])) . "\n"] + $values;
    }
}
