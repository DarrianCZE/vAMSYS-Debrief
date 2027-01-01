<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

// The browser writes the ZIP itself. Another program must be able to read it.

if (!class_exists('ZipArchive') || in_array('Settings file in PHP: Node isn\'t installed.', $GLOBALS['skipped'], true)) {
    $GLOBALS['skipped'][] = 'ZIP file: needs Node and PHP\'s zip extension.';
    return;
}
test('another program can read our ZIP files', function (): void {
    $module = json_encode('file:///' . ltrim(str_replace('\\', '/', DEBRIEF_ROOT), '/') . '/public/assets/js/zip.js');
    $script = "import { createZip } from $module; const big = new Uint8Array(70000).map((_, i) => i * 7);"
        . "const zip = createZip([{ name: '01 Žluťoučký kůň.png', bytes: new Uint8Array([1, 2, 255]) }, { name: '02 b.png', bytes: big }, { name: '03 empty.png', bytes: new Uint8Array() }], new Date(2027, 0, 5, 13, 30, 10));"
        . 'process.stdout.write(new Uint8Array(await zip.arrayBuffer()));';
    $process = proc_open(['node', '--input-type=module', '-e', $script], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    $file = (string) tempnam(sys_get_temp_dir(), 'zip');
    file_put_contents($file, stream_get_contents($pipes[1]));
    same(0, proc_close($process));
    $zip = new ZipArchive();
    same(true, $zip->open($file, ZipArchive::CHECKCONS));
    same([3, '01 Žluťoučký kůň.png', "\x01\x02\xff", 70000, ''], [$zip->numFiles, $zip->getNameIndex(0), $zip->getFromIndex(0), strlen((string) $zip->getFromIndex(1)), $zip->getFromIndex(2)]);
    $zip->close();
    // ZIP files store the local time without a time zone, so read it directly.
    ['t' => $time, 'd' => $day] = unpack('vt/vd', (string) file_get_contents($file, false, null, 10, 4));
    same([13, 30, 2027, 1, 5], [$time >> 11, $time >> 5 & 63, ($day >> 9) + 1980, $day >> 5 & 15, $day & 31]);
    unlink($file);
});
