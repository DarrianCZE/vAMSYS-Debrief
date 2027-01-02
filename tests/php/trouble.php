<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

// What happens when something is wrong with the server: the security checks, a full disk, and limits.

use Debrief\Config\Config;
use Debrief\Look\Look;
use Debrief\Names\Download;
use Debrief\Setup\{Checks, OwnSite, SetupActions};
use Debrief\Store\Store;
use Debrief\Vamsys\{Client, Failure, Request, Response};
use Debrief\Web\{App, StaffActions};

require_once dirname(__DIR__) . '/FakeHttp.php';

/** An installation in a temporary folder, as if it was opened at an address. */
$installed = static function (array $settings = [], string $state = 'ready', ?Store $store = null): App {
    $store ??= temporaryStore();
    Look::save($store, 'Example Virtual', '#00594f', '#ffc72c', []);
    $config = Config::fromArray(array_replace_recursive(['va' => ['privacy_url' => 'https://example.com/p'], 'vamsys' => ['pilot_client_id' => 42, 'redirect_uri' => 'https://debrief.example.com/'], 'staff' => [1001]], $settings));
    $app = (new ReflectionClass(App::class))->newInstanceWithoutConstructor();
    (new ReflectionMethod(App::class, '__construct'))->invoke($app, $store, $config, $state, Look::read($store), false);
    return $app;
};
/** Runs something as a request to this address. */
$as = static function (array $server, Closure $do): mixed {
    [$before, $errors] = [$_SERVER, ini_get('display_errors')];
    $_SERVER = $server + ['HTTPS' => 'on', 'HTTP_HOST' => 'debrief.example.com', 'REQUEST_URI' => '/api/staff.php', 'SCRIPT_FILENAME' => DEBRIEF_ROOT . '/public/api/staff.php'] + $_SERVER;
    ini_set('display_errors', '0');
    try {
        return $do();
    } finally {
        $_SERVER = $before;
        ini_set('display_errors', (string) $errors);
    }
};
/** Our own server, as the security check sees it: plain HTTP leads to HTTPS, and the setup is closed. */
$site = static fn (array $more = []): Closure => static fn (string $origin, string $path): ?array => match (true) {
    str_starts_with($origin, 'http://') => array_key_exists('plain', $more) ? $more['plain'] : [301, 'https://debrief.example.com/', ''],
    default => $more['setup'] ?? [200, '', 'The setup is finished.'],
};

