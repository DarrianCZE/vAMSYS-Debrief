<?php

declare(strict_types=1);

namespace Debrief\Setup;

use Debrief\Look\Logo;
use Debrief\Store\Store;
use Debrief\Update\Signed;
use Debrief\Web\{Address, App};

/** Checks the server, for the setup and for the console. */
final readonly class Checks
{
    /** Until when each PHP version gets security fixes. */
    private const PHP_UNTIL = ['8.3' => '2027-12-31', '8.4' => '2028-12-31', '8.5' => '2029-12-31'];
    private const FRESH = 600;
    /** So many seconds, all visitors get the same test file. Then there are at least as many left to answer. */
    private const SHARED = 300;
    private const PRIVATE_FILES = 'Your private files can be opened from the web. Point your domain to the folder “public” inside the Debrief folder.';

    /** @param \Closure(string, string): ?array $get asks our own server for a page, see OwnSite */
    private \Closure $get;

    /** @param string $own our address in the settings, or '' before there is one */
    public function __construct(private Store $store, ?\Closure $get = null, private string $own = '')
    {
        $this->get = $get ?? OwnSite::get(...);
    }

    // --- Private files ----------------------------------------------------------------------------

    /**
     * Writes a harmless test file and tries to open it like a visitor.
     *
     * Everybody may ask for this, because the owner needs it before they have a setup code. But what a visitor finds
     * out is kept apart and is good for one thing only: writing that code. Otherwise a stranger could say that private
     * files are open and so stop every update, or that they are closed.
     *
     * @param bool $known with a session of the console or the setup, and its request token
     * @return array<string, mixed> result: fine, open, or ask. With "ask", the browser has to try these addresses itself
     */
    public function privateFiles(int $now, bool $known): array
    {
        foreach (glob($this->store->folder . '/probe-*.txt') ?: [] as $old) {
            if ($now - (int) @filemtime($old) > self::FRESH) {
                @unlink($old);
            }
        }
        // Each check of staff has its own file, because several may check at the same time. Visitors share one: so
        // nobody can fill the disk, and a stranger who keeps asking takes nothing away from the owner.
        $shared = $known ? null : $this->shared($now);
        $secret = $shared ?? bin2hex(random_bytes(16));
        $id = self::id($secret);
        $name = self::probe($id, $known);
        $file = $this->store->folder . "/$name";
        if ($shared === null) {
            if (@file_put_contents($file, "Debrief test file $secret") === false) {
                return ['result' => 'open'];
            }
            @touch($file, $now); // its age is compared with our clock, and the disk can have another one
        }
        $paths = [Address::folder() . "../var/$name", Address::folder() . "var/$name"];
        // A firewall of the host may turn our own request away. "Not found" would then mean nothing,
        // so a file that everybody can open has to arrive first.
        $origin = $this->origin();
        $icon = $origin === null ? null : ($this->get)($origin, Address::folder() . DEBRIEF_ASSETS . '/icon.svg');
        $works = $icon !== null && $icon[0] === 200 && str_contains($icon[2], '<svg');
        foreach ($paths as $path) {
            $answer = $works ? ($this->get)($origin, self::tidy($path)) : null;
            if ($answer === null) {
                return ['result' => 'ask', 'id' => $id, 'addresses' => array_map(self::tidy(...), $paths)];
            }
            if (str_contains($answer[2], $secret)) {
                @unlink($file);
                $this->note($now, false, $known);
                return ['result' => 'open'];
            }
        }
        $known && @unlink($file);
        $this->note($now, true, $known);
        return ['result' => 'fine'];
    }

    /** What is in the test file that visitors share at the moment, or null if it is time for a new one. */
    private function shared(int $now): ?string
    {
        foreach (glob($this->store->folder . '/probe-visitor-*.txt') ?: [] as $file) {
            $fresh = $now - (int) @filemtime($file) < self::SHARED;
            // One that is being written at this moment doesn't have its text yet.
            if ($fresh && preg_match('/^Debrief test file ([0-9a-f]{32})$/D', (string) @file_get_contents($file), $m) === 1 && basename($file) === self::probe(self::id($m[1]), false)) {
                return $m[1];
            }
        }
        return null;
    }

    private static function id(string $secret): string
    {
        return substr(hash('sha256', $secret), 0, 16);
    }

    /**
     * The address in the settings, never the one in the request. Before there is one, only an address without a
     * port: on some servers, a request can also choose what the server says about its own port.
     */
    private function origin(): ?string
    {
        $asked = Address::origin();
        return $this->own !== '' ? $this->own : (preg_match('/:\d+$/', $asked) === 1 ? null : $asked);
    }

    private static function probe(string $id, bool $known): string
    {
        return ($known ? 'probe-' : 'probe-visitor-') . "$id.txt";
    }

    private function note(int $now, bool $fine, bool $known): void
    {
        $this->store->write($known ? 'checks' : 'checks-visitor', ['time' => $now, 'fine' => $fine]);
    }

    /** What the browser found at the addresses. Without the text of the test file, they are closed. */
    public function browserSaw(string $id, string $text, int $now, bool $known): string
    {
        $file = $this->store->folder . '/' . self::probe($id, $known);
        // Only an answer to a question that was really asked counts. Any other changes nothing.
        if (preg_match('/^[0-9a-f]{16}$/D', $id) !== 1 || !is_file($file)) {
            return 'open';
        }
        $open = preg_match('/Debrief test file ([0-9a-f]{32})/', $text, $m) === 1 && self::id($m[1]) === $id;
        // Others may still have to answer for a shared one. But once it was open, the next look needs a new name.
        ($known || $open) && @unlink($file);
        $this->note($now, !$open, $known);
        return $open ? 'open' : 'fine';
    }

    /** Whether the last check was a short time ago and found nothing. @param bool $known false: one by any visitor, which is enough only for writing a setup code */
    public function privateFilesFine(int $now, bool $known = true): bool
    {
        $last = $this->store->read($known ? 'checks' : 'checks-visitor') ?? [];
        return ($last['fine'] ?? false) === true && is_int($last['time'] ?? null) && $now - $last['time'] < self::FRESH;
    }

    private static function tidy(string $path): string
    {
        $parts = [];
        foreach (explode('/', $path) as $part) {
            if ($part === '..') {
                array_pop($parts);
            } elseif ($part !== '' && $part !== '.') {
                $parts[] = $part;
            }
        }
        return '/' . implode('/', $parts);
    }

    // --- Setup, step 1 ----------------------------------------------------------------------------

    /** @return list<array{name: string, kind: string, text: string}> */
    public function server(int $now): array
    {
        $version = PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION;
        $missing = array_values(array_filter(['curl', 'json', 'hash', 'ctype', 'filter'], static fn (string $name): bool => !extension_loaded($name) || ($name === 'curl' && !function_exists('curl_multi_exec'))));
        $needed = self::missingForUpdates();
        return [
            ['name' => 'PHP version', ...(PHP_VERSION_ID >= 80300 ? ['kind' => 'fine', 'text' => "PHP $version"] : ['kind' => 'problem', 'text' => "PHP $version is too old. Choose 8.3 or newer in your host’s settings."])],
            ['name' => 'PHP extensions', ...($missing === [] ? ['kind' => 'fine', 'text' => 'All there'] : ['kind' => 'problem', 'text' => 'Missing: ' . implode(', ', $missing) . '. Ask your host to switch it on.'])],
            ['name' => 'Secure address (HTTPS)', ...(Address::isSecure() ? ['kind' => 'fine', 'text' => 'Works'] : ['kind' => 'problem', 'text' => 'Switch HTTPS on in your host’s settings.'])],
            ['name' => 'Saving files', ...($this->store->canWrite() ? ['kind' => 'fine', 'text' => 'Works'] : ['kind' => 'problem', 'text' => 'Allow the web server to write to the folder var inside the Debrief folder.'])],
            ['name' => 'Private files', ...($this->privateFilesFine($now) ? ['kind' => 'fine', 'text' => 'Can’t be opened from the web'] : ['kind' => 'problem', 'text' => self::PRIVATE_FILES])],
            ['name' => 'Logos', ...(Logo::canDraw() ? ['kind' => 'fine', 'text' => 'Ready'] : ['kind' => 'warning', 'text' => 'PHP’s gd extension is missing. You can continue, but not upload logos.'])],
            ['name' => 'Updates', ...($needed === null ? ['kind' => 'fine', 'text' => 'Ready'] : ['kind' => 'warning', 'text' => "PHP’s $needed extension is missing. You can continue, but not update in the console."])],
        ];
    }

    private static function missingForUpdates(): ?string
    {
        return !Signed::canCheck() ? 'sodium' : (!class_exists(\ZipArchive::class) ? 'zip' : null);
    }

    // --- Console ------------------------------------------------------------------------------------

    /** @return array{problems: list<string>, warnings: list<string>} a problem keeps Debrief off */
    public function all(App $app): array
    {
        $problems = $warnings = [];
        if (!$this->privateFilesFine($app->now)) {
            $problems[] = self::PRIVATE_FILES;
        }
        if (!Address::isSecure()) {
            $problems[] = 'This address isn’t secure. Switch HTTPS on in your host’s settings.';
        } elseif (str_starts_with($app->origin(), 'https://')) {
            $plain = ($this->get)(preg_replace('~^https://([^:]+).*$~', 'http://$1', $app->origin()), Address::folder());
            if ($plain !== null && !(in_array($plain[0], [301, 302, 307, 308], true) && str_starts_with($plain[1], 'https://')) && $plain[0] < 400) {
                $problems[] = 'Debrief also opens without HTTPS. Switch on “Force HTTPS” in your host’s settings.';
            }
        }
        if (in_array(strtolower((string) ini_get('display_errors')), ['1', 'on', 'yes', 'true', 'stdout'], true)) {
            $problems[] = 'PHP shows errors to visitors. Switch off “display_errors” in your host’s settings.';
        }
        $setup = ($this->get)($app->origin(), Address::folder() . 'setup/');
        if ($app->state !== 'ready' || ($setup !== null && str_contains($setup[2], '"setupOpen":true'))) {
            $problems[] = 'The setup page can still be opened.';
        }
        $until = self::PHP_UNTIL[PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION] ?? null;
        if ($until !== null && $until < $app->today()) {
            $warnings[] = 'This PHP version no longer gets security fixes. Choose a newer one in your host’s settings.';
        }
        if (Address::folder() !== '/') {
            $warnings[] = 'Debrief is in a folder of another website. Its own subdomain is safer.';
        }
        if (self::missingForUpdates() !== null) {
            $warnings[] = 'PHP’s ' . self::missingForUpdates() . ' extension is missing, so Debrief can’t update itself.';
        }
        return ['problems' => $problems, 'warnings' => $warnings];
    }
}
