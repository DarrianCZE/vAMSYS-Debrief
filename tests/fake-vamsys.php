<?php

declare(strict_types=1);

// A made-up vAMSYS for the browser tests, run by PHP's own web server. It checks what Debrief
// sends, and writes every request to a file, so a test can see what was asked. Only made-up data.

$root = dirname(__DIR__);
define('DEBRIEF_ROOT', $root);
define('DEBRIEF_APP', $root);
spl_autoload_register(static function (string $class) use ($root): void {
    require $root . '/src/' . str_replace('\\', '/', substr($class, 8)) . '.php';
});

$folder = getenv('FAKE_FOLDER');
$plan = json_decode((string) @file_get_contents("$folder/plan.json"), true) ?: [];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$log = ['method' => $_SERVER['REQUEST_METHOD'], 'path' => $path, 'query' => $_GET, 'agent' => $_SERVER['HTTP_USER_AGENT'] ?? '', 'accept' => $_SERVER['HTTP_ACCEPT'] ?? '', 'token' => $_SERVER['HTTP_AUTHORIZATION'] ?? '', 'form' => $_POST];
if ($path !== '/ready') {
    file_put_contents("$folder/requests.txt", json_encode($log) . "\n", FILE_APPEND | LOCK_EX);
}

$answer = static function (int $status, mixed $data, string $type = 'application/json') use ($plan): never {
    http_response_code($status);
    header("Content-Type: $type");
    header('X-RateLimit-Limit: 100');
    header('X-RateLimit-Remaining: ' . ($plan['remaining'] ?? 90));
    echo is_string($data) ? $data : json_encode($data);
    exit;
};
/** One page. The cursor is simply the number of the first entry. */
$pages = static function (array $entries) use ($answer): never {
    $size = (int) ($_GET['page']['size'] ?? 15);
    $from = (int) ($_GET['page']['cursor'] ?? 0);
    $next = $from + $size < count($entries) ? (string) ($from + $size) : null;
    $answer(200, ['data' => array_slice($entries, $from, $size), 'links' => [], 'meta' => ['per_page' => $size, 'next_cursor' => $next]]);
};

if ($path === '/ready') {
    exit('ready');
}
if ($path === '/oauth/authorize') {
    // The permission screen. The tests press one of these.
    $back = static fn (array $values): string => htmlspecialchars($_GET['redirect_uri'] . '?' . http_build_query($values + ['state' => $_GET['state']]));
    file_put_contents("$folder/challenge.txt", $_GET['code_challenge']);
    file_put_contents("$folder/scope.txt", $_GET['scope'] ?? '');
    exit('<!doctype html><title>Fake vAMSYS</title><a id="yes" href="' . $back(['code' => 'CODE-' . bin2hex(random_bytes(8))]) . '">Authorize</a> <a id="no" href="' . $back(['error' => 'access_denied']) . '">Cancel</a>');
}
if (isset($plan['slow'][$path])) {
    usleep((int) ($plan['slow'][$path] * 1e6));
}
if (isset($plan['fail'][$path])) {
    [$status, $body, $type] = $plan['fail'][$path] + [2 => 'application/json'];
    $answer($status, $body, $type);
}
if (!str_starts_with($log['agent'], 'Debrief/')) {
    $answer(403, '<html>error 1010</html>', 'text/html');
}
if (preg_match('~^/pictures/(.+)$~', $path, $m)) {
    // The picture server is another one, so it must never get a token.
    $log['token'] === '' || $answer(400, 'A token was sent.', 'text/plain');
    if ($m[1] !== 'focus.png') {
        $answer(404, 'Not found.', 'text/plain');
    }
    $image = imagecreatetruecolor(1800, 1200);
    imagefill($image, 0, 0, (int) imagecolorallocate($image, 20, 90, 160));
    header('Content-Type: image/png');
    imagepng($image);
    exit;
}
if ($path === '/oauth/token') {
    if (($_POST['grant_type'] ?? '') === 'client_credentials') {
        ($_POST['scope'] ?? '') === 'ops:read' && ($_POST['client_secret'] ?? '') === 'OPS-SECRET-VALUE' ? $answer(200, ['token_type' => 'Bearer', 'expires_in' => 86400, 'access_token' => 'OPS-TOKEN']) : $answer(400, ['error' => 'invalid_client']);
    }
    $challenge = rtrim(strtr(base64_encode(hash('sha256', $_POST['code_verifier'] ?? '', true)), '+/', '-_'), '=');
    if ($challenge !== @file_get_contents("$folder/challenge.txt") || !str_starts_with($_POST['code'] ?? '', 'CODE-')) {
        $answer(400, ['error' => 'invalid_grant']);
    }
    unlink("$folder/challenge.txt"); // a code works once
    $answer(200, ['token_type' => 'Bearer', 'expires_in' => 3600, 'access_token' => 'PILOT-TOKEN', 'refresh_token' => 'REFRESH-TOKEN']);
}
$operations = str_starts_with($path, '/api/v3/operations/');
if ($log['token'] !== 'Bearer ' . ($operations ? 'OPS-TOKEN' : 'PILOT-TOKEN')) {
    $answer(401, ['message' => 'Unauthenticated.']);
}

