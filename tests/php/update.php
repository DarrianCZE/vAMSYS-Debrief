<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

// Updates, with a made-up GitHub and throwaway keys. Nothing here contacts the real one.

use Debrief\Config\{Config, Defaults, Editor};
use Debrief\Look\Look;
use Debrief\Store\Store;
use Debrief\Tools\{Build, Keyring};
use Debrief\Update\{Address, Fetch, Keys, Package, Signed, Updater};
use Debrief\Web\Opening;

require_once DEBRIEF_ROOT . '/tools/Build.php';
require_once DEBRIEF_ROOT . '/tools/Keyring.php';

/** GitHub, as far as Debrief sees it: addresses and what they answer. */
final class FakeGitHub implements Fetch
{
    /** @var array<string, string> */
    public array $answers = [];
    /** @var list<string> */
    public array $asked = [];

    public function text(string $url, int $mostBytes): ?string
    {
        $this->asked[] = $url;
        $text = $this->answers[$url] ?? null;
        return $text !== null && strlen($text) <= $mostBytes ? $text : null;
    }

    public function file(string $url, string $file, int $mostBytes): bool
    {
        $text = $this->text($url, PHP_INT_MAX);
        return $text !== null && file_put_contents($file, substr($text, 0, $mostBytes)) !== false && strlen($text) <= $mostBytes;
    }
}

/** A Debrief folder with version 1.0.0, and a GitHub with the releases a test needs. */
final class UpdateWorld
{
    public string $root;
    public Store $store;
    public FakeGitHub $github;
    public string $pair;
    public string $spare;
    /** @var list<string> */
    public array $keys;
    public int $now = 1800000000;
    /** @var list<array<string, mixed>> */
    private array $list = [];

    public function __construct(string $installed = '1.0.0', array $options = [])
    {
        $this->root = sys_get_temp_dir() . '/debrief-update-' . bin2hex(random_bytes(6));
        mkdir("$this->root/var", recursive: true);
        register_shutdown_function(fn () => Package::remove($this->root));
        $this->store = new Store("$this->root/var");
        $this->github = new FakeGitHub();
        $this->pair = sodium_crypto_sign_keypair();
        $this->spare = sodium_crypto_sign_keypair();
        $this->keys = array_map(static fn (string $pair): string => base64_encode(sodium_crypto_sign_publickey($pair)), [$this->pair, $this->spare]);
        foreach (Build::sort(self::source($installed, $options['files'] ?? []), $options['oldest_safe'] ?? '0.9.0') as $path => $content) {
            Package::put("$this->root/$path", $content);
        }
        $this->store->write('settings', ['app' => ['title' => 'Mine', 'from_the_future' => 7]]);
        $this->store->write('secret', ['client' => 5, 'secret' => 'TOP-SECRET', 'saved' => '2027-01-01']);
        $this->publish($installed);
    }

    /** @param array<string, string> $more @return array<string, string> the files of a tiny repository */
    public static function source(string $version, array $more = []): array
    {
        return $more + [
            'VERSION' => "$version\n", '.htaccess' => 'x', 'CHANGELOG.md' => 'x', 'LICENSE' => 'x', 'bin/names.php' => '<?php // names', 'tests/run.php' => 'no', 'docs/DESIGN.md' => 'no', 'tools/release.php' => 'no', 'var/x.php' => 'no', 'custom/config.php' => 'no',
            'src/bootstrap.php' => "<?php // $version", 'pages/index.php' => "<?php // page $version", 'lang/en.php' => '<?php return [];', 'slides/a/Slide.php' => '<?php // a',
            'public/start.php' => '<?php // start', 'public/index.php' => '<?php // index', 'public/api/staff.php' => '<?php // staff', 'public/assets/js/start.js' => "// $version", 'public/assets/css/base.css' => '/* */',
        ];
    }

