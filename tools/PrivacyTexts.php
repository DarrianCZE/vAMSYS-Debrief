<?php

declare(strict_types=1);

namespace Debrief\Tools;

use Debrief\Slides\Need;

\defined('DEBRIEF_ROOT') || exit;

/**
 * The texts for the privacy policy of an airline, in docs/privacy-policy/: one file for every combination of slides
 * that load something more. So airlines copy a whole text and never have to change lines. This is their only source.
 */
final class PrivacyTexts
{
    /** What changes the text: part of the file name => the slides as the console calls them */
    public const PARTS = ['activities' => 'Activities', 'bookings' => 'Passengers or Cargo', 'badges' => 'Badges', 'all-activities' => 'All activities', 'airline' => 'You and the airline'];
    private const NONE = 'standard';
    /** What an airline has to fill in, and what it means */
    private const FILL = [
        '[VA name]' => 'the name of your airline',
        '[hosting provider]' => 'the company whose server Debrief runs on',
        '[country]' => 'where that server is',
        '[number]' => 'how many days your host keeps the access logs of the web server. Ask your host if you don’t know',
    ];

    /** The part of the text that belongs to what a slide loads. Null if it changes nothing. */
    public static function part(Need $need): ?string
    {
        return match ($need) {
            Need::Activities => 'activities',
            Need::Bookings => 'bookings',
            Need::Badges => 'badges',
            Need::Participation => 'all-activities',
            Need::AirlineTotals => 'airline',
            // The lines with a comparison exist only together with the slide "You and the airline".
            Need::AirlineTime, Need::AirlineDistance, Need::AirlinePassengers, Need::AirlineCargo => null,
            // In every text. Names of airports and aircraft come from the airline data and aren't about people.
            Need::FirstName, Need::Pireps, Need::AirportNames, Need::AircraftNames => null,
        };
    }

    /** @param list<string> $parts @return list<array{string, string}> heading and text of each point */
    public static function points(array $parts): array
    {
        $has = static fn (string $part): bool => in_array($part, $parts, true);
        $points = [
            ['What we receive', 'When you log in with vAMSYS, we receive this from vAMSYS: your first name, surname and email address, and your flights (PIREPs) at our airline, for example times, airports, aircraft, distance, landing rate and online network. Your browser also tells us its time zone.'],
            $has('activities') ? ['Activities', 'We also receive your progress in selected activities.'] : null,
            $has('all-activities') ? ['All activities', 'We also receive your registrations for activities, your personal rosters and your progress in some activities, to show how many you took part in.'] : null,
            $has('bookings') ? ['Bookings', 'We also receive your completed bookings, to show how many passengers or how much cargo you carried.'] : null,
            $has('badges') ? ['Badges', 'We also ask vAMSYS for access to your pilot profile, and use it only to load the badges you have earned.'] : null,
            $has('airline') ? ['Comparison', 'We compare your number of flights, flight time, distance and average landing rate' . ($has('bookings') ? ', and the passengers or cargo you carried,' : '') . ' with the totals of our whole airline. We don’t use or show the data of any other single pilot.'] : null,
            ['What we use it for', 'Only to create your personal presentation. We don’t need your surname and email address, but vAMSYS sends them with every login. We discard them immediately.'],
            ['Lawful basis', 'Your consent (Art. 6(1)(a) GDPR), which you give on a separate screen before anything is loaded. You don’t have to agree. Without your consent, we load nothing and can’t show you your Debrief, but there is no other disadvantage for you.'],
            ['How long we keep it', 'We don’t store this data. Our server discards it when your presentation is ready, and your browser discards it when you close the page. If you save or share your Debrief, that copy is yours and stays wherever you put it.'],
            ['Waiting queue', 'At busy times, your browser gets a random ticket number that keeps your place. It isn’t linked to you or your pilot account, and it is deleted when your presentation is ready or when it expires within minutes. Until your login is finished, your browser keeps this number and a random code that protects the login. Both are necessary for the presentation you asked for.'],
            ['Who receives it', 'Only our web hosting provider, [hosting provider], [country], which processes it for us while your presentation is being created. Debrief uses no advertising, analytics or tracking, and no cookies for pilots.'],
            ['Server logs', 'Our web server keeps normal access logs, including IP addresses, for [number] days, to keep the service secure. The lawful basis is our legitimate interest (Art. 6(1)(f) GDPR).'],
            ['Withdrawing your consent', 'Close the page at any time, or remove Debrief’s access in your vAMSYS account. This doesn’t affect what was done before.'],
            ['Staff access', 'Staff who manage Debrief also log in with vAMSYS. We receive their pilot profile and use only the pilot ID, to check that they are allowed in. Everything else is discarded immediately. The pilot IDs of authorised staff are stored for as long as they have this role, and backups can contain them a little longer. One necessary cookie keeps them signed in for up to 30 minutes. The lawful basis is our legitimate interest in protecting the administration area (Art. 6(1)(f) GDPR). With their consent, staff can also check the connection to vAMSYS. This loads their own data for a few seconds, looks only at its form, and stores none of it.'],
            // GDPR, Article 21(4): clearly, and apart from everything else
            ['Your right to object', 'For reasons that arise from your own situation, you can object at any time to what we do because of a legitimate interest: the server logs and, for staff, the staff access.'],
            ['Your other rights', 'The rest of this privacy policy says which other rights you have, how to contact us, and how to complain to a data protection authority. Because we don’t store your flights or your presentation, we can’t look them up afterwards.'],
        ];
        return array_values(array_filter($points));
    }

