<?php

declare(strict_types=1);

// Makes the keys and the releases. Only for the owner of the project, on the owner's own computer.
//
//   php tools/release.php keys    makes the main key and the spare, once
//   php tools/release.php try     builds and checks a release without signing or uploading it
//   php tools/release.php draft   builds, signs and uploads it as a draft. Publishing is up to you
//
// More is in docs/RELEASING.md.

use Debrief\Tools\{Build, Keyring};
use Debrief\Update\{Address, Keys, Package, Signed};

PHP_SAPI === 'cli' || exit;
require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/Build.php';
require __DIR__ . '/Keyring.php';
ini_set('display_errors', '1');

$stop = static function (string $why): never {
    fwrite(STDERR, "\nSTOPPED: $why\n");
    exit(1);
};
set_exception_handler(static function (Throwable $problem) use ($stop): never {
    $stop($problem->getMessage());
});
/** @param list<string> $command */
$run = static function (array $command, bool $show = false) use ($stop): string {
    $process = proc_open($command, [0 => STDIN, 1 => $show ? STDOUT : ['pipe', 'w'], 2 => STDERR], $pipes, DEBRIEF_ROOT) ?: $stop("$command[0] can't be started.");
    $output = $show ? '' : (string) stream_get_contents($pipes[1]);
    if (proc_close($process) !== 0) {
        echo $output; // it says what went wrong
        $stop(implode(' ', array_slice($command, 0, 4)) . ' failed.');
    }
    return $output;
};
$askPassword = static function (string $question): string {
    echo $question, ': ';
    if (PHP_OS_FAMILY === 'Windows') {
        // PHP can't hide what is typed on Windows, but PowerShell can.
        $script = '$p = Read-Host -AsSecureString; $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($p); $t = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b); [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b); "<<" + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($t)) + ">>"';
        $process = proc_open(['powershell', '-NoProfile', '-Command', $script], [0 => STDIN, 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        $output = $process === false ? '' : (string) stream_get_contents($pipes[1]);
        $process === false || proc_close($process);
        if (preg_match('~<<([A-Za-z0-9+/=]*)>>~', $output, $m)) {
            echo "\n";
            return (string) base64_decode($m[1]);
        }
        echo "\n(It can't be hidden here, so everybody who looks at your screen can read it.)\n$question: ";
        return rtrim((string) fgets(STDIN), "\r\n");
    }
    shell_exec('stty -echo 2>/dev/null');
    $password = rtrim((string) fgets(STDIN), "\r\n");
    shell_exec('stty echo 2>/dev/null');
    echo "\n";
    return $password;
};
$home = (string) (getenv('USERPROFILE') ?: getenv('HOME'));
$folder = "$home/debrief-keys";
$command = $argv[1] ?? '';
// Passwords are typed by a person. Never through a pipe, where they could end up in a log.
in_array($command, ['keys', 'draft'], true) && !stream_isatty(STDIN) && $stop('Run this yourself in a terminal window, because it asks for a password.');

// --- Keys ---------------------------------------------------------------------------------------------

if ($command === 'keys') {
    Keys::PUBLIC === [] || $stop('There are keys already. Installed copies trust only those, so read "If something is compromised" in docs/RELEASING.md before changing them.');
    is_dir($folder) || mkdir($folder, 0700, true) || $stop("$folder can't be created.");
    echo "Two keys are made in $folder: the main key and a spare. Each gets its own password of at least 12 characters.\nKeep both passwords in your password manager. Nobody can restore them.\n\n";
    $public = [];
    foreach (['main' => 'main key', 'spare' => 'spare key'] as $name => $label) {
        file_exists("$folder/$name.key") && $stop("$folder/$name.key exists already. Nothing was changed.");
    }
    foreach (['main' => 'main key', 'spare' => 'spare key'] as $name => $label) {
        do {
            $password = $askPassword("Password for the $label");
            $again = strlen($password) >= 12 ? $askPassword('The same once more') : null;
            echo $again === null ? "It needs at least 12 characters.\n" : ($again === $password ? '' : "They aren't the same.\n");
        } while ($again !== $password);
        $public[] = Keyring::create("$folder/$name.key", $password);
    }
    $file = DEBRIEF_ROOT . '/src/Update/Keys.php';
    $list = implode('', array_map(static fn (string $key): string => "        '$key',\n", $public));
    file_put_contents($file, preg_replace('/(PUBLIC = \[\n).*?(    \];)/s', "$1$list$2", str_replace("\r\n", "\n", (string) file_get_contents($file))));
    echo "\nDone. The public halves are now in src/Update/Keys.php, which has to be committed.\n\nNow move spare.key to another place, such as a USB stick in a drawer, and delete it from $folder.\nNever put a .key file or a password into the repository, GitHub, an email or a chat, also not with an AI assistant.\n";
    exit;
}
in_array($command, ['try', 'draft'], true) || $stop("Use one of these:\n  php tools/release.php keys\n  php tools/release.php try\n  php tools/release.php draft");

// --- Checks ---------------------------------------------------------------------------------------------

$isDraft = $command === 'draft';
$version = DEBRIEF_VERSION;
echo "Debrief $version\n";
trim($run(['git', 'status', '--porcelain'])) === '' || $stop('There are changes that aren\'t committed.');
$settings = json_decode((string) file_get_contents(__DIR__ . '/release.json'), true, 4, JSON_THROW_ON_ERROR);
$changelog = (string) file_get_contents(DEBRIEF_ROOT . '/CHANGELOG.md');
$changes = Build::changes($changelog, $version) + ['earlier' => Build::earlier($changelog, $version)];
if ($isDraft) {
    Keys::PUBLIC !== [] || $stop('There are no keys yet. Make them first: php tools/release.php keys');
    $run(['gh', 'auth', 'status']);
    $run(['git', 'fetch', '--quiet', '--tags', 'origin']);
    trim($run(['git', 'tag', '--list', "v$version"])) === '' || $stop("Version $version exists already. A number is never used twice.");
    trim($run(['git', 'rev-parse', 'HEAD'])) === trim($run(['git', 'rev-parse', 'origin/main'])) || $stop('This isn\'t the state of "main" on GitHub. Push or pull first.');
}
echo "Running all tests. This takes about a minute ...\n";
$tests = $run([PHP_BINARY, '-d', 'extension=gd', 'tests/run.php']);
echo $tests;
str_contains($tests, 'All tests passed.') && !str_contains($tests, 'SKIPPED') || $stop('Every test has to run and pass.');

// --- Build ----------------------------------------------------------------------------------------------

$out = sys_get_temp_dir() . "/debrief-$version-" . bin2hex(random_bytes(4));
mkdir($out, 0700);
// Exactly what is committed, with the line endings of the repository.
$run(['git', '-c', 'core.autocrlf=false', 'archive', '--format=zip', '-o', "$out/source.zip", 'HEAD']);
$source = new ZipArchive();
$source->open("$out/source.zip") === true || $stop('The committed files can\'t be read.');
$files = [];
for ($i = 0; $i < $source->numFiles; $i++) {
    $name = (string) $source->getNameIndex($i);
    if (!str_ends_with($name, '/')) {
        $files[$name] = (string) $source->getFromIndex($i);
    }
}
$source->close();
unlink("$out/source.zip");
$zip = "$out/debrief-$version.zip";
Build::zip(Build::sort($files, $settings['oldest_safe']), $zip);
$json = Build::information($version, $zip, $settings['oldest_safe'], ['php' => $settings['php']] + $changes);
file_put_contents("$out/release.json", $json);
file_put_contents("$out/notes.md", $changes['notes']);
mkdir("$out/check");
Package::unpack($zip, "$out/check", $version) || $stop('The finished ZIP doesn\'t pass the check of the app.');
Package::remove("$out/check");
echo "\n", $json, "\n", $changes['notes'], "\nSHA-256 of the ZIP: ", hash_file('sha256', $zip), "\n";
if (!$isDraft) {
    echo "\nEverything is fine. Nothing was signed or uploaded. The files are in $out\n";
    exit;
}

// --- Sign and upload --------------------------------------------------------------------------------------

$key = $argv[2] ?? "$folder/main.key";
in_array(Keyring::publicKey($key), Keys::PUBLIC, true) || $stop('Installed copies don\'t know this key.');
file_put_contents("$out/release.json.sig", Keyring::sign($key, $askPassword("\nPassword for $key"), $json));
Signed::read((string) file_get_contents("$out/release.json"), (string) file_get_contents("$out/release.json.sig"), Keys::PUBLIC, $version) ?? $stop('The signature doesn\'t pass the check of the app.');
$repository = preg_replace('~^https://api\.github\.com/repos/(.+)/releases$~', '$1', Address::LIST);
$run(['gh', 'release', 'create', "v$version", '--repo', $repository, '--draft', '--target', trim($run(['git', 'rev-parse', 'HEAD'])), '--title', "Debrief $version", '--notes-file', "$out/notes.md", $zip, "$out/release.json", "$out/release.json.sig"], true);
echo "\nThe draft is on GitHub. Nobody else can see it yet. Look at the notes, and compare the SHA-256 above with the one GitHub shows.\nThen select \"Publish release\".\n";