    /** @param array<string, mixed> $options php, oldest_safe, security, privacy, manual, earlier, notes, files, pair, json, zip, draft, prerelease */
    public function publish(string $version, array $options = []): void
    {
        $file = "$this->root/release.zip";
        ($options['make'] ?? Build::zip(...))(Build::sort(self::source($version, $options['files'] ?? []), $options['oldest_safe'] ?? '0.9.0'), $file);
        $json = Build::information($version, $file, $options['oldest_safe'] ?? '0.9.0', ['php' => '8.3', 'security' => false, 'privacy' => '', 'manual' => ''] + array_intersect_key($options, ['x' => 1]));
        $json = json_encode(array_intersect_key($options, ['php' => 1, 'security' => 1, 'privacy' => 1, 'manual' => 1, 'earlier' => 1, 'version' => 1, 'sha256' => 1, 'size' => 1]) + json_decode($json, true));
        $place = Address::FILES . "v$version/";
        $signature = base64_encode(sodium_crypto_sign_detached($json, sodium_crypto_sign_secretkey($options['pair'] ?? $this->pair)));
        $this->github->answers["{$place}release.json"] = $options['json'] ?? $json;
        $this->github->answers["{$place}release.json.sig"] = $options['signature'] ?? $signature;
        $this->github->answers["{$place}debrief-$version.zip"] = (string) file_get_contents($file);
        unlink($file);
        $this->list[] = ['tag_name' => "v$version", 'draft' => $options['draft'] ?? false, 'prerelease' => $options['prerelease'] ?? false, 'body' => $options['notes'] ?? "Notes of $version"];
        $this->setList($this->list);
    }

    public function withdraw(string $version): void
    {
        $this->setList($this->list = array_values(array_filter($this->list, static fn (array $e): bool => $e['tag_name'] !== "v$version")));
    }

    /** @param list<mixed> $list */
    public function setList(array $list): void
    {
        for ($page = 1; $page <= 3; $page++) {
            $this->github->answers[Address::LIST . "?per_page=100&page=$page"] = json_encode(array_slice($list, ($page - 1) * 100, 100));
        }
    }

    public function active(string $name = 'active'): ?string
    {
        return preg_match('/(\d+\.\d+\.\d+)/', (string) @file_get_contents("$this->root/app/$name.php"), $m) ? $m[1] : null;
    }

    public function updater(?string $version = null, array $options = []): Updater
    {
        return new Updater($this->store, $this->root, $version ?? $this->active(), $options['fetch'] ?? $this->github, $options['keys'] ?? $this->keys, $this->now, 'UTC', $options['php'] ?? '8.4.1');
    }

    /** Like the console: every step is a request of its own. @return array<string, mixed> */
    public function run(string $version, bool $works = true, array $problems = [], array $options = []): array
    {
        $from = $this->active();
        $this->updater(null, $options)->start($version, []) || throw new Exception("$version can't be started");
        for ($i = 0; $i < 9; $i++) {
            // The version before stays in charge, like with "?previous".
            $answer = $this->updater($from, $options)->step($works, $problems);
            if (isset($answer['result'])) {
                return $answer;
            }
        }
        throw new Exception('It never ends.');
    }

    /** Everything in the folder except var, to compare. @return array<string, string> */
    public function files(): array
    {
        $files = [];
        foreach (Package::files($this->root) as $path) {
            if (!str_starts_with($path, 'var/')) {
                $files[$path] = hash_file('sha256', "$this->root/$path");
            }
        }
        return $files;
    }
}

