<?php

declare(strict_types=1);

namespace Debrief\Web;

use Debrief\Consent\Archive;
use Debrief\Slides\Registry;
use Debrief\Vamsys\Address as Vamsys;

/** What the browser needs to know before and during a visit. Never settings that are nobody's business. */
final class PilotPage
{
    /** @return array<string, mixed> */
    public static function data(App $app, string $root = ''): array
    {
        $get = $app->get(...);
        return [
            'year' => $app->year(),
            'language' => $get('app.language'),
            'texts' => $app->texts()->all(),
            'distance' => $get('app.distance'),
            'weight' => $get('app.weight'),
            'va' => $app->look->forBrowser($root),
        ];
    }

    /** @return array<string, mixed> the consent text, and where the login goes */
    public static function consent(App $app, bool $staff = false): array
    {
        $consent = $app->consent($staff);
        try {
            Archive::keep($app->store, $consent, $app->today());
        } catch (\RuntimeException) {
            // The visit can still go on. The console's check reports a folder that can't be written.
        }
        $own = array_values(array_filter($app->get('slides'), static fn (string $id): bool => Registry::standard()->isOwn($id)));
        return [
            'consent' => ['heading' => $consent->heading, 'paragraphs' => $consent->paragraphs, 'privacyUrl' => $consent->privacyUrl, 'version' => $consent->version],
            'login' => self::login($app, implode(' ', $app->scopes($staff))),
            'button' => $app->get('button.label') !== '' && $app->get('button.url') !== '' ? $app->get('button') : null,
            'ownSlides' => $own,
        ];
    }

    /** @return array<string, string> */
    public static function login(App $app, string $scope): array
    {
        return ['address' => Vamsys::BASE . '/oauth/authorize', 'client_id' => (string) $app->get('vamsys.pilot_client_id'), 'redirect_uri' => $app->get('vamsys.redirect_uri'), 'scope' => $scope];
    }
}
