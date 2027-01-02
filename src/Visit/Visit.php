<?php

declare(strict_types=1);

namespace Debrief\Visit;

use Closure;
use DateTimeZone;
use Debrief\Names\{ActivitiesFile, Banners, FiguresFile, NamesFile};
use Debrief\Slides\{Need, Registry, SlideContext, Story};
use Debrief\Stats\YearStats;
use Debrief\Vamsys\{Client, Http, PilotApi};
use Debrief\Web\App;
use Random\Randomizer;

/** One visit: from the code of the login to the finished slides. Nothing of it is saved. */
final readonly class Visit
{
    public function __construct(private App $app, private Http $http)
    {
    }

    /**
     * @param string $zone the browser's time zone. It is used here and not stored
     * @param bool $test a staff member looks at their own Debrief, also while it is off
     * @param Closure(): ?string $stop a reason to stop, asked before every call
     * @param Closure(int): void $step 1 after the login, 2 after the flights
     * @return array<string, mixed> only finished slide data
     */
    public function run(#[\SensitiveParameter] string $code, #[\SensitiveParameter] string $verifier, string $zone, bool $test, Closure $stop, Closure $step): array
    {
        $app = $this->app;
        $year = $app->year();
        $queue = $app->queue();
        $client = new Client($this->http, Loader::REQUESTS, microtime(true) + Loader::SECONDS, $stop, static function (int $left) use ($queue): void {
            try {
                $queue->report($left, time());
            } catch (\RuntimeException) {
                // Without a writable file there is no queue, but the visit can go on.
            }
        });
        $api = new PilotApi($client);
        $api->signIn($app->get('vamsys.pilot_client_id'), $app->get('vamsys.redirect_uri'), $code, $verifier);
        $needs = $app->needs();
        $all = in_array(Need::Participation, $needs, true);
        $activities = $all || in_array(Need::Activities, $needs, true) ? ActivitiesFile::read($app->store, $year) ?? [] : [];
        $names = NamesFile::read($app->store);
        $timezone = new DateTimeZone(in_array($zone, DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), true) ? $zone : $app->timezone());
        $settings = $app->config->values;
        // The flights say which activities the pilot took part in. Only what they leave open is asked.
        $questions = static function (array $pireps, ?array $registered) use ($year, $names, $timezone, $settings, $activities, $all): array {
            $flights = new YearStats($pireps, $year, $names, $timezone, $settings, airline: $activities);
            return ['featured' => $flights->featuredQuestions(), 'all' => $all ? $flights->activityQuestions($activities, $registered) : []];
        };
        $data = (new Loader($client, $api, $needs, $questions, $year, $app->get('vamsys.rate_reserve')))->load($test ? $app->get('staff') : null, static fn () => $step(1));
        $step(2);

        $stats = new YearStats($data['pireps'], $year, $names, $timezone, $settings, $data['bookings'], $data['progress'], $data['badges'], $activities);
        $participation = $all ? $stats->participation($activities, $data['registered'], $data['rosters'], $data['answers']) : null;
        if (isset($participation['top'])) {
            $participation['top']['picture'] = Banners::read($app->store, $participation['top']['picture']);
        }
        $context = new SlideContext($data['first_name'], $year, $settings, $names, static fn (array $items): array => (new Randomizer())->shuffleArray($items), FiguresFile::read($app->store, $year), $participation);
        return ['first_name' => $data['first_name'], 'year' => $year, 'slides' => Story::build(Registry::standard(), $settings['slides'], $stats, $context)];
    }
}