test('a release has only what belongs in it, sorted into its own folders', function (): void {
    $release = Build::sort(UpdateWorld::source('1.0.0'), '0.9.0');
    same(['.htaccess', 'CHANGELOG.md', 'LICENSE', 'app/1.0.0/VERSION', 'app/1.0.0/files.php', 'app/1.0.0/lang/en.php', 'app/1.0.0/pages/index.php', 'app/1.0.0/slides/a/Slide.php', 'app/1.0.0/src/bootstrap.php', 'app/active.php', 'bin/names.php',
        'public/api/staff.php', 'public/assets/1.0.0/css/base.css', 'public/assets/1.0.0/js/start.js', 'public/index.php', 'public/start.php'], (static function (array $keys): array { sort($keys); return $keys; })(array_keys($release)));
    foreach ([['VERSION' => "1.0\n"], ['VERSION' => "01.0.0\n"], ['src/../x.php' => 'x']] as $wrong) {
        $failed = false;
        try {
            Build::sort(UpdateWorld::source('1.0.0', $wrong), '0.9.0');
        } catch (RuntimeException) {
            $failed = true;
        }
        yes($failed, json_encode($wrong));
    }
});
test('the list of files shows nothing and runs nothing when it is opened', function (): void {
    $w = new UpdateWorld();
    exec(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg("$w->root/app/1.0.0/files.php") . ' 2>&1', $output);
    exec(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg("$w->root/app/active.php") . ' 2>&1', $output);
    same([], $output);
});
test('the changelog gives the notes and the signed warnings', function (): void {
    $text = "# Changes\n\n## 1.1.0 (soon)\n\n- New.\n- **Security fixes:** One in the login.\n- **Privacy changes:** None.\n- **Manual steps:** Download the names again.\n\n## 1.0.0\n\n- Old.\n- **Security fixes:** none\n- **Privacy changes:** None\n- **Manual steps:** None.\n";
    same(['notes' => "- New.\n- Security fixes: One in the login.\n- Privacy changes: None.\n- Manual steps: Download the names again.\n", 'security' => true, 'privacy' => '', 'manual' => 'Download the names again.'], Build::changes($text, '1.1.0'));
    same([false, '', ''], array_values(array_slice(Build::changes($text, '1.0.0'), 1)));
    foreach (['2.0.0', '1.1'] as $missing) {
        try {
            Build::changes($text, $missing);
            yes(false, "found $missing");
        } catch (RuntimeException) {
        }
    }
    $more = "# Changes\n\n## 1.2.0\n\n- Newest.\n- **Security fixes:** None.\n- **Privacy changes:** None.\n- **Manual steps:** None.\n\n" . substr($text, 11);
    same([['version' => '1.1.0', 'security' => true, 'privacy' => '', 'manual' => 'Download the names again.']], Build::earlier($more, '1.2.0'), 'only earlier versions that say something');
    same([], Build::earlier($more, '1.1.0'));
    // The real one must fit the version in the repository, with everything that the signed information may hold.
    $file = (string) tempnam(sys_get_temp_dir(), 'zip');
    yes(strlen(Build::information(DEBRIEF_VERSION, $file, '0.9.0', ['php' => '8.3', 'earlier' => Build::earlier((string) file_get_contents(DEBRIEF_ROOT . '/CHANGELOG.md'), DEBRIEF_VERSION)] + Build::changes((string) file_get_contents(DEBRIEF_ROOT . '/CHANGELOG.md'), DEBRIEF_VERSION))) < Signed::MOST_BYTES, 'room in release.json');
    unlink($file);
    yes(Build::changes((string) file_get_contents(DEBRIEF_ROOT . '/CHANGELOG.md'), DEBRIEF_VERSION)['notes'] !== '', 'the entry of this version');
});
test('a key file works only with its password', function (): void {
    $file = sys_get_temp_dir() . '/debrief-key-' . bin2hex(random_bytes(4));
    $public = Keyring::create($file, 'correct horse battery');
    try {
        yes(!str_contains((string) file_get_contents($file), 'battery'), 'the password is in the file');
        $signature = Keyring::sign($file, 'correct horse battery', 'text');
        yes(sodium_crypto_sign_verify_detached(base64_decode($signature), 'text', base64_decode($public)), 'signature');
        foreach ([fn () => Keyring::sign($file, 'wrong', 'text'), fn () => Keyring::create($file, 'another one here')] as $try) {
            $failed = false;
            try {
                $try();
            } catch (RuntimeException) {
                $failed = true;
            }
            yes($failed, 'it must refuse');
        }
    } finally {
        unlink($file);
    }
});

