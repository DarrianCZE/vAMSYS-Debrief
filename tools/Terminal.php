<?php

declare(strict_types=1);

namespace Debrief\Tools;

/** Asks the owner for an Operations API client. */
final class Terminal
{
    /** The secret is typed by a person. Never through a pipe, where it could end up in a log. */
    public static function isPerson(): bool
    {
        return stream_isatty(STDIN);
    }

    /** @return array{int, string}|null */
    public static function askClient(): ?array
    {
        echo "Use the client that has only ops:read.\nClient ID: ";
        $id = trim((string) fgets(STDIN));
        if (!ctype_digit($id)) {
            return null;
        }
        $secret = trim(self::askSecret());
        return preg_match('/^[\x21-\x7e]{1,500}$/D', $secret) === 1 ? [(int) $id, $secret] : null;
    }

    /** Nothing is shown while typing. tools/release.php does the same, and stays apart because it handles the signing keys. */
    private static function askSecret(): string
    {
        echo 'Secret (nothing appears while you type or paste): ';
        if (PHP_OS_FAMILY === 'Windows') {
            $script = '$p = Read-Host -AsSecureString; $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($p); $t = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b); [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b); "<<" + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($t)) + ">>"';
            $process = proc_open(['powershell', '-NoProfile', '-Command', $script], [0 => STDIN, 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
            $output = $process === false ? '' : (string) stream_get_contents($pipes[1]);
            $process === false || proc_close($process);
            echo "\n";
            return preg_match('~<<([A-Za-z0-9+/=]*)>>~', $output, $m) === 1 ? (string) base64_decode($m[1]) : '';
        }
        shell_exec('stty -echo 2>/dev/null');
        $secret = (string) fgets(STDIN);
        shell_exec('stty echo 2>/dev/null');
        echo "\n";
        return $secret;
    }
}
