<?php

declare(strict_types=1);

namespace Debrief\Store;

use Closure;
use RuntimeException;

/**
 * Files in var/: JSON after a line of PHP that stops at once, so nothing shows when one is opened
 * from the web. They are only ever read as text, never run.
 */
final class Store
{
    private const GUARD = '<?php exit; ?>';
    private const FORMAT = 1;

    public function __construct(public readonly string $folder)
    {
    }

    public static function standard(): self
    {
        $folder = DEBRIEF_ROOT . '/var';
        // A release doesn't contain it, so that nobody overwrites their settings with an empty one.
        if (!is_dir($folder)) {
            @mkdir($folder, 0755);
        }
        return new self($folder);
    }

    public function exists(string $name): bool
    {
        return is_file($this->path($name));
    }

    /** @return array<string, mixed>|null null if it is missing or damaged */
    public function read(string $name): ?array
    {
        $path = $this->path($name);
        // Windows refuses to read for an instant while the file is swapped.
        for ($try = 0; $try < 5; $try++) {
            $text = is_file($path) ? @file_get_contents($path) : null;
            if ($text !== false) {
                break;
            }
            usleep(10000);
        }
        if (!is_string($text) || !str_starts_with($text, '<?php exit;')) {
            return null;
        }
        $data = json_decode(substr($text, (int) strpos($text, '?>') + 2), true, 32);
        return is_array($data) ? $data : null;
    }

    /**
     * @param array<string, mixed> $data
     * @param bool $forOwner the owner has to open this file through FTP or a file manager
     */
    public function write(string $name, #[\SensitiveParameter] array $data, string $note = '', bool $forOwner = false): void
    {
        $guard = $note === '' ? self::GUARD : "<?php exit; /* $note */ ?>";
        // Tags are written as codes, so a text can't end or start PHP.
        $json = json_encode(['format' => self::FORMAT] + $data, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_HEX_TAG | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
        $path = $this->path($name);
        $temporary = $this->folder . '/' . bin2hex(random_bytes(8)) . '.tmp.php';
        // Nobody else on the server may open it, not even in the moment before its rights are set.
        $before = umask(0077);
        try {
            $written = @file_put_contents($temporary, "$guard\n$json\n");
        } finally {
            umask($before);
        }
        if ($written === false) {
            @unlink($temporary);
            throw new RuntimeException('A file in var/ can\'t be written.');
        }
        @chmod($temporary, $forOwner ? self::ownerMode(@fileowner($temporary), @fileowner(__FILE__)) : 0600);
        for ($try = 0; $try < 20; $try++) {
            if (@rename($temporary, $path)) {
                return;
            }
            usleep(10000);
        }
        @unlink($temporary);
        throw new RuntimeException('A file in var/ can\'t be replaced.');
    }

    /**
     * On some hosts, PHP runs as another user than the owner's FTP login. The owner then couldn't open
     * a file that only PHP may read. There, all customers share PHP's user anyway, so keeping the file
     * to that user would protect nothing. Everywhere else, it stays private.
     */
    public static function ownerMode(int|false $php, int|false $uploaded): int
    {
        return $php !== false && $php === $uploaded ? 0600 : 0644;
    }

    public function delete(string $name): void
    {
        for ($try = 0; $try < 20 && is_file($this->path($name)); $try++) {
            if (@unlink($this->path($name))) {
                return;
            }
            usleep(10000);
        }
    }

    /**
     * Reads, changes and writes a file while nobody else can. The callback gets the data, or null,
     * and returns [new data, result]. Without new data, nothing is written.
     *
     * @template T
     * @param Closure(?array<string, mixed>): array{?array<string, mixed>, T} $change
     * @return T
     */
    public function change(string $name, Closure $change): mixed
    {
        $lock = @fopen($this->path("$name-lock"), 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            throw new RuntimeException('A file in var/ can\'t be locked.');
        }
        try {
            [$data, $result] = $change($this->read($name));
            if ($data !== null) {
                $this->write($name, $data);
            }
            return $result;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    /**
     * Runs something that must never run twice at the same time.
     *
     * @template T
     * @param Closure(): T $work
     * @return T|null null if it is already running
     */
    public function alone(string $name, Closure $work): mixed
    {
        $lock = @fopen($this->path("$name-lock"), 'c');
        if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
            return null;
        }
        try {
            return $work();
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    public function canWrite(): bool
    {
        // Several visitors can ask at once, and must not delete each other's file.
        $name = 'write-test-' . bin2hex(random_bytes(8));
        try {
            $this->write($name, []);
            $fine = $this->read($name) !== null;
            $this->delete($name);
            return $fine;
        } catch (\Throwable) {
            return false;
        }
    }

    private function path(string $name): string
    {
        if (!preg_match('/^[a-z][a-z0-9-]{0,40}$/', $name)) {
            throw new RuntimeException('Wrong file name.');
        }
        return "$this->folder/$name.php";
    }
}