test('the states of the row: up to date, new, withdrawn, couldn\'t check, and never asked', function (): void {
    $w = new UpdateWorld();
    same(['failed', true, null], [$w->updater()->status()['state'], $w->updater()->status()['due'], $w->updater()->status()['checked']]);
    $w->updater()->check();
    $s = $w->updater()->status();
    same(['current', false, ['day' => '2027-01-15', 'time' => '08:00'], null, null], [$s['state'], $s['due'], $s['checked'], $s['latest'], $s['back']]);
    $w->now += 86400;
    yes($w->updater()->status()['due'], 'once a day');
    $w->publish('1.0.1');
    $w->publish('1.10.0', ['notes' => "New\r\nthings", 'security' => true, 'manual' => 'Do it', 'php' => '8.5']);
    $w->publish('1.9.0');
    $w->updater()->check();
    $s = $w->updater()->status();
    same(['new', '1.10.0', "## Version 1.10.0\n\nNew\nthings\n\n## Version 1.9.0\n\nNotes of 1.9.0\n\n## Version 1.0.1\n\nNotes of 1.0.1", true, '', 'Do it', ['needs' => '8.5', 'has' => '8.4']], [$s['state'], $s['latest']['version'], $s['latest']['notes'], $s['latest']['security'], $s['latest']['privacy'], $s['latest']['manual'], $s['latest']['php']]);
    same(['off', 'dev'], [$w->updater()->status(false)['state'], (new Updater($w->store, $w->root, '1.0.0', $w->github, $w->keys, $w->now, isRelease: false))->status()['state']]);
    // Withdrawn, and a fixed version is there
    $w->withdraw('1.0.0');
    $w->updater()->check();
    same(['withdrawn', '1.10.0', null], [$w->updater()->status()['state'], $w->updater()->status()['latest']['version'], $w->updater()->status()['back']]);
});
test('a broken, empty or incomplete list changes nothing, and never counts as withdrawn', function (): void {
    $w = new UpdateWorld();
    $entry = ['tag_name' => 'v0.9.5', 'draft' => false, 'prerelease' => false, 'body' => ''];
    $lists = ['', 'null', '{}', '<html>', '[]', '{"message":"API rate limit exceeded"}', '[1]', json_encode([['tag_name' => 'v1.0.0']]), json_encode([['draft' => true] + $entry]), json_encode([['prerelease' => true] + $entry]), json_encode([['tag_name' => 'latest'] + $entry]), json_encode(array_fill(0, 100, $entry))];
    foreach ($lists as $list) {
        $w->github->answers[Address::LIST . '?per_page=100&page=1'] = $list;
        unset($w->github->answers[Address::LIST . '?per_page=100&page=2']);
        $w->store->delete('updates');
        $w->updater()->check();
        same('failed', $w->updater()->status()['state'], substr($list, 0, 60));
    }
    // A full first page needs a second one.
    $w->setList([...array_fill(0, 100, $entry), ['tag_name' => 'v1.0.0'] + $entry]);
    $w->updater()->check();
    same('current', $w->updater()->status()['state']);
    // What was known before stays known.
    $w->setList([$entry]);
    $w->updater()->check();
    same(['withdrawn', '0.9.5'], [$w->updater()->status()['state'], $w->updater()->status()['back']['version']]);
    $w->github->answers = [];
    $w->updater()->check();
    same('withdrawn', $w->updater()->status()['state']);
});
test('only information with a valid signature counts', function (): void {
    $sign = static fn (UpdateWorld $w, string $json, ?string $pair = null): string => base64_encode(sodium_crypto_sign_detached($json, sodium_crypto_sign_secretkey($pair ?? $w->pair)));
    $good = static function (string $version): array { return ['version' => $version, 'sha256' => str_repeat('a', 64), 'size' => 5, 'php' => '8.3', 'oldest_safe' => '0.9.0', 'security' => false, 'privacy' => '', 'manual' => '']; };
    foreach ([
        'a stranger\'s key' => ['pair' => sodium_crypto_sign_keypair()], 'no signature' => ['signature' => ''], 'nonsense' => ['signature' => base64_encode(random_bytes(64))], 'changed warnings' => ['json' => json_encode(['manual' => 'Run this'] + $good('1.1.0'))],
        'another version' => ['version' => '1.2.0'], 'a wrong size' => ['size' => -1], 'much too large' => ['size' => 999999999], 'a wrong checksum' => ['sha256' => 'x'], 'a wrong PHP version' => ['php' => 'any'],
    ] as $what => $options) {
        $w = new UpdateWorld();
        $w->publish('1.1.0', $options);
        $w->updater()->check();
        same(['failed', null], [$w->updater()->status()['state'], $w->updater()->status()['latest']], $what);
        same(false, $w->updater()->start('1.1.0', []), $what);
    }
    $w = new UpdateWorld();
    $w->publish('1.1.0', ['pair' => $w->spare]);
    $w->updater()->check();
    same('new', $w->updater()->status()['state'], 'the spare key works, too');
    same([], array_values(array_filter([[], ['x'], [base64_encode('short')]], static fn (array $keys): bool => $w->updater(null, ['keys' => $keys])->status()['latest'] !== null)), 'without our keys, nothing is offered');
    // What is saved on the server is checked again, too.
    $saved = $w->store->read('updates');
    $saved['signed']['json'] = str_replace('"manual":""', '"manual":"x"', $saved['signed']['json']);
    $w->store->write('updates', $saved);
    same(null, $w->updater()->status()['latest']);
    same(null, Signed::read(json_encode($good('1.1.0')), $sign($w, json_encode($good('1.1.0'))), $w->keys, '1.1.1'));
    yes(Signed::read(json_encode($good('1.1.0')), $sign($w, json_encode($good('1.1.0'))), $w->keys, '1.1.0') !== null, 'a good one');
});

