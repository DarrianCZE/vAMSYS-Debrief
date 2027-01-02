<?php

declare(strict_types=1);

// Writes down the settings of this version, with every one of them changed: php tests/settings/make.php
// The tests check that every later version still understands them. Never change or delete the files of a released version.

PHP_SAPI === 'cli' || exit;
require dirname(__DIR__, 2) . '/src/bootstrap.php';

$file = __DIR__ . '/' . DEBRIEF_VERSION . '.json';
if (is_file($file) && ($argv[1] ?? '') !== 'again') {
    exit("There is one already. If this version isn't released yet: php tests/settings/make.php again\n");
}
$values = Debrief\Config\Defaults::all();
$own = [
    'va' => ['privacy_url' => 'https://example.com/privacy', 'timezone' => 'Europe/London'], 'app' => ['title' => 'My {year}', 'language' => 'de', 'distance' => 'km', 'weight' => 'lbs', 'demo' => true, 'updates' => false],
    'vamsys' => ['pilot_client_id' => 42, 'redirect_uri' => 'https://debrief.example.com/', 'ops_client_id' => 57, 'ops_client_secret' => 'made-up', 'rate_reserve' => 30, 'visit_cost' => 12], 'queue' => ['max_waiting' => 150], 'staff' => [1001, 1008],
    'slides' => ['summary', 'passengers', 'welcome'], 'slide_order' => ['summary', 'welcome'], 'stats' => ['statuses' => ['accepted'], 'min_coverage' => 80, 'landing_above_fpm' => -50],
    'titles' => [['rule' => 'night', 'name' => 'Owl', 'percent' => 45], ['rule' => 'explorer', 'name' => null, 'percent' => 50, 'flights' => 5], ['rule' => 'short_haul', 'name' => null, 'percent' => 60, 'minutes' => 80],
        ['rule' => 'early_bird', 'name' => null, 'percent' => 36], ['rule' => 'shuttle', 'name' => null, 'percent' => 31, 'flights' => 11], ['rule' => 'one_aircraft', 'name' => null, 'percent' => 26, 'flights' => 12], ['rule' => 'fleet_hopper', 'name' => null, 'types' => 7],
        ['rule' => 'soft_landing', 'name' => 'Butter', 'percent' => 61, 'fpm' => -140, 'landings' => 6], ['rule' => 'streak', 'name' => null, 'days' => 11], ['rule' => 'turnaround', 'name' => null, 'percent' => 41, 'per_day' => 4], ['rule' => 'one_month', 'name' => null, 'percent' => 42, 'flights' => 13],
        ['rule' => 'globetrotter', 'name' => null, 'laps' => 6], ['rule' => 'frequent', 'name' => null, 'flights' => 160], ['rule' => 'every_month', 'name' => null], ['rule' => 'weekday', 'name' => null, 'percent' => 91], ['rule' => 'medium_haul', 'name' => null, 'percent' => 71, 'minutes' => 91, 'under' => 350],
        ['rule' => 'all_rounder', 'name' => 'Everybody']],
    'activities' => [['id' => 101, 'name' => 'Summer Island Tour']], 'thanks' => ['message' => 'Thanks!', 'signed' => 'The team'], 'button' => ['label' => 'Forum', 'url' => 'https://example.com/forum'], 'texts' => ['welcome.hello' => 'Hi', 'flights.hours' => ['one' => 'h', 'other' => 'hs']],
];
foreach ($values as $section => $entries) {
    $missing = array_is_list($entries) || $section === 'texts' ? (isset($own[$section]) ? [] : [$section]) : array_keys(array_diff_key($entries, $own[$section] ?? []));
    $missing === [] || exit("A new setting: $section " . implode(', ', $missing) . ". Add an example for it to this file first.\n");
}
file_put_contents($file, json_encode(['settings' => $own, 'stored' => [
    'look' => ['name' => 'Example Virtual', 'primary' => '#00594f', 'secondary' => '#ffc72c', 'logos' => []], 'status' => ['on' => true, 'opens' => '2027-01-05', 'closes' => '2027-01-31'],
]], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . "\n");
echo "Written: $file\n";
