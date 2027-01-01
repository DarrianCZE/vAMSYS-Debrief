<?php

declare(strict_types=1);

namespace Debrief\Vamsys;

/** The only address Debrief calls for vAMSYS. It is fixed here on purpose and is no setting. */
final class Address
{
    public const BASE = 'https://vamsys.io';
    public const PROTOCOL = CURLPROTO_HTTPS;
    public const PILOT = '/api/v3/pilot';
    public const OPERATIONS = '/api/v3/operations';
}
