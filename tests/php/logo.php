<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

use Debrief\Look\{Logo, Look};

test('names and colours of the look are checked, and a damaged file falls back to neutral', function (): void {
    same(['Example', '', null, null, null, null], [Look::cleanName('  Example '), Look::cleanName(''), Look::cleanName("two\nlines"), Look::cleanName(str_repeat('x', 61)), Look::cleanName(5), Look::cleanName("\xff")]);
    same([true, false, false, false], [Look::isColour('#00594f'), Look::isColour('#00594F; }'), Look::isColour('red'), Look::isColour(null)]);
    $store = temporaryStore();
    foreach ([['primary' => 'red', 'secondary' => '#ffffff'], ['name' => ['x'], 'logos' => 'x'], ['logos' => ['light' => '../../x', 'other' => 'abcdef12']]] as $wrong) {
        $store->write('look', $wrong);
        $look = Look::read($store);
        same(['', '#24425c', '#c9d6df', [], false], [$look->name, $look->primary, $look->secondary, $look->logos, $look->chosen]);
    }
});
if (!Logo::canDraw()) {
    $GLOBALS['skipped'][] = 'Logos: PHP\'s gd extension isn\'t switched on. Try: php -d extension=gd tests/run.php';
    return;
}
test('logos are drawn again, so nothing hidden in the file survives', function (): void {
    $store = temporaryStore();
    $picture = static function (int $width, int $height, callable $write): string {
        $image = imagecreatetruecolor($width, $height);
        imagefill($image, 0, 0, (int) imagecolorallocate($image, 200, 30, 30));
        ob_start();
        $write($image);
        return (string) ob_get_clean();
    };
    $png = $picture(20, 10, static fn ($i) => imagepng($i));
    foreach ([$png, $picture(20, 10, static fn ($i) => imagejpeg($i)), $picture(20, 10, static fn ($i) => imagewebp($i)), $png . '<?php echo "HIDDEN"; ?>'] as $file) {
        $print = Logo::save($store, 'light', $file);
        yes(preg_match('/^[0-9a-f]{16}$/', $print) === 1, $print);
        $saved = (string) Logo::read($store, 'light');
        same([20, 10, IMAGETYPE_PNG], array_slice((array) getimagesizefromstring($saved), 0, 3));
        yes(!str_contains($saved, 'HIDDEN'), 'something hidden survived');
    }
    // A tiny file that claims to be huge: only its first bytes are needed for that.
    $bomb = substr($png, 0, 16) . pack('NN', 30000, 30000) . substr($png, 24);
    foreach ([
        '<?php system("x");' => 'PNG, JPEG or WebP', '<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>' => 'PNG, JPEG or WebP', '' => 'PNG, JPEG or WebP', "GIF89a\x01\x00\x01\x00\x00\x00\x00;" => 'PNG, JPEG or WebP',
        $bomb => '2000', $picture(2001, 5, static fn ($i) => imagepng($i)) => '2000', str_repeat('x', 1048577) => '1 MB', substr($png, 0, 40) => 'can read',
    ] as $file => $reason) {
        $answer = Logo::save($store, 'dark', (string) $file);
        yes(str_starts_with($answer, '!') && str_contains($answer, $reason), "$reason: $answer");
        same(null, Logo::read($store, 'dark'));
    }
});
