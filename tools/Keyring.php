<?php

declare(strict_types=1);

namespace Debrief\Tools;

use RuntimeException;

\defined('DEBRIEF_ROOT') || exit;

/** A private key in a file, encrypted with a password. */
final class Keyring
{
    /** @return string the public key, base64 */
    public static function create(string $file, #[\SensitiveParameter] string $password): string
    {
        if (file_exists($file)) {
            throw new RuntimeException("$file exists already. Nothing was changed.");
        }
        $pair = sodium_crypto_sign_keypair();
        $salt = random_bytes(SODIUM_CRYPTO_PWHASH_SALTBYTES);
        $nonce = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        $public = base64_encode(sodium_crypto_sign_publickey($pair));
        $text = json_encode(['what' => 'Private key for signing Debrief releases, encrypted with a password. Never share it.', 'public' => $public, 'salt' => base64_encode($salt), 'nonce' => base64_encode($nonce),
            'key' => base64_encode(sodium_crypto_secretbox(sodium_crypto_sign_secretkey($pair), $nonce, self::stretch($password, $salt)))], JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
        $target = @fopen($file, 'x');
        if ($target === false || fwrite($target, "$text\n") === false || !fclose($target)) {
            throw new RuntimeException("$file can't be written.");
        }
        @chmod($file, 0600);
        return $public;
    }

    public static function publicKey(string $file): string
    {
        return self::read($file)['public'];
    }

    /** @return string the signature, base64 */
    public static function sign(string $file, #[\SensitiveParameter] string $password, string $text): string
    {
        $v = self::read($file);
        $key = sodium_crypto_secretbox_open(base64_decode($v['key']), base64_decode($v['nonce']), self::stretch($password, base64_decode($v['salt'])));
        if ($key === false) {
            throw new RuntimeException('The password is wrong.');
        }
        return base64_encode(sodium_crypto_sign_detached($text, $key)) . "\n";
    }

    /** @return array<string, string> */
    private static function read(string $file): array
    {
        $v = json_decode((string) @file_get_contents($file), true);
        foreach (['public', 'salt', 'nonce', 'key'] as $name) {
            is_string($v[$name] ?? null) || throw new RuntimeException("$file is no key file of Debrief.");
        }
        return $v;
    }

    private static function stretch(#[\SensitiveParameter] string $password, string $salt): string
    {
        return sodium_crypto_pwhash(SODIUM_CRYPTO_SECRETBOX_KEYBYTES, $password, $salt, SODIUM_CRYPTO_PWHASH_OPSLIMIT_MODERATE, SODIUM_CRYPTO_PWHASH_MEMLIMIT_MODERATE, SODIUM_CRYPTO_PWHASH_ALG_ARGON2ID13);
    }
}