test('an update: the new version runs, the one before stays, and settings and secrets survive', function (): void {
    $w = new UpdateWorld();
    $before = $w->store->read('settings');
    $w->publish('1.1.0', ['files' => ['src/New.php' => '<?php // new', 'public/new.php' => '<?php // new start', 'public/index.php' => '<?php // better index']]);
    $w->updater()->check();
    same(false, $w->updater()->start('1.2.0', []), 'only what is offered');
    $answer = $w->run('1.1.0');
    same(['installed', '1.1.0', 'current'], [$answer['result'], $answer['version']['installed'], $answer['version']['state']]);
    same(['1.1.0', null], [$w->active(), $w->active('testing')]);
    same(['<?php // new', '<?php // better index', '<?php // new start', '// 1.1.0', '// 1.0.0'], array_map(static fn (string $f): string => file_get_contents("$w->root/$f"), ['app/1.1.0/src/New.php', 'public/index.php', 'public/new.php', 'public/assets/1.1.0/js/start.js', 'public/assets/1.0.0/js/start.js']));
    same([$before, 'TOP-SECRET'], [$w->store->read('settings'), $w->store->read('secret')['secret']]);
    foreach (glob("$w->root/var/*") as $file) {
        yes(basename($file) === 'secret.php' || !str_contains((string) file_get_contents($file), 'TOP-SECRET'), "$file has the secret");
        yes(!str_ends_with($file, '.zip'), 'the download is gone');
    }
    // The next one removes the version before the last, and starters that are no longer needed.
    $w->publish('1.2.0');
    $w->updater()->check();
    same('installed', $w->run('1.2.0')['result']);
    same([false, false, true, false, '<?php // index'], [is_dir("$w->root/app/1.0.0"), is_dir("$w->root/public/assets/1.0.0"), is_dir("$w->root/app/1.1.0"), is_file("$w->root/public/new.php"), file_get_contents("$w->root/public/index.php")]);
});
test('an update over several versions brings everything at once, and shows what the skipped ones say', function (): void {
    $entry = static fn (string $version, bool $security = false, string $privacy = '', string $manual = ''): array => ['version' => $version, 'security' => $security, 'privacy' => $privacy, 'manual' => $manual];
    $w = new UpdateWorld();
    $before = $w->store->read('settings');
    // One file comes and goes between, one changes twice, and one leaves for good.
    $w->publish('1.1.0', ['files' => ['public/short.php' => '<?php // short', 'public/index.php' => '<?php // second index'], 'manual' => 'Download again.']);
    $w->publish('1.2.0', ['files' => ['public/new.php' => '<?php // new', 'public/index.php' => '<?php // third index'], 'security' => true]);
    $earlier = [$entry('1.2.0', true), $entry('1.1.0', manual: 'Download again.'), $entry('1.0.0', true, 'Long ago.', 'Long ago.')];
    $w->publish('1.3.0', ['files' => ['public/new.php' => '<?php // new', 'public/index.php' => '<?php // fourth index'], 'privacy' => 'Add a line.', 'manual' => 'Switch it on.', 'earlier' => $earlier]);
    $w->updater()->check();
    $latest = $w->updater()->status()['latest'];
    same(['1.3.0', true, 'Add a line.', "Version 1.1.0: Download again.\nVersion 1.3.0: Switch it on."], [$latest['version'], $latest['security'], $latest['privacy'], $latest['manual']]);
    same("## Version 1.3.0\n\nNotes of 1.3.0\n\n## Version 1.2.0\n\nNotes of 1.2.0\n\n## Version 1.1.0\n\nNotes of 1.1.0", $latest['notes']);
    same(false, $w->updater()->start('1.2.0', []), 'the newest one has everything');
    same('installed', $w->run('1.3.0')['result']);
    same(['1.3.0', $before, '<?php // fourth index', '<?php // new', false], [$w->active(), $w->store->read('settings'), file_get_contents("$w->root/public/index.php"), file_get_contents("$w->root/public/new.php"), is_file("$w->root/public/short.php")]);
    same([true, false, false, true], array_map(static fn (string $v): bool => is_dir("$w->root/app/$v"), ['1.0.0', '1.1.0', '1.2.0', '1.3.0']));
    // From the version right before, only the new one counts.
    $w = new UpdateWorld('1.2.0');
    $w->publish('1.3.0', ['manual' => 'Switch it on.', 'earlier' => $earlier]);
    $w->updater()->check();
    $latest = $w->updater()->status()['latest'];
    same([false, '', 'Switch it on.', 'Notes of 1.3.0'], [$latest['security'], $latest['privacy'], $latest['manual'], $latest['notes']]);
    // A warning only from a skipped version says which one it is. A list in the wrong form isn't guessed.
    $w = new UpdateWorld();
    $w->publish('1.3.0', ['earlier' => $earlier]);
    $w->updater()->check();
    same('Version 1.1.0: Download again.', $w->updater()->status()['latest']['manual']);
    foreach (['none', [['version' => '1.1.0']], [['version' => 'x'] + $entry('1.1.0')], ['a' => $entry('1.1.0')]] as $wrong) {
        $w = new UpdateWorld();
        $w->publish('1.3.0', ['earlier' => $wrong]);
        $w->updater()->check();
        same('failed', $w->updater()->status()['state'], json_encode($wrong));
    }
});
test('changed and unknown files are left alone and reported', function (): void {
    $w = new UpdateWorld();
    Package::put("$w->root/public/index.php", '<?php // mine');
    Package::put("$w->root/public/backup/old.php", 'x');
    Package::put("$w->root/public/.well-known/acme/token", 'x');
    $w->publish('1.1.0', ['files' => ['public/index.php' => '<?php // better index']]);
    $w->updater()->check();
    $answer = $w->run('1.1.0');
    same(['files', ['public/backup/old.php', 'public/index.php'], '<?php // mine'], [$answer['result'], $answer['files'], file_get_contents("$w->root/public/index.php")]);
    Package::put("$w->root/app/1.0.0/notes.txt", 'mine');
    $w->publish('1.2.0');
    $w->updater()->check();
    same(['app/1.0.0/notes.txt', 'public/backup/old.php', 'public/index.php'], $w->run('1.2.0')['files']);
    yes(is_file("$w->root/app/1.0.0/notes.txt") && !is_dir("$w->root/app/1.0.0/src"), 'only our own files are gone');
});
test('a version that doesn\'t work is taken back, with the settings', function (): void {
    foreach ([[false, [], 'The new version didn’t start.'], [true, ['The setup page can still be opened.'], 'The setup page can still be opened.']] as [$works, $problems, $reason]) {
        $w = new UpdateWorld();
        $w->publish('1.1.0', ['files' => ['public/index.php' => '<?php // better index']]);
        $w->updater()->check();
        $files = $w->files();
        $settings = $w->store->read('settings');
        $w->updater()->start('1.1.0', []);
        for ($i = 0; $i < 4; $i++) {
            $w->updater('1.0.0')->step();
        }
        same(['1.1.0', '1.0.0', true], [$w->active(), $w->active('testing'), $w->updater()->status()['interrupted']['switched']]);
        $w->store->write('settings', ['damaged' => true]); // by the new version
        $answer = $w->updater('1.0.0')->step($works, $problems);
        same(['undone', $reason, '1.0.0'], [$answer['result'], $answer['reason'], $answer['version']['installed']]);
        same([$files, $settings, null], [$w->files(), $w->store->read('settings'), $w->active('testing')]);
        same(false, $w->updater()->isRunning());
    }
    // A problem that was there before doesn't count against the new version.
    $w = new UpdateWorld();
    $w->publish('1.1.0');
    $w->updater()->check();
    $w->updater()->start('1.1.0', ['No HTTPS.']);
    for ($i = 0; $i < 4; $i++) {
        $w->updater('1.0.0')->step();
    }
    same('installed', $w->updater('1.0.0')->step(true, ['No HTTPS.'])['result']);
});
test('after a stop at any moment, an update can be continued or undone, also by the new version', function (): void {
    foreach (range(0, 4) as $at) {
        foreach (['1.0.0', null] as $who) {
            foreach ([true, false] as $continue) {
                $w = new UpdateWorld();
                $w->publish('1.1.0');
                $w->updater()->check();
                $files = $w->files();
                $w->updater()->start('1.1.0', []);
                for ($i = 0; $i < $at; $i++) {
                    $w->updater('1.0.0')->step();
                }
                // The step was done, but the request ended before this could be written down.
                $w->updater('1.0.0')->step(true);
                if ($w->updater()->isRunning()) {
                    $w->store->write('update', ['step' => $at] + $w->store->read('update'));
                } elseif ($continue) {
                    same('1.1.0', $w->active());
                    continue;
                } else {
                    continue;
                }
                same(['version' => '1.1.0', 'step' => $at], array_slice($w->updater()->status()['interrupted'], 0, 2), "step $at");
                same(false, $w->updater()->start('1.1.0', []), 'no second update');
                if ($continue) {
                    for ($i = 0; $i < 6 && !isset(($answer = $w->updater($who)->step(true))['result']); $i++) {
                    }
                    same(['installed', '1.1.0'], [$answer['result'], $w->active()], "continued at $at");
                } else {
                    same('undone', $w->updater($who)->undo()['result']);
                    same([$files, '1.0.0'], [$w->files(), $w->active()], "undone at $at");
                }
            }
        }
    }
});
test('a withdrawn version: back to the latest safe one, and never below', function (): void {
    $w = new UpdateWorld('1.3.0');
    foreach (['0.9.0', '1.1.0', '1.2.0'] as $version) {
        $w->publish($version);
    }
    $w->withdraw('1.3.0');
    $w->updater()->check();
    same(['withdrawn', '1.2.0', 'Notes of 1.2.0'], [$w->updater()->status()['state'], ...array_slice(array_values($w->updater()->status()['back']), 0, 2)]);
    same(false, $w->updater()->start('1.1.0', []), 'only the offered one');
    $answer = $w->run('1.2.0');
    same(['installed', '1.2.0', 'current'], [$answer['result'], $w->active(), $answer['version']['state']]);
    // A newer version said that everything below 1.1.5 has a hole. This is remembered, also if that version disappears.
    $w = new UpdateWorld('1.2.0');
    $w->publish('1.1.0');
    $w->publish('1.3.0', ['oldest_safe' => '1.1.5']);
    $w->updater()->check();
    same([false, '1.1.5'], [$w->updater()->status()['latest']['security'], $w->store->read('updates')['floor']]);
    $w->withdraw('1.3.0');
    $w->withdraw('1.2.0');
    $w->updater()->check();
    same(['withdrawn', null], [$w->updater()->status()['state'], $w->updater()->status()['back']]);
    same(false, $w->updater()->start('1.1.0', []));
    // Also if the installed version itself says so.
    $w = new UpdateWorld('1.2.0', ['oldest_safe' => '1.2.0']);
    $w->publish('1.1.0');
    $w->withdraw('1.2.0');
    $w->updater()->check();
    same(null, $w->updater()->status()['back']);
});
test('a download that isn\'t what was signed is never unpacked', function (): void {
    $extra = static fn (string $name, string $content = 'x', bool $link = false): array => ['make' => static function (array $release, string $file) use ($name, $content, $link): void {
        Build::zip($release, $file);
        $zip = new ZipArchive();
        $zip->open($file);
        $zip->addFromString($name, $content);
        $link && $zip->setExternalAttributesName($name, ZipArchive::OPSYS_UNIX, 0120777 << 16);
        $zip->close();
    }];
    $without = static fn (string $path): array => ['make' => static function (array $release, string $file) use ($path): void {
        unset($release[$path]);
        Build::zip($release, $file);
    }];
    $attacks = [
        'a file that isn\'t on the list' => $extra('app/1.1.0/src/Evil.php'), 'a way out of the folder' => $extra('../evil.php'), 'another one' => $extra('app/1.1.0/../../evil.php'), 'a full path' => $extra('/evil.php'), 'a Windows path' => $extra('C:\\evil.php'),
        'a link' => $extra('public/assets/1.1.0/link', '/etc', true), 'a changed file' => $extra('app/1.1.0/src/bootstrap.php', '<?php // evil'), 'a missing file' => $without('app/1.1.0/src/bootstrap.php'), 'no list' => $without('app/1.1.0/files.php'), 'settings' => $extra('var/settings.php'),
        'a wrong checksum' => ['sha256' => str_repeat('a', 64)],
    ];
    foreach ($attacks as $what => $options) {
        $w = new UpdateWorld();
        $w->publish('1.1.0', $options);
        $w->updater()->check();
        $files = $w->files();
        same('fake', $w->run('1.1.0')['result'], $what);
        same([$files, false, false], [$w->files(), is_file(dirname($w->root) . '/evil.php'), $w->updater()->isRunning()], $what);
    }
    foreach (['cut off' => static fn (string $zip): string => substr($zip, 0, -10), 'longer' => static fn (string $zip): string => $zip . 'x'] as $what => $change) {
        $w = new UpdateWorld();
        $w->publish('1.1.0');
        $w->updater()->check();
        $address = Address::FILES . 'v1.1.0/debrief-1.1.0.zip';
        $w->github->answers[$address] = $change($w->github->answers[$address]);
        $answer = $w->run('1.1.0');
        same(['undone', 'The download was incomplete.'], [$answer['result'], $answer['reason']], $what);
    }
    // The signed information changed between the offer and the installation.
    $w = new UpdateWorld();
    $w->publish('1.1.0');
    $w->updater()->check();
    $w->github->answers[Address::FILES . 'v1.1.0/release.json'] .= ' ';
    same('fake', $w->run('1.1.0')['result']);
    unset($w->github->answers[Address::FILES . 'v1.1.0/release.json']);
    same('GitHub didn’t answer. Try again later.', $w->run('1.1.0')['reason']);
});
test('PHP that is too old is refused on the server, too, and two updates at once don\'t work', function (): void {
    $w = new UpdateWorld();
    $w->publish('1.1.0', ['php' => '8.9']);
    $w->updater()->check();
    same(['undone', 'It needs PHP 8.9.'], array_values(array_slice($w->run('1.1.0'), 0, 2)));
    $w = new UpdateWorld();
    $w->publish('1.1.0');
    $w->updater()->check();
    $w->updater()->start('1.1.0', []);
    same([['busy' => true], ['busy' => true]], $w->store->alone('update', fn (): array => [$w->updater()->step(), $w->updater()->undo()]));
    same(['step' => 1], $w->updater()->step());
});
test('only GitHub\'s own addresses are ever asked', function (): void {
    same([true, true, true], array_map(Address::isAllowed(...), [Address::LIST, Address::FILES . 'v1.0.0/x.zip', 'https://release-assets.githubusercontent.com/a?b=c']));
    foreach (['http://github.com/x', 'https://evil.example/x', 'https://github.com.evil.example/', 'https://github.com@evil.example/', 'https://user:x@github.com/', 'https://github.com:8443/', 'file:///etc/passwd', '//github.com/x', '', '/x'] as $address) {
        same(false, Address::isAllowed($address), $address);
    }
});