test('each security check fails when its problem is there, and only then', function () use ($installed, $as, $site): void {
    $check = static function (array $server = [], array $own = [], string $state = 'ready', bool $private = true, string $errors = '0') use ($installed, $as, $site): array {
        $app = $installed(state: $state);
        $private && $app->store->write('checks', ['time' => $app->now, 'fine' => true]);
        return $as($server, static function () use ($app, $own, $site, $errors): array {
            ini_set('display_errors', $errors);
            return (new Checks($app->store, $site($own)))->all($app);
        });
    };
    $none = ['problems' => [], 'warnings' => []];
    same($none, $check());
    foreach ([
        'Your private files can be opened' => $check(private: false),
        'This address isn’t secure' => $check(['HTTPS' => 'off']),
        'Debrief also opens without HTTPS' => $check(own: ['plain' => [200, '', 'Debrief']]),
        'PHP shows errors to visitors' => $check(errors: '1'),
        'The setup page can still be opened' => $check(own: ['setup' => [200, '', '{"setupOpen":true}']]),
    ] as $text => $found) {
        same([1, []], [count($found['problems']), $found['warnings']], $text);
        yes(str_starts_with($found['problems'][0], $text), $found['problems'][0]);
    }
    yes(str_starts_with($check(state: 'broken')['problems'][0], 'The setup page'), 'an installation that isn\'t ready');
    yes(count($check(own: ['plain' => [302, 'http://elsewhere.example/', '']])['problems']) === 1, 'leading to another address without HTTPS is no help');
    same($none, $check(own: ['plain' => null]), 'a host without plain HTTP is the best one');
    same($none, $check(own: ['plain' => [404, '', '']]));
    same([[], 1], [($folder = $check(['REQUEST_URI' => '/debrief/api/staff.php']))['problems'], count($folder['warnings'])], 'a folder of another website is only a warning');
    yes(str_contains($folder['warnings'][0], 'subdomain'), $folder['warnings'][0]);
});
test('a problem keeps Debrief off, and turning it off always works', function () use ($installed, $as): void {
    $app = $installed();
    $turn = static fn (bool $on): array => $as([], static fn (): array => (new StaffActions($app, new FakeHttp([])))->turn($on));
    yes(str_starts_with($turn(true)['problem'] ?? '', 'Your private files'), 'nobody has checked the private files');
    same(false, $app->opening()->on);
    $app->store->write('checks', ['time' => $app->now, 'fine' => true]);
    yes(isset($turn(true)['dates']) && $app->opening()->on, 'without a problem it opens');
    $app->store->write('checks', ['time' => $app->now, 'fine' => false]);
    yes(isset($turn(false)['dates']) && !$app->opening()->on, 'off needs no check');
});
test('the setup doesn\'t start without HTTPS or a folder it can write to', function () use ($installed, $as): void {
    $app = $installed(state: 'fresh');
    $blocked = static fn (array $server, App $app): ?string => $as($server, static fn (): ?string => SetupActions::blocked($app));
    same([null, 'https', 'https'], [$blocked([], $app), $blocked(['HTTPS' => 'off'], $app), $blocked(['HTTPS' => ''], $app)]);
    same([null, null], [$blocked(['HTTPS' => '', 'HTTP_X_FORWARDED_PROTO' => 'https'], $app), $blocked(['HTTPS' => '', 'HTTP_HOST' => 'localhost:8080'], $app)], 'HTTPS in front of PHP, and a test on the own computer');
    $closed = (new ReflectionClass(App::class))->newInstanceWithoutConstructor();
    (new ReflectionMethod(App::class, '__construct'))->invoke($closed, new Store($app->store->folder . '/missing'), $app->config, 'fresh', $app->look, false);
    same('write', $blocked([], $closed));
});
test('a made-up address in the request never leads to another server', function () use ($as): void {
    $probe = stream_socket_server('tcp://127.0.0.1:0');
    $port = (int) substr((string) strrchr((string) stream_socket_get_name($probe, false), ':'), 1);
    fclose($probe);
    $folder = temporaryStore()->folder;
    file_put_contents("$folder/site.php", '<?php if ($_SERVER["REQUEST_URI"] === "/away") { header("Location: http://elsewhere.example/", true, 302); } echo "ours, asked as $_SERVER[HTTP_HOST]";');
    $null = ['file', PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null', 'w'];
    $server = proc_open([PHP_BINARY, '-S', "127.0.0.1:$port", "$folder/site.php"], [1 => $null, 2 => $null], $pipes);
    try {
        for ($i = 0; $i < 100 && !($up = @fsockopen('127.0.0.1', $port)); $i++) {
            usleep(50000);
        }
        $get = static fn (string $origin, string $path = '/', array $more = []): ?array => $as($more + ['SERVER_ADDR' => '127.0.0.1', 'SERVER_PORT' => (string) $port], static fn (): ?array => OwnSite::get($origin, $path));
        // This name doesn't exist, so an answer can only come from our own server.
        same([200, '', "ours, asked as somewhere.invalid:$port"], $get("http://somewhere.invalid:$port"));
        // All of these are 127.0.0.2. Written as a number, an address needs no lookup, so it must not get past the rule.
        foreach (['2130706434', '127.2', '0x7f.2', '0x7f000002', '017700000002', '127.0.0.2', '127.0.0.2.'] as $host) {
            same(200, $get("http://$host:$port")[0] ?? null, $host);
        }
        same([302, 'http://elsewhere.example/'], array_slice((array) $get("http://somewhere.invalid:$port", '/away'), 0, 2), 'it follows nothing');
        same([null, null, null], [$get('http://somewhere.invalid:' . ($port - 1)), $get("http://somewhere.invalid:$port", more: ['SERVER_ADDR' => '']), $get("http://somewhere.invalid:$port", more: ['SERVER_ADDR' => 'somewhere.invalid'])], 'another port, and a server that doesn\'t say its own address');
    } finally {
        proc_terminate($server);
        proc_close($server);
    }
});

/** A folder on a disk that is full after a few bytes. Everything else works as usual. */
final class FullDisk
{
    public static string $folder = '';
    public static int $left = PHP_INT_MAX;
    /** @var resource|null */
    public $context;
    /** @var resource */
    private $file;

    private static function real(string $path): string
    {
        return self::$folder . '/' . basename($path);
    }
    public function stream_open(string $path, string $mode): bool
    {
        $file = @fopen(self::real($path), $mode);
        $file && $this->file = $file;
        return $file !== false;
    }
    public function stream_write(string $data): int
    {
        $part = substr($data, 0, max(0, self::$left));
        self::$left -= strlen($part);
        return (int) fwrite($this->file, $part);
    }
    public function stream_read(int $count): string|false
    {
        return fread($this->file, $count);
    }
    public function stream_eof(): bool
    {
        return feof($this->file);
    }
    public function stream_stat(): array|false
    {
        return fstat($this->file);
    }
    public function stream_lock(int $how): bool
    {
        return $how === 0 || flock($this->file, $how);
    }
    public function stream_flush(): bool
    {
        return fflush($this->file);
    }
    public function stream_close(): void
    {
        fclose($this->file);
    }
    public function stream_metadata(): bool
    {
        return true;
    }
    public function url_stat(string $path): array|false
    {
        return @stat(self::real($path));
    }
    public function unlink(string $path): bool
    {
        return unlink(self::real($path));
    }
    public function rename(string $from, string $to): bool
    {
        return rename(self::real($from), self::real($to));
    }
}
test('a full disk and an interrupted save leave the old settings as they were', function () use ($installed): void {
    FullDisk::$folder = temporaryStore()->folder;
    stream_wrapper_register('fulldisk', FullDisk::class);
    try {
        $store = new Store('fulldisk://var');
        $app = $installed(store: $store);
        $store->write('settings', ['app' => ['title' => 'Mine']]);
        $old = $store->read('settings');
        $files = static fn (): array => array_values(array_diff(scandir(FullDisk::$folder) ?: [], ['.', '..']));
        $before = $files();
        foreach ([0, 1, 30] as $bytes) {
            foreach (['write' => static fn () => $store->write('settings', ['app' => ['title' => 'New']]), 'change' => static fn () => $store->change('settings', static fn (): array => [['app' => ['title' => 'New']], null]),
                'look' => static fn () => Look::save($store, 'New name', '#111111', '#222222', [])] as $what => $save) {
                FullDisk::$left = $bytes;
                $failed = false;
                try {
                    $save();
                } catch (RuntimeException) {
                    $failed = true;
                }
                FullDisk::$left = PHP_INT_MAX;
                yes($failed, "$what with room for $bytes bytes: nobody was told");
                same([$old, 'Example Virtual'], [$store->read('settings'), Look::read($store)->name], "$what with room for $bytes bytes");
                same([], array_values(array_diff($files(), $before, ['settings-lock.php', 'look-lock.php'])), 'half a file stays behind');
            }
        }
        FullDisk::$left = 0;
        same(false, $store->canWrite());
        FullDisk::$left = PHP_INT_MAX;
        // The request ended in the middle: the new file is there in part, and was never put in place.
        file_put_contents(FullDisk::$folder . '/0123456789abcdef.tmp.php', "<?php exit; ?>\n{\"app\": {\"tit");
        same($old, $store->read('settings'));
        $store->write('settings', ['app' => ['title' => 'New']]);
        same('New', $store->read('settings')['app']['title'], 'and saving works again');
        unset($app);
    } finally {
        stream_wrapper_unregister('fulldisk');
    }
});

test('a visit sends at most its number of requests, and nothing after its time', function (): void {
    $client = static fn (FakeHttp $http, float $until): Client => new Client($http, 3, $until, static fn (): ?string => null, static function (): void {});
    $ask = static fn (int $count): array => array_fill(0, $count, new Request('/api/v3/pilot/user', [], 'T'));
    $reason = static function (Client $client, array $requests): ?string {
        try {
            $client->send($requests);
            return null;
        } catch (Failure $failure) {
            return $failure->reason;
        }
    };
    $http = new FakeHttp(['/user' => ['data' => []]]);
    $one = $client($http, microtime(true) + 60);
    same([null, 'too_many', null, 'too_many'], [$reason($one, $ask(2)), $reason($one, $ask(2)), $reason($one, $ask(1)), $reason($one, $ask(1))]);
    same(3, count($http->asked), 'a group that is too large isn\'t sent in part');
    same(['error', 0], [$reason($client($late = new FakeHttp([]), microtime(true) - 0.001), $ask(1)), count($late->asked)]);
});
test('the airline data is never downloaded twice at the same time', function (): void {
    $store = temporaryStore();
    $http = new FakeHttp(['/oauth/token' => ['access_token' => 'OPS']]);
    $step = static fn (): array => (new Download($store, 20, new FakePictures()))->step(Download::client($http, static function (): void {}), 7, 'SECRET', '2027-01-05', 2026);
    $second = $store->alone('names-run', $step);
    same([false, 0, null], [$second['done'], count($http->asked), $store->read('names-download')], 'the second one waits and asks for nothing');
    yes($second['wait'] > 0, 'it says when to ask again');
});
test('the download from the command line says what is missing, and can\'t be opened from the web', function (): void {
    $text = (string) file_get_contents(DEBRIEF_ROOT . '/bin/names.php');
    yes(strpos($text, "PHP_SAPI === 'cli' || exit;") < strpos($text, 'require'), 'the first thing it does');
    yes(str_contains((string) file_get_contents(DEBRIEF_ROOT . '/pages/names.php'), "PHP_SAPI === 'cli' || exit;"), 'the page behind it');
});
