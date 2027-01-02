<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

use Debrief\Vamsys\Pictures;

/** The picture server of vAMSYS: files by their address. */
final class FakePictures implements Pictures
{
    /** @var list<string> */
    public array $asked = [];

    /** @param array<string, string> $files */
    public function __construct(public array $files = [], private ?Closure $onLoad = null)
    {
    }

    public function load(array $addresses, int $mostBytes): array
    {
        $this->asked = [...$this->asked, ...$addresses];
        $this->onLoad === null || ($this->onLoad)();
        return array_combine($addresses, array_map(fn (string $a): ?string => isset($this->files[$a]) && strlen($this->files[$a]) <= $mostBytes ? $this->files[$a] : null, $addresses));
    }
}
