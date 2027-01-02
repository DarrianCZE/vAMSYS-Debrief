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
    private const PRIVATE_FILES = 'Your private files can be opened from the web. Point your domain to the folder “public” inside the Debrief folder.';

    /** @param \Closure(string, string): ?array $get asks our own server for a page, see OwnSite */
    private \Closure $get;

    public function __construct(private Store $store, ?\Closure $get = null)
    {
        $this->get = $get ?? OwnSite::get(...);
    }

    // --- Private files ----------------------------------------------------------------------------

    /**
     * Writes a harmless test file and tries to open it like a visitor.
     *
     * @return array<string, mixed> result: fine, open, or ask. With "ask", the browser has to try these addresses itself
     */
    public function privateFiles(int $now): array
    {
        foreach (glob($this->store->folder . '/probe-*.txt') ?: [] as $old) {
            if ($now - (int) @filemtime($old) > self::FRESH) {
                @unlink($old);
            }
        }
        if (count(glob($this->store->folder . '/probe-*.txt') ?: []) > 50) {
            return ['result' => 'busy']; // nobody can fill the disk this way
        }
        $secret = bin2hex(random_bytes(16));
        // Several people may check at the same time, so each check has its own file.
        $id = substr(hash('sha256', $secret), 0, 16);
        $name = "probe-$id.txt";
        $file = $this->store->folder . "/$name";
        if (@file_put_contents($file, "Debrief test file $secret") === false) {
            return ['result' => 'open'];
        }
        $paths = [Address::folder() . "../var/$name", Address::folder() . "var/$name"];
        // A firewall of the host may turn our own request away. "Not found" would then mean nothing,
        // so a file that everybody can open has to arrive first.
        $known = ($this->get)(Address::origin(), Address::folder() . DEBRIEF_ASSETS . '/icon.svg');
        $works = $known !== null && $known[0] === 200 && str_contains($known[2], '<svg');
        foreach ($paths as $path) {
            $answer = $works ? ($this->get)(Address::origin(), self::tidy($path)) : null;
            if ($answer === null) {
                return ['result' => 'ask', 'id' => $id, 'addresses' => array_map(self::tidy(...), $paths)];
            }
            if (str_contains($answer[2], $secret)) {
                @unlink($file);
                $this->store->write('checks', ['time' => $now, 'fine' => false]);
                return ['result' => 'open'];
            }
        }
        @unlink($file);
        $this->store->write('checks', ['time' => $now, 'fine' => true]);
        return ['result' => 'fine'];
    }

    /** What the browser found at the addresses. Without the text of the test file, they are closed. */
    public function browserSaw(string $id, string $text, int $now): string
    {
        $file = $this->store->folder . "/probe-$id.txt";
        // Only an answer to a question that was really asked counts.
        $known = preg_match('/^[0-9a-f]{16}$/', $id) === 1 && is_file($file);
        $open = !$known || (preg_match('/Debrief test file ([0-9a-f]{32})/', $text, $m) && str_starts_with(hash('sha256', $m[1]), $id));
        if ($known) {
            @unlink($file);
        }
        $this->store->write('checks', ['time' => $now, 'fine' => !$open]);
        return $open ? 'open' : 'fine';
    }

    /** Whether the last check was a short time ago and found nothing. */
    public function privateFilesFine(int $now): bool
    {
        $last = $this->store->read('checks') ?? [];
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
