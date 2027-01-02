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

    /**
     * Everything Debrief may ask for, see docs/DESIGN.md, section 5. The token of the Operations API
     * could read the data of every pilot, so a path that isn't here is never sent, whoever asks for it.
     */
    private const ALLOWED = '~^(/oauth/token'
        . '|' . self::PILOT . '/(user|profile|pireps|bookings|badges|activities/-?\d+/progress|activities/registrations|rosters/personal)'
        . '|' . self::OPERATIONS . '/(airports|fleet|fleet/\d+/aircraft|statistics/airline|statistics/general|activities'
        . '|activities/(events|focus-airports|rosters|tours|slotted-events|community-goals|community-challenges)))$~D';

    public static function isAllowed(string $path): bool
    {
        return preg_match(self::ALLOWED, $path) === 1;
    }
}
