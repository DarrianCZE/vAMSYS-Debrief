<?php

declare(strict_types=1);

// Two things for the browser tests, with made-up releases and throwaway keys.
//   php tests/fake-github.php make <folder> <address> <source> <version> [installation]
//     builds and signs a release of the files in <source>, and can also install it like the owner would, by hand
//   Run by PHP's own web server, it plays GitHub: the list of releases, and downloads that lead to another address first.

if (PHP_SAPI === 'cli' && ($argv[1] ?? '') === 'make') {
    [, , $folder, $address, $source, $version] = $argv;
    require dirname(__DIR__) . '/src/bootstrap.php';
    require dirname(__DIR__) . '/tools/Build.php';
    $pair = is_file("$folder/pair") ? (string) file_get_contents("$folder/pair") : sodium_crypto_sign_keypair();
    file_put_contents("$folder/pair", $pair);
    // The address and the keys are fixed in the code and are no settings. So the tests change them in their own copy.
    $changes = [
        'src/Update/Address.php' => [["'https://api.github.com/repos/", "'{$address}repos/"], ["'https://github.com/", "'{$address}files/"], ["SCHEME = 'https'", "SCHEME = 'http'"], ["['api.github.com', ", "['127.0.0.1', "]],
        'src/Update/Keys.php' => [["PUBLIC = [\n", "PUBLIC = [\n'" . base64_encode(sodium_crypto_sign_publickey($pair)) . "',\n"]],
    ];
    $files = [];
    foreach (Debrief\Update\Package::files($source) as $path) {
        if (!preg_match('~^(var|custom)/~', $path)) {
            $files[$path] = str_replace("\r\n", "\n", (string) file_get_contents("$source/$path"));
        }
    }
    $files += array_map(static fn (string $file): string => (string) file_get_contents(dirname(__DIR__) . "/$file"), ['.htaccess' => '.htaccess', 'LICENSE' => 'LICENSE', 'CHANGELOG.md' => 'CHANGELOG.md']);
    $files['VERSION'] = "$version\n";
    foreach ($changes as $file => $pairs) {
        foreach ($pairs as [$from, $to]) {
            substr_count($files[$file], $from) === 1 || exit("$file no longer contains $from exactly once\n");
            $files[$file] = str_replace($from, $to, $files[$file]);
        }
    }
    $release = Debrief\Tools\Build::sort($files, '0.1.0');
    @mkdir("$folder/v$version");
    Debrief\Tools\Build::zip($release, "$folder/v$version/debrief-$version.zip");
    $json = Debrief\Tools\Build::information($version, "$folder/v$version/debrief-$version.zip", '0.1.0', ['php' => '8.3', 'security' => false, 'privacy' => '', 'manual' => '']);
    file_put_contents("$folder/v$version/release.json", $json);
    file_put_contents("$folder/v$version/release.json.sig", base64_encode(sodium_crypto_sign_detached($json, sodium_crypto_sign_secretkey($pair))));
    if (isset($argv[6])) {
        foreach ($release as $path => $content) {
            Debrief\Update\Package::put("$argv[6]/$path", $content);
        }
    }
    exit;
}
PHP_SAPI === 'cli-server' || exit;

$folder = getenv('FAKE_FOLDER');
$path = (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/ready') {
    exit('ready');
}
file_put_contents("$folder/requests.txt", json_encode(['path' => $path, 'agent' => $_SERVER['HTTP_USER_AGENT'] ?? '']) . "\n", FILE_APPEND | LOCK_EX);
if (str_ends_with($path, '/releases')) {
    header('Content-Type: application/json');
    readfile("$folder/list.json");
    exit;
}
if (preg_match('~^/files/.+/download/(v[\d.]+/[a-z0-9.-]+)$~', $path, $m)) {
    header("Location: http://$_SERVER[HTTP_HOST]/storage/$m[1]?signature=x", true, 302);
    exit;
}
if (preg_match('~^/storage/(v[\d.]+/[a-z0-9.-]+)$~', $path, $m) && !str_contains($m[1], '..') && is_file("$folder/$m[1]")) {
    header('Content-Type: application/octet-stream');
    readfile("$folder/$m[1]");
    exit;
}
http_response_code(404);
