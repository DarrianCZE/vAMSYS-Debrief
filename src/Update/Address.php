<?php

declare(strict_types=1);

namespace Debrief\Update;

/** Where releases come from. Fixed here on purpose, and no setting. */
final class Address
{
    public const LIST = 'https://api.github.com/repos/DarrianCZE/vAMSYS-Debrief/releases';
    /** Followed by the tag and the name of the file. */
    public const FILES = 'https://github.com/DarrianCZE/vAMSYS-Debrief/releases/download/';
    public const SCHEME = 'https';
    /** GitHub sends downloads on to its own storage. Nothing else is ever asked. */
    public const HOSTS = ['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];

    public static function isAllowed(string $url): bool
    {
        $parts = parse_url($url);
        return is_array($parts) && ($parts['scheme'] ?? '') === self::SCHEME && in_array(strtolower($parts['host'] ?? ''), self::HOSTS, true)
            && !isset($parts['user']) && !isset($parts['pass']) && (!isset($parts['port']) || self::SCHEME === 'http');
    }
}
