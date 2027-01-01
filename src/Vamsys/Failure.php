<?php

declare(strict_types=1);

namespace Debrief\Vamsys;

use Exception;

/**
 * Why a visit or a download can't go on. The reason is one of ours, such as "busy", and never
 * contains anything that vAMSYS sent.
 */
final class Failure extends Exception
{
    public function __construct(public readonly string $reason)
    {
        parent::__construct($reason);
    }
}
