<?php

declare(strict_types=1);

namespace Debrief\Web;

use Debrief\Config\Defaults;
use Debrief\Demo\{DemoPilots, DemoStory};
use Debrief\Names\ActivitiesFile;
use Debrief\Setup\Checks;
use Debrief\Slides\{Order, Registry};
use Debrief\Text\Texts;

/** What the staff console shows. Only for people with a session, and never the secret. */
final class ConsolePage
{
    /** @return array<string, mixed> for the login screens, which anybody can open */
    public static function outside(App $app): array
    {
        return [
            'year' => $app->year(), 'va' => $app->look->forBrowser('../'), 'opened' => Address::opened(),
            'login' => PilotPage::login($app, 'identity:basic pilot:read'),
        ];
    }

    /** @return array<string, mixed> */
    public static function inside(App $app, Session $session): array
    {
        $opening = $app->opening();
        $last = $app->store->read('checks') ?? [];
        return self::outside($app) + [
            'token' => $session->token,
            'seconds' => $session->until - $app->now,
            'protectedSeconds' => max(0, $session->protectedUntil - $app->now),
            'today' => $app->today(),
            'dates' => ['opens' => $opening->opens ?? '', 'closes' => $opening->closes ?? ''],
            'on' => $opening->on,
            'waiting' => self::waiting($app),
            'security' => ($last['fine'] ?? null) === false ? 'failed' : 'fine',
            'checked' => (new Checks($app->store))->privateFilesFine($app->now),
            'airline' => $app->airline(),
            'activityList' => ActivitiesFile::forConsole($app->store, $app->year()),
            'secret' => $app->secret()->status(),
            'version' => $app->updater()->status($app->get('app.updates')),
            'canDrawLogos' => \Debrief\Look\Logo::canDraw(),
        ] + self::settings($app->config->values, $app->config->inFile, $app->year());
    }

    /**
     * @param array<string, mixed> $settings
     * @param list<string> $inFile
     * @return array<string, mixed>
     */
    public static function settings(array $settings, array $inFile, int $year, bool $demo = false): array
    {
        $registry = Registry::standard($demo);
        $order = Order::complete($settings['slides'], $settings['slide_order'], $registry->ids());
        $story = DemoStory::build('alex', $year, ['slides' => $order] + $settings + DemoPilots::settings(), $registry);
        $settings['slide_order'] = $order;
        $settings['slides'] = array_values(array_intersect($order, $settings['slides']));
        $settings['texts'] = (object) $settings['texts'];
        // Only what the sections can show. The secret isn't needed there, not even its name.
        $settings['vamsys'] = array_intersect_key($settings['vamsys'], ['pilot_client_id' => 1, 'redirect_uri' => 1, 'rate_reserve' => 1]);
        $languages = array_map(static fn (string $file): string => basename($file, '.php'), [...glob(DEBRIEF_APP . '/lang/*.php') ?: [], ...glob(DEBRIEF_ROOT . '/custom/lang/*.php') ?: []]);
        return [
            'settings' => $settings,
            'inFile' => $inFile,
            'texts' => self::texts($settings['app']['language'], $demo),
            'standardTitles' => Defaults::all()['titles'],
            'languages' => array_values(array_unique($languages)),
            'timezones' => \DateTimeZone::listIdentifiers(),
            'story' => $story,
            'ownSlides' => array_values(array_filter($order, $registry->isOwn(...))),
        ];
    }

    /** The standard texts, without those of slides that are planned but not built yet. @return array<string, mixed> */
    public static function texts(string $language, bool $demo = false): array
    {
        $registry = Registry::standard($demo);
        $planned = array_diff(Order::STANDARD, $registry->ids());
        $isPlanned = static fn (string $key): bool => !$registry->compares && preg_match('/\.compare(\.|$)/', $key) === 1 || in_array(['consent.data.registrations' => 'participation', 'consent.data.rosters' => 'participation'][$key] ?? '', $planned, true) || in_array(explode('.', $key)[0], $planned, true) || in_array(substr($key, 6), $planned, true) && str_starts_with($key, 'slide.');
        return array_filter(Texts::load($language)->all(), static fn (string $key): bool => !$isPlanned($key), ARRAY_FILTER_USE_KEY);
    }

    private static function waiting(App $app): int
    {
        try {
            return $app->queue()->busy($app->now);
        } catch (\RuntimeException) {
            return 0;
        }
    }
}
