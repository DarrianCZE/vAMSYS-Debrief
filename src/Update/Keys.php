<?php

declare(strict_types=1);

namespace Debrief\Update;

/**
 * The public halves of the two keys that sign releases: the main key and the spare. The private
 * halves exist only on the owner's computer. "php tools/release.php keys" fills in this list.
 */
final class Keys
{
    /** @var list<string> */
    public const PUBLIC = [
        'LmGKeSLGuINceQVFpAZt6ZKJq2Zf62SHw/Z1vUgLLpI=',
        'eOa4MsoLOZRTCFCZpbiYSonQf+AwzOWYl7RYhBJNrVM=',
    ];
}
