<?php

declare(strict_types=1);

namespace Debrief\Text;

/** All texts in the chosen language. Missing ones fall back to English. */
final class Texts
{
    /** @param array<string, string|array<string, string>> $texts */
    public function __construct(private readonly array $texts)
    {
    }

    /** @param array<string, string|array<string, string>> $overrides */
    public static function load(string $language, array $overrides = []): self
    {
        $texts = self::file(DEBRIEF_APP . '/lang/en.php');
        if ($language !== 'en' && preg_match('/^[a-z]{2}(-[A-Z]{2})?$/', $language)) {
            foreach ([DEBRIEF_APP . '/lang/', DEBRIEF_ROOT . '/custom/lang/'] as $folder) {
                $texts = self::file($folder . $language . '.php') + $texts;
            }
        }
        return new self($overrides + $texts);
    }

    /** @return array<string, string|array<string, string>> */
    public function all(): array
    {
        return $this->texts;
    }

    /** @param array<string, string|int> $values */
    public function get(string $key, array $values = []): string
    {
        $text = $this->texts[$key] ?? $key;
        if (is_array($text)) {
            $text = $text['other'] ?? '';
        }
        $pairs = [];
        foreach ($values as $name => $value) {
            $pairs['{' . $name . '}'] = (string) $value;
        }
        return strtr($text, $pairs);
    }

    /** @return array<string, string|array<string, string>> */
    private static function file(string $file): array
    {
        $texts = is_file($file) ? (static fn (): mixed => require $file)() : [];
        return is_array($texts) ? $texts : [];
    }
}
