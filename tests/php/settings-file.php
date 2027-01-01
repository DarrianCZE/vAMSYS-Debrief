<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

// The settings page writes the file in JavaScript, and PHP runs it. Both must see the same values.

use Debrief\Config\{Config, Defaults};

exec('node --version 2>' . (PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null'), $output, $code);
if ($code !== 0) {
    $GLOBALS['skipped'][] = 'Settings file in PHP: Node isn\'t installed.';
    return;
}
test('PHP reads exactly what the settings page wrote, and nothing runs as code', function (): void {
    $nasty = ["it's", 'back\\slash', "\\'", '\\\\', "'.system('x').'", '<?php echo 1; ?>', '?>', '$var {$x} ${y}', "two\nlines", '🛫 čeština', '"quotes"', '// no comment', '*/', '\\', "\\n", '<script>', ''];
    $config = Defaults::all();
    $config['thanks'] = ['message' => implode(' | ', $nasty), 'signed' => "O'Hara\\"];
    $config['activities'] = array_map(static fn (string $name, int $i): array => ['id' => $i + 1, 'name' => $name . '.'], array_slice($nasty, 0, 10), range(0, 9));
    $config['titles'][0]['name'] = "L'Ocean \\ ?>";
    $config['texts'] = array_combine(array_map(static fn (int $i): string => "key.$i'\\", array_keys($nasty)), $nasty);
    $config['vamsys'] = ['pilot_client_id' => 42, 'redirect_uri' => 'https://debrief.example.com/', 'ops_client_id' => 7, 'ops_client_secret' => "s'ecret\\"] + $config['vamsys'];
    $config['va']['privacy_url'] = 'https://example.com/privacy';
    $config['staff'] = [1, 2, 3];

    $module = json_encode('file:///' . ltrim(str_replace('\\', '/', DEBRIEF_ROOT), '/') . '/public/assets/js/config-file.js');
    $script = "import { writeConfig, readConfig } from $module; let input=''; for await (const c of process.stdin) input += c;"
        . 'const file = writeConfig(JSON.parse(input)); if (writeConfig(readConfig(file)) !== file) throw new Error("not the same after reading"); process.stdout.write(file);';
    $process = proc_open(['node', '--input-type=module', '-e', $script], [['pipe', 'r'], ['pipe', 'w'], ['pipe', 'w']], $pipes);
    fwrite($pipes[0], json_encode($config, JSON_THROW_ON_ERROR));
    fclose($pipes[0]);
    $file = stream_get_contents($pipes[1]);
    $errors = stream_get_contents($pipes[2]);
    same(0, proc_close($process), $errors);

    $path = (string) tempnam(sys_get_temp_dir(), 'cfg');
    file_put_contents($path, $file);
    ob_start();
    $read = require $path;
    $printed = ob_get_clean();
    $errors = Config::load($path)->errors();
    unlink($path);
    same('', $printed);
    same([], $errors);
    // The order of keys doesn't matter, so compare with ==.
    yes($read == $config, 'different: ' . json_encode(array_filter($read, static fn (mixed $v, string $k): bool => $v != $config[$k], ARRAY_FILTER_USE_BOTH)));
});