$pilot = Debrief\Demo\DemoPilots::get($plan['pilot'] ?? 'alex', $plan['year'] ?? (int) date('Y') - 1);
$names = Debrief\Demo\DemoPilots::names();
$own = static fn (string $property): array => (new ReflectionProperty($names, $property))->getValue($names);
$short = preg_replace('~^/api/v3/(pilot|operations)~', '', $path);
if ($operations) {
    if ($short === '/airports') {
        $pages(array_map(static fn (array $a, int $id): array => ['id' => $id, 'icao' => $a['icao'], 'iata' => $a['iata'], 'name' => $a['name'], 'latitude' => $a['lat'], 'longitude' => $a['lon'], 'note' => 'EXTRA-FIELD'], $own('airports'), array_keys($own('airports'))));
    }
    if ($short === '/fleet') {
        $pages(array_map(static fn (array $f, int $id): array => ['id' => $id] + $f + ['note' => 'EXTRA-FIELD'], $own('fleets'), array_keys($own('fleets'))));
    }
    if ($short === '/statistics/airline') {
        $answer(200, ['data' => ['period' => ['from' => $_GET['from'] ?? '', 'to' => $_GET['to'] ?? ''], 'pireps' => ['accepted' => 12420, 'rejected' => 31, 'averageLandingRate' => -250.5, 'note' => 'EXTRA-FIELD'],
            'flightTime' => ['seconds' => 89_100_000], 'transport' => ['distanceFlown' => 8_701_000, 'passengers' => 1_225_000, 'cargo' => 24_000_000, 'fuelUsed' => 51515]]]);
    }
    if ($short === '/statistics/general') {
        $answer(200, ['data' => ['pilots' => ['current' => $plan['pilots'] ?? 77, 'registrations' => 4321]]]);
    }
    if ($short === '/activities') {
        $year = (int) date('Y') - 1;
        $pages(array_map(static fn (int $id, string $type): array => ['id' => $id, 'type' => $type, 'name' => 'SECRET ACTIVITY', 'start' => "$year-01-01T00:00:00+00:00", 'end' => "$year-12-31T23:59:59+00:00", 'image' => null], [301, 101, 999], ['FocusAirport', 'Tour', 'PersonalRoster']));
    }
    if (preg_match('~^/activities/[a-z-]+$~', $short)) {
        $year = (int) date('Y') - 1;
        if ($short === '/activities/tours' && ($plan['tour'] ?? false)) {
            // One that the pilot has flown, for the check of the API.
            $pages([['id' => 101, 'type' => 'Tour', 'name' => 'SECRET ACTIVITY', 'start' => "$year-01-01T00:00:00+00:00", 'end' => "$year-12-31T23:59:59+00:00", 'image' => null]]);
        }
        $pages($short !== '/activities/focus-airports' ? [] : [['id' => 301, 'type' => 'FocusAirport', 'name' => 'Focus on Northport', 'airport_id' => 502, 'start' => "$year-01-01T00:00:00+00:00", 'end' => "$year-12-31T23:59:59+00:00", 'restrictions' => ['networks' => null], 'registration_required' => false, 'image' => "http://$_SERVER[HTTP_HOST]/pictures/focus.png", 'description' => 'EXTRA-FIELD'] + ($plan['activity'] ?? [])]);
    }
    if (preg_match('~^/fleet/(\d+)/aircraft$~', $short, $m)) {
        $aircraft = array_filter($own('aircraft'), static fn (array $a): bool => $a['fleet_id'] === (int) $m[1]);
        $pages(array_map(static fn (array $a, int $id): array => ['id' => $id] + $a, $aircraft, array_keys($aircraft)));
    }
}
if ($short === '/user') {
    // Like the real one: the part about the pilot is there only if the login asked for it.
    $part = str_contains((string) @file_get_contents("$folder/scope.txt"), 'pilot:read') ? ['pilot' => ['id' => $plan['id'] ?? 1001]] : [];
    $answer(200, ['data' => ['id' => 5, 'first_name' => $plan['name'] ?? $pilot['first_name'], 'last_name' => 'SURNAME', 'email' => 'EMAIL@example.com'] + $part]);
}
if ($short === '/profile') {
    $answer(200, ['data' => ['id' => $plan['id'] ?? 1001, 'banned' => $plan['banned'] ?? false, 'rank' => 'RANK']]);
}
if ($short === '/pireps') {
    $pireps = $pilot['pireps'];
    // The newest report has the highest ID, like at vAMSYS.
    usort($pireps, static fn (array $a, array $b): int => $b['created_at'] <=> $a['created_at'] ?: $b['id'] <=> $a['id']);
    $pages($pireps);
}
if ($short === '/bookings') {
    $pages($pilot['bookings']);
}
if ($short === '/activities/registrations') {
    $pages([['id' => 1, 'activity_id' => 104, 'created_at' => '2026-01-01T00:00:00+00:00']]);
}
if ($short === '/rosters/personal') {
    $pages([]);
}
if ($short === '/badges') {
    $pages($pilot['badges']);
}
if (preg_match('~^/activities/(\d+)/progress$~', $short, $m)) {
    isset($pilot['progress'][(int) $m[1]]) ? $answer(200, ['data' => $pilot['progress'][(int) $m[1]]]) : $answer(404, ['message' => 'Not found.']);
}
$answer(404, ['message' => 'Not found.']);