    /** @param list<string> $parts */
    public static function name(array $parts): string
    {
        $known = array_values(array_intersect(array_keys(self::PARTS), $parts));
        return ($known === [] ? self::NONE : implode('_', $known)) . '.md';
    }

    /** @return list<list<string>> every combination, those with the fewest slides first */
    public static function combinations(): array
    {
        $names = array_keys(self::PARTS);
        $all = array_map(static fn (int $bits): array => array_values(array_filter($names, static fn (string $name): bool => ($bits >> (count($names) - 1 - array_search($name, $names, true))) % 2 === 1)), range(0, 2 ** count($names) - 1));
        usort($all, static fn (array $a, array $b): int => count($a) <=> count($b) ?: array_map(static fn (string $n): int => (int) !in_array($n, $a, true), $names) <=> array_map(static fn (string $n): int => (int) !in_array($n, $b, true), $names));
        return $all;
    }

    /** @return array<string, string> name of the file in docs/privacy-policy/ and its content */
    public static function files(): array
    {
        $files = ['README.md' => self::overview()];
        foreach (self::combinations() as $parts) {
            $files[self::name($parts)] = self::page($parts);
        }
        return $files;
    }

    /** @param list<string> $parts */
    private static function page(array $parts): string
    {
        $title = 'Year in review (Debrief)';
        $start = 'Debrief shows you a personal summary of your flying year at [VA name]. Using it is voluntary.';
        $points = self::points($parts);
        $lines = static fn (string $form): string => implode("\n", array_map(static fn (array $point): string => sprintf($form, ...$point), $points));
        $html = "<h2>$title</h2>\n<p>$start</p>\n<ul>\n" . $lines('<li><strong>%s:</strong> %s</li>') . "\n</ul>";
        $plain = rtrim($lines("%s: %s\n"));
        $fill = implode("\n", array_map(static fn (string $what, string $means): string => "- `$what`: $means", array_keys(self::FILL), self::FILL));
        $slides = $parts === [] ? 'none of the slides that load more data is on' : 'exactly these slides are on: **' . implode('**, **', array_map(static fn (string $part): string => self::PARTS[$part], $parts)) . '**';
        return <<<MD
            # Text for your privacy policy

            For airlines where $slides. Something else? [Choose another text](README.md).

            Copy the whole text in one of two ways. Both have a copy button at the top right.

            - [Formatted text (HTML)](#formatted-text-html), for most websites, such as the "Custom HTML" block of WordPress
            - [Plain text](#plain-text), for everything else

            Then fill in the square brackets:

            $fill

            This is one section of the privacy policy you already have, and doesn't replace it. If your sections have numbers, add one to the heading. What the rest must contain is in the [privacy policy guide](../PRIVACY-POLICY.md#2-what-the-rest-of-your-policy-must-contain).

            ## Formatted text (HTML)

            ```html
            $html
            ```

            ## Plain text

            ```text
            $title

            $start

            $plain
            ```

            ## How it looks

            **$title**

            $start

            {$lines('- **%s:** %s')}

            MD;
    }

    private static function overview(): string
    {
        $rows = implode("\n", array_map(static fn (array $parts): string => '| ' . implode(' | ', array_map(static fn (string $part): string => in_array($part, $parts, true) ? '✓' : '–', array_keys(self::PARTS)))
            . ' | [' . ($parts === [] ? 'None of them' : implode(', ', array_map(static fn (string $part): string => self::PARTS[$part], $parts))) . '](' . self::name($parts) . ') |', self::combinations()));
        $head = implode(' | ', self::PARTS);
        $line = implode('|', array_fill(0, count(self::PARTS), ':---:'));
        $count = count(self::combinations());
        return <<<MD
            # Choose the text for your privacy policy

            Only five choices in the staff console change what your privacy policy must say. There is a finished text for each of the $count combinations, so you never have to add or change single lines. Each is one section for the privacy policy you already have, with a heading of its own.

            1. In the staff console, look under "Slides" which of the five are on. Before the first setup, take **None of them**: nothing else is on until you choose it. The slide "Activities" counts only if you have chosen activities.
            2. Find the row with the same ticks, and open its text.
            3. Copy it into your policy, and fill in the square brackets.

            All other slides change nothing. **When you switch one of the five on or off later,** replace the whole text with the one for your new combination. Do that before you switch a slide on.

            | $head | Your text |
            |$line|---|
            $rows

            A slide of your own in `custom/slides/` isn't covered. Describe what it loads yourself, and have it checked first.

            What else your policy needs, and when to change it, is in the [privacy policy guide](../PRIVACY-POLICY.md). These texts are a practical help, not legal advice, so have the final policy checked by someone qualified.

            <!-- All files in this folder are made by "php tools/privacy-texts.php" from tools/PrivacyTexts.php. Change them there. -->

            MD;
    }
}