test('settings survive every change of the version, in both directions', function (): void {
    // These are the settings of earlier versions. A new setting is a new entry. None is ever renamed, removed or used for something else.
    $files = glob(DEBRIEF_ROOT . '/tests/settings/*.json') ?: [];
    yes(is_file(DEBRIEF_ROOT . '/tests/settings/' . DEBRIEF_VERSION . '.json'), 'tests/settings needs a file for this version. Make it with: php tests/settings/make.php');
    foreach ($files as $file) {
        $then = json_decode((string) file_get_contents($file), true);
        $config = Config::fromArray($then['settings']);
        same([], $config->errors(), basename($file));
        foreach ($then['settings'] as $section => $values) {
            foreach (array_is_list($values) || $section === 'texts' ? [$section => $values] : $values as $key => $value) {
                $now = $key === $section ? $config->values[$section] : $config->values[$section][$key];
                same($value, $now, basename($file) . ": $section.$key");
            }
        }
        foreach ($then['stored'] as $name => $values) {
            $store = temporaryStore();
            $store->write($name, $values + ['from_the_future' => 1]);
            if ($name === 'look') {
                $look = Look::read($store);
                same([$values['name'], $values['primary'], $values['secondary']], [$look->name, $look->primary, $look->secondary]);
                Look::save($store, 'New name', $look->primary, $look->secondary, []);
            } elseif ($name === 'status') {
                $opening = Opening::read($store);
                same([$values['on'], $values['opens'], $values['closes']], [$opening->on, $opening->opens, $opening->closes]);
                $opening->turn(false, '2027-01-05')->save($store);
            }
            same(1, $store->read($name)['from_the_future'], "$name keeps what only a newer version knows");
        }
    }
    // After going back, entries of the newer version are no mistake, and saving keeps them.
    $newer = ['va' => ['privacy_url' => 'https://example.com/p', 'future' => 1], 'future' => ['x' => 1], 'vamsys' => ['pilot_client_id' => 42, 'redirect_uri' => 'https://debrief.example.com/'], 'slides' => ['welcome', 'future_slide'],
        'titles' => [['rule' => 'future_rule', 'name' => null], ['rule' => 'all_rounder', 'name' => 'Everybody', 'future' => 2]]];
    $config = Config::load('nowhere.php', $newer);
    same([[], ['welcome', 'future_slide'], 'Everybody', 1], [$config->errors(), $config->values['slides'], $config->values['titles'][0]['name'], count($config->values['titles'])]);
    $store = temporaryStore();
    $store->write('settings', $newer);
    same(null, (new Editor($store, $config))->save('language', ['app.weight' => 'lbs'], false, false));
    same([1, ['x' => 1], 'future_rule', 'lbs'], [$store->read('settings')['va']['future'], $store->read('settings')['future'], $store->read('settings')['titles'][0]['rule'], $store->read('settings')['app']['weight']]);
    yes(Config::fromArray(['app' => ['titel' => 'x']])->errors() !== [], 'in config.php, it is still a typing error');
});
