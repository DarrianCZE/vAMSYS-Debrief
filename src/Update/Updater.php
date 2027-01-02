<?php

declare(strict_types=1);

namespace Debrief\Update;

use DateTimeImmutable;
use DateTimeZone;
use Debrief\Store\Store;
use RuntimeException;

/**
 * Looks for new versions, installs one, and goes back if the installed one was withdrawn. Only staff
 * start this, and nothing is written before the signature and the checksums are checked.
 *
 * Every step is a request of its own and is written down before it starts. All of them can be
 * repeated, so an interrupted update can always be continued or undone. Between switching and the
 * end of the test, app/testing.php names the version before. Its code then stays in charge, see
 * public/start.php, so a broken new version can't stop its own removal.
 */
final readonly class Updater
{
    /** Checking, downloading, saving a copy, switching, testing */
    private const LAST_STEP = 4;
    private const DAY = 86400;
    private const MOST_NOTES = 20000;
    /** Copied before the switch, and put back if the new version doesn't work. */
    private const COPIES = ['settings', 'look', 'secret'];

    /** @param list<string> $keys public keys */
    public function __construct(
        private Store $store,
        /** The Debrief folder */
        private string $root,
        private string $installed,
        private Fetch $fetch,
        private array $keys,
        private int $now,
        private string $timezone = 'UTC',
        private string $php = PHP_VERSION,
        private bool $isRelease = true,
    ) {
    }

    // --- What is installed, and what is new ---------------------------------------------------------

    /** @return array<string, mixed> for the "Version" row of the console */
    public function status(bool $switchedOn = true): array
    {
        $progress = $this->progress();
        $known = $this->store->read('updates') ?? [];
        $time = is_int($known['time'] ?? null) ? $known['time'] : null;
        $when = $time === null ? null : (new DateTimeImmutable("@$time"))->setTimezone(new DateTimeZone($this->timezone));
        $status = [
            'installed' => $this->installed,
            'state' => 'failed',
            'checked' => $when === null ? null : ['day' => $when->format('Y-m-d'), 'time' => $when->format('H:i')],
            'latest' => null,
            'back' => null,
            'due' => false,
            'interrupted' => $progress === null ? null : ['version' => $progress['to'], 'step' => $progress['step'], 'switched' => is_file("$this->root/app/testing.php")],
        ];
        if (!$this->isRelease) {
            return ['state' => 'dev'] + $status;
        }
        if (!$switchedOn) {
            return ['state' => 'off'] + $status;
        }
        $status['due'] = $time === null || $this->now - $time >= self::DAY || $time > $this->now;
        $notes = is_array($known['releases'] ?? null) ? $known['releases'] : [];
        $versions = array_map(strval(...), array_keys($notes));
        $isWithdrawn = $versions !== [] && !in_array($this->installed, $versions, true);
        $signed = is_array($known['signed'] ?? null) ? $known['signed'] : [];
        $latest = is_string($signed['json'] ?? null) && is_string($signed['signature'] ?? null) && Signed::isVersion($versions[0] ?? null) && version_compare($versions[0], $this->installed, '>')
            ? Signed::read($signed['json'], $signed['signature'], $this->keys, $versions[0]) : null;
        if ($latest !== null) {
            $short = implode('.', array_slice(explode('.', $this->php), 0, 2));
            $since = $latest->since($this->installed);
            $status['latest'] = [
                'version' => $latest->version, 'notes' => $this->notesSince($notes), 'security' => $since['security'] || version_compare($latest->oldestSafe, $this->installed, '>'),
                'privacy' => $since['privacy'], 'manual' => $since['manual'], 'php' => version_compare($this->php, $latest->php, '<') ? ['needs' => $latest->php, 'has' => $short] : null,
                'zip' => self::address($latest->version, "debrief-$latest->version.zip"),
            ];
        }
        $back = $isWithdrawn ? $this->earlier($versions) : null;
        $status['back'] = $back === null ? null : ['version' => $back, 'notes' => $notes[$back], 'zip' => self::address($back, "debrief-$back.zip")];
        // A failed check changes nothing, so a withdrawn version stays one.
        $status['state'] = match (true) {
            $isWithdrawn => 'withdrawn',
            ($known['fine'] ?? null) !== true => 'failed',
            $latest !== null => 'new',
            default => 'current',
        };
        return $status;
    }

    /** The notes of every version that the update brings, newest first. @param array<string, string> $notes */
    private function notesSince(array $notes): string
    {
        $new = array_filter($notes, fn (string $text, string $version): bool => $text !== '' && version_compare($version, $this->installed, '>'), ARRAY_FILTER_USE_BOTH);
        return count($new) < 2 ? (string) reset($notes) : implode("\n\n", array_map(static fn (string $version, string $text): string => "## Version $version\n\n" . trim($text), array_keys($new), $new));
    }

    /** The latest earlier version that is still published and safe. @param list<string> $versions newest first */
    private function earlier(array $versions): ?string
    {
        foreach ($versions as $version) {
            if (version_compare($version, $this->installed, '<') && version_compare($version, $this->floor(), '>=')) {
                return $version;
            }
        }
        return null;
    }

    /** The highest "oldest safe version" this installation has seen. It never goes below it. */
    private function floor(): string
    {
        $seen = ($this->store->read('updates') ?? [])['floor'] ?? null;
        $own = Package::read("$this->root/app/$this->installed/files.php")['oldest_safe'] ?? '0.0.0';
        return Signed::isVersion($seen) && version_compare($seen, $own, '>') ? $seen : $own;
    }

    /** Asks GitHub for the list of releases, and for the signed information about a newer one. */
    public function check(): void
    {
        if (!$this->isRelease) {
            return;
        }
        $this->store->alone('updates-check', function (): bool {
            if ($this->progress() === null) {
                @unlink("$this->root/app/testing.php"); // left over if the very last moment of an update was interrupted
            }
            $releases = $this->releases();
            $newest = (string) array_key_first($releases ?? []);
            $signed = null;
            if ($releases !== null && version_compare($newest, $this->installed, '>')) {
                $signed = $this->signed($newest);
                $releases = $signed === null ? null : $releases;
            }
            $old = $this->store->read('updates') ?? [];
            $floor = $this->floor();
            if ($signed !== null && version_compare($signed['info']->oldestSafe, $floor, '>')) {
                $floor = $signed['info']->oldestSafe;
            }
            $found = $releases === null ? [] : ['releases' => $releases, 'signed' => $signed === null ? null : ['json' => $signed['json'], 'signature' => $signed['signature']]];
            $this->store->write('updates', ['time' => $this->now, 'fine' => $releases !== null, 'floor' => $floor] + $found + $old);
            return true;
        });
    }

    /** @return array<string, string>|null version and notes, newest first. null unless the list is complete and valid */
    private function releases(): ?array
    {
        $releases = [];
        for ($page = 1; $page <= 10; $page++) {
            $list = json_decode((string) $this->fetch->text(Address::LIST . "?per_page=100&page=$page", 8 * 1024 * 1024), true, 16);
            if (!is_array($list) || !array_is_list($list)) {
                return null;
            }
            foreach ($list as $entry) {
                if (!is_array($entry) || !is_string($entry['tag_name'] ?? null) || !is_bool($entry['draft'] ?? null) || !is_bool($entry['prerelease'] ?? null)) {
                    return null;
                }
                $version = substr($entry['tag_name'], 1);
                if (!$entry['draft'] && !$entry['prerelease'] && $entry['tag_name'] === "v$version" && Signed::isVersion($version)) {
                    $releases[$version] = is_string($entry['body'] ?? null) ? $entry['body'] : '';
                }
            }
            if (count($list) < 100) {
                uksort($releases, static fn (string $a, string $b): int => version_compare($b, $a));
                $place = 0;
                foreach ($releases as $version => $notes) {
                    // Everything that an update would bring, and a few versions to go back to.
                    $releases[$version] = $place++ < 10 || version_compare((string) $version, $this->installed, '>') ? self::shorten($notes) : '';
                }
                return $releases === [] ? null : $releases;
            }
        }
        return null;
    }

    private static function shorten(string $notes): string
    {
        $notes = str_replace("\r\n", "\n", $notes);
        return strlen($notes) <= self::MOST_NOTES ? $notes : substr($notes, 0, (int) strrpos(substr($notes, 0, self::MOST_NOTES), "\n"));
    }

    /** @return array{json: string, signature: string, info: Signed}|null */
    private function signed(string $version): ?array
    {
        $json = $this->fetch->text(self::address($version, 'release.json'), Signed::MOST_BYTES);
        $signature = $json === null ? null : $this->fetch->text(self::address($version, 'release.json.sig'), 1000);
        $info = $json === null || $signature === null ? null : Signed::read($json, $signature, $this->keys, $version);
        return $info === null ? null : ['json' => $json, 'signature' => $signature, 'info' => $info];
    }

    private static function address(string $version, string $file): string
    {
        return Address::FILES . "v$version/$file";
    }

    // --- Installing -----------------------------------------------------------------------------------

    public function isRunning(): bool
    {
        return $this->progress() !== null;
    }

    /**
     * Writes down what is about to happen. Only a version that the console offers can be installed.
     *
     * @param list<string> $problems what the security check finds already now
     */
    public function start(string $version, array $problems): bool
    {
        return $this->store->alone('update', function () use ($version, $problems): bool {
            $status = $this->status();
            $offered = [$status['state'] === 'new' || $status['state'] === 'withdrawn' ? $status['latest']['version'] ?? null : null, $status['back']['version'] ?? null];
            if ($this->progress() !== null || !in_array($version, $offered, true)) {
                return false;
            }
            $this->store->write('update', ['from' => $this->installed, 'to' => $version, 'step' => 0, 'problems' => $problems, 'made' => false]);
            return true;
        }) ?? false;
    }

    /**
     * Does one step. An answer with "step" says which one comes next, one with "result" that it is over.
     *
     * @param bool|null $works for the last step: whether the browser could open the new version
     * @param list<string> $problems for the last step: what the security check finds now
     * @return array<string, mixed>
     */
    public function step(?bool $works = null, array $problems = []): array
    {
        return $this->store->alone('update', function () use ($works, $problems): array {
            $p = $this->progress();
            if ($p === null) {
                return ['result' => 'undone', 'version' => $this->status()];
            }
            try {
                $over = match ($p['step']) {
                    0 => $this->prepare($p),
                    1 => $this->download($p),
                    2 => $this->copySettings(),
                    3 => $this->switch($p),
                    self::LAST_STEP => $this->test($p, $works, $problems),
                };
            } catch (RuntimeException) {
                $over = $this->undone($p, 'Your server didn’t allow a file to be written.');
            }
            if ($over !== null) {
                return $over;
            }
            $this->note(['step' => $p['step'] + 1]);
            return ['step' => $p['step'] + 1];
        }) ?? ['busy' => true];
    }

    /** @return array<string, mixed> */
    public function undo(): array
    {
        return $this->store->alone('update', function (): array {
            $p = $this->progress();
            return $p === null ? ['result' => 'undone', 'version' => $this->status()] : $this->undone($p);
        }) ?? ['busy' => true];
    }

    /** @param array<string, mixed> $p @return array<string, mixed>|null */
    private function prepare(array $p): ?array
    {
        if (!Signed::canCheck()) {
            return $this->undone($p, 'PHP’s sodium extension is missing, so the download can’t be checked.');
        }
        if (!class_exists(\ZipArchive::class) || !$this->mayWrite($p['from'])) {
            return ['result' => 'readonly'] + $this->undone($p);
        }
        $json = $this->fetch->text(self::address($p['to'], 'release.json'), Signed::MOST_BYTES);
        $signature = $this->fetch->text(self::address($p['to'], 'release.json.sig'), 1000);
        if ($json === null || $signature === null) {
            return $this->undone($p, 'GitHub didn’t answer. Try again later.');
        }
        $info = Signed::read($json, $signature, $this->keys, $p['to']);
        if ($info === null) {
            return ['result' => 'fake'] + $this->undone($p);
        }
        if (version_compare($this->php, $info->php, '<')) {
            return $this->undone($p, "It needs PHP $info->php.");
        }
        if (version_compare($info->version, $this->floor(), '<')) {
            return $this->undone($p, 'That version is no longer safe.');
        }
        $space = function_exists('disk_free_space') ? @disk_free_space($this->root) : false;
        if ($space !== false && $space < 6 * $info->size + 20 * 1024 * 1024) {
            return $this->undone($p, 'There isn’t enough free space on your server.');
        }
        $this->note(['sha256' => $info->sha256, 'size' => $info->size]);
        return null;
    }

    /** @param array<string, mixed> $p @return array<string, mixed>|null */
    private function download(array $p): ?array
    {
        $zip = $this->zip();
        if (!$this->fetch->file(self::address($p['to'], "debrief-$p[to].zip"), $zip, $p['size']) || @filesize($zip) !== $p['size']) {
            return $this->undone($p, 'The download was incomplete.');
        }
        if (!hash_equals($p['sha256'], (string) hash_file('sha256', $zip))) {
            return ['result' => 'fake'] + $this->undone($p);
        }
        // What is there already comes from an earlier try, or from the version before this one.
        $this->note(['made' => true]);
        $this->removeNew($p['to']);
        if (!Package::unpack($zip, $this->root, $p['to'])) {
            return ['result' => 'fake'] + $this->undone($p);
        }
        @unlink($zip);
        return null;
    }

    private function copySettings(): null
    {
        foreach (self::COPIES as $name) {
            $data = $this->store->read($name);
            $data === null ? $this->store->delete("update-$name") : $this->store->write("update-$name", $data);
        }
        return null;
    }

    /** @param array<string, mixed> $p */
    private function switch(array $p): null
    {
        Package::put("$this->root/app/testing.php", self::number($p['from']));
        $this->putStarters($p['from'], $p['to']);
        // From here on, every new request runs the new version.
        Package::put("$this->root/app/active.php", self::number($p['to']));
        return null;
    }

    /** @param array<string, mixed> $p @param list<string> $problems @return array<string, mixed> */
    private function test(array $p, ?bool $works, array $problems): array
    {
        if ($works !== true) {
            return $this->undone($p, 'The new version didn’t start.');
        }
        $new = array_values(array_diff($problems, $p['problems']));
        if ($new !== []) {
            return $this->undone($p, $new[0]);
        }
        $files = $this->tidyUp($p['from'], $p['to']);
        $this->store->delete('update-secret'); // a copy that staff can't see must not stay
        $this->store->delete('update');
        @unlink("$this->root/app/testing.php");
        $version = (new self($this->store, $this->root, $p['to'], $this->fetch, $this->keys, $this->now, $this->timezone, $this->php))->status();
        return ['version' => $version] + ($files === [] ? ['result' => 'installed'] : ['result' => 'files', 'files' => $files]);
    }

    /** Puts everything back as it was. @param array<string, mixed> $p @return array<string, mixed> */
    private function undone(array $p, string $reason = ''): array
    {
        if ($p['step'] >= 3) {
            Package::put("$this->root/app/active.php", self::number($p['from']));
            $this->putStarters($p['to'], $p['from']);
            foreach (self::COPIES as $name) {
                $data = $this->store->read("update-$name");
                if ($data !== null) {
                    $this->store->write($name, $data);
                }
            }
        }
        if ($p['made']) {
            $this->removeNew($p['to']);
        }
        @unlink($this->zip());
        $this->store->delete('update-secret');
        $this->store->delete('update');
        @unlink("$this->root/app/testing.php");
        $version = (new self($this->store, $this->root, $p['from'], $this->fetch, $this->keys, $this->now, $this->timezone, $this->php))->status();
        return ['result' => 'undone', 'reason' => $reason, 'version' => $version];
    }

    // --- Files ------------------------------------------------------------------------------------------

    /** The small files in public/ that start a version. One that somebody changed is left alone. */
    private function putStarters(string $old, string $new): void
    {
        $before = Package::read("$this->root/app/$old/files.php");
        $after = Package::read("$this->root/app/$new/files.php") ?? throw new RuntimeException('The list of files is missing.');
        foreach ($after['starters'] as $path => $content) {
            $file = "$this->root/public/$path";
            $now = is_file($file) ? hash_file('sha256', $file) : null;
            $isOurs = $now === null || $now === ($before['files']["public/$path"] ?? null);
            if (Package::isStarter($path) && $isOurs && $now !== hash('sha256', $content)) {
                Package::put($file, $content);
            }
        }
    }

    /**
     * Deletes older versions, except the one before this, and files in public/ that are no longer
     * needed. Only what is on a release's own list and unchanged is deleted.
     *
     * @return list<string> everything else
     */
    private function tidyUp(string $from, string $to): array
    {
        $reported = [];
        $delete = function (string $path, ?string $print) use (&$reported): void {
            $file = "$this->root/$path";
            if (!is_file($file)) {
                return;
            }
            if ($print !== null && !is_link($file) && hash_file('sha256', $file) === $print) {
                @unlink($file);
            } else {
                $reported[] = $path;
            }
        };
        foreach (scandir("$this->root/app") ?: [] as $version) {
            if (!Signed::isVersion($version) || $version === $from || $version === $to) {
                continue;
            }
            $list = Package::read("$this->root/app/$version/files.php")['files'] ?? [];
            foreach (["app/$version", "public/assets/$version"] as $folder) {
                foreach (Package::files("$this->root/$folder") as $file) {
                    $path = "$folder/$file";
                    $path === "app/$version/files.php" || $delete($path, $list[$path] ?? null);
                }
                @unlink("$this->root/app/$version/files.php");
                $this->removeEmpty("$this->root/$folder");
            }
        }
        $old = Package::read("$this->root/app/$from/files.php");
        $new = Package::read("$this->root/app/$to/files.php");
        foreach (array_keys($old['starters'] ?? []) as $path) {
            if (!isset($new['starters'][$path])) {
                $delete("public/$path", $old['files']["public/$path"] ?? null);
            }
        }
        foreach (Package::files("$this->root/public") as $file) {
            $path = "public/$file";
            $known = $new['files'][$path] ?? $old['files'][$path] ?? null;
            // Hosts keep their own files there, for example for certificates.
            if (!in_array($path, $reported, true) && !str_starts_with($file, '.well-known/') && ($known === null || hash_file('sha256', "$this->root/$path") !== $known)) {
                $reported[] = $path;
            }
        }
        sort($reported);
        return array_slice($reported, 0, 200);
    }

    private function removeEmpty(string $folder): void
    {
        foreach (is_dir($folder) && !is_link($folder) ? scandir($folder) ?: [] : [] as $name) {
            if ($name !== '.' && $name !== '..' && is_dir("$folder/$name")) {
                $this->removeEmpty("$folder/$name");
            }
        }
        @rmdir($folder);
    }

    private function removeNew(string $version): void
    {
        Package::remove("$this->root/app/$version");
        Package::remove("$this->root/public/assets/$version");
    }

    /** Tries it, because permissions alone don't tell the truth on every host. */
    private function mayWrite(string $from): bool
    {
        $folders = ['app', 'public', 'public/assets'];
        foreach (array_keys(Package::read("$this->root/app/$from/files.php")['starters'] ?? []) as $path) {
            $folders[] = rtrim('public/' . dirname($path), '/.');
        }
        foreach (array_unique($folders) as $folder) {
            $file = "$this->root/$folder/.write-test-" . bin2hex(random_bytes(6)) . '.tmp';
            if (@file_put_contents($file, '') === false) {
                return false;
            }
            @unlink($file);
        }
        return true;
    }

    private function zip(): string
    {
        return $this->store->folder . '/update.zip';
    }

    private static function number(string $version): string
    {
        return "<?php exit; ?>\n$version\n";
    }

    // --- Progress ---------------------------------------------------------------------------------------

    /** @return array<string, mixed>|null */
    private function progress(): ?array
    {
        $p = $this->store->read('update');
        $fine = $p !== null && Signed::isVersion($p['from'] ?? null) && Signed::isVersion($p['to'] ?? null) && $p['from'] !== $p['to'] && is_int($p['step'] ?? null) && $p['step'] >= 0 && $p['step'] <= self::LAST_STEP
            && is_array($p['problems'] ?? null) && is_bool($p['made'] ?? null) && ($p['step'] === 0 || (is_string($p['sha256'] ?? null) && is_int($p['size'] ?? null)));
        return $fine ? $p : null;
    }

    /** @param array<string, mixed> $values */
    private function note(array $values): void
    {
        $this->store->write('update', $values + ($this->store->read('update') ?? []));
    }
}
