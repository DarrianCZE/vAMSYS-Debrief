<?php

declare(strict_types=1);

namespace Debrief\Setup;

use Debrief\Store\Store;

/** Proves that somebody can read the server's files. Kept in var/setup-code.php, where opening it from the web shows nothing. */
final readonly class SetupCode
{
    private const LIFE = 86400;
    private const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32, without I, O, 0 and 1
    private const WRONG_PER_MINUTE = 30;

    public function __construct(private Store $store)
    {
    }

    /** Writes a code if there is none, or only an old one. */
    public function prepare(int $now): void
    {
        $data = $this->store->read('setup-code');
        if (is_string($data['setup_code'] ?? null) && is_int($data['until'] ?? null) && $data['until'] > $now) {
            return;
        }
        $code = '';
        for ($i = 0; $i < 32; $i++) { // 5 bits each: 160 bits
            $code .= ($i > 0 && $i % 4 === 0 ? '-' : '') . self::LETTERS[random_int(0, 31)];
        }
        $this->store->write('setup-code', ['setup_code' => $code, 'valid_until' => gmdate('Y-m-d H:i', $now + self::LIFE) . ' UTC', 'until' => $now + self::LIFE], 'Debrief: copy the setup code below into the page', forOwner: true);
    }

    /**
     * Never writes a code itself: that needs a check of the private files first.
     *
     * @return string fine, wrong, expired or many. The right code always works, so nobody can lock the owner out
     */
    public function check(#[\SensitiveParameter] string $typed, int $now): string
    {
        $data = $this->store->read('setup-code');
        $right = is_string($data['setup_code'] ?? null) ? str_replace('-', '', $data['setup_code']) : '';
        $clean = preg_replace('/[^A-Z0-9]/', '', strtoupper($typed));
        $same = $right !== '' && hash_equals($right, $clean);
        $fresh = is_int($data['until'] ?? null) && $data['until'] > $now;
        if ($same && $fresh) {
            // It works once.
            $this->store->delete('setup-code');
            return 'fine';
        }
        $many = $this->store->change('setup-tries', static function (?array $tries) use ($now): array {
            $recent = array_filter(is_array($tries['times'] ?? null) ? $tries['times'] : [], static fn (mixed $t): bool => is_int($t) && $now - $t < 60);
            return count($recent) >= self::WRONG_PER_MINUTE ? [null, true] : [['times' => [...array_values($recent), $now]], false];
        });
        return $many ? 'many' : ($same ? 'expired' : 'wrong');
    }

    public function remove(): void
    {
        $this->store->delete('setup-code');
        $this->store->delete('setup-tries');
    }
}
