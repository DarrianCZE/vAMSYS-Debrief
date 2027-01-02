<?php

declare(strict_types=1);

defined('DEBRIEF_ROOT') || exit;

// The pictures of activities. Nothing here contacts the real server.

use Debrief\Look\Logo;
use Debrief\Names\{ActivitiesFile, Banners, Download};
use Debrief\Vamsys\Address;

require_once DEBRIEF_ROOT . '/tests/FakeHttp.php';
require_once DEBRIEF_ROOT . '/tests/FakePictures.php';

test('pictures come only from the picture server of vAMSYS', function (): void {
    foreach (['activities/a.jpg', 'activities/2026/b%20c.png?v=3'] as $fine) {
        yes(Address::isPicture(Address::PICTURES . $fine), $fine);
    }
    foreach (['https://cdn.vamsys.xyz', 'https://cdn.vamsys.xyz/', 'http://cdn.vamsys.xyz/a.jpg', 'https://cdn.vamsys.xyz.evil.example/a.jpg', 'https://cdn.vamsys.xyz@evil.example/a.jpg', 'https://evil.example/https://cdn.vamsys.xyz/a.jpg',
        'https://cdn.vamsys.xyz/../a.jpg', "https://cdn.vamsys.xyz/a.jpg\n", 'https://cdn.vamsys.xyz/a b.jpg', 'https://cdn.vamsys.xyz/<script>', 'file:///etc/passwd', ''] as $wrong) {
        same(false, Address::isPicture($wrong), $wrong);
    }
});
if (!Logo::canDraw()) {
    $GLOBALS['skipped'][] = 'Banners: PHP\'s gd extension isn\'t switched on. Try: php -d extension=gd tests/run.php';
    return;
}
$picture = static function (int $width, int $height, string $type = 'imagejpeg'): string {
    $image = imagecreatetruecolor($width, $height);
    imagefill($image, 0, 0, (int) imagecolorallocate($image, 20, 90, 160));
    ob_start();
    $type($image);
    return (string) ob_get_clean();
};
$activity = static fn (?string $file, ?string $end = '2026-06-01T00:00:00+00:00'): array => ['kind' => 'event', 'name' => 'X', 'start' => null, 'end' => $end, 'leeway' => 0, 'registration' => false, 'picture' => $file === null ? null : Address::PICTURES . $file, 'every_leg' => false, 'rules' => []];
$load = static function (Debrief\Store\Store $store, FakePictures $source, array $activities, float $seconds = 60): ?array {
    $failed = [];
    return Banners::load($store, $source, $activities, $failed, microtime(true) + $seconds);
};
$saved = static fn (Debrief\Store\Store $store): int => count(glob("$store->folder/banner-*.php") ?: []);

test('banners are drawn again in a small size, whole, and nothing hidden survives', function () use ($picture, $activity, $load): void {
    $store = temporaryStore();
    $source = new FakePictures([Address::PICTURES . 'a.jpg' => $picture(1800, 1200) . '<?php evil();', Address::PICTURES . 'b.png' => $picture(300, 900, 'imagepng'), Address::PICTURES . 'c.webp' => $picture(3000, 500, 'imagewebp')]);
    same(null, $load($store, $source, [1 => $activity('a.jpg'), 2 => $activity('b.png'), 3 => $activity('c.webp')]));
    $sizes = [];
    foreach (['a.jpg', 'b.png', 'c.webp'] as $file) {
        $banner = Banners::read($store, Address::PICTURES . $file);
        $bytes = base64_decode(substr($banner['src'], strlen('data:image/jpeg;base64,')));
        same([$banner['width'], $banner['height'], IMAGETYPE_JPEG], array_slice(getimagesizefromstring($bytes), 0, 3), $file);
        yes(!str_contains($bytes, 'evil') && strlen($bytes) < 200000, $file);
        $sizes[] = [$banner['width'], $banner['height']];
    }
    same([[1098, 732], [300, 900], [1098, 183]], $sizes);
    foreach (glob("$store->folder/banner-*.php") as $file) {
        yes(str_starts_with((string) file_get_contents($file), '<?php exit;'), 'it shows something when it is opened');
    }
});
test('broken, huge and wrong files are left out, and the slide has no banner then', function () use ($picture, $activity, $load, $saved): void {
    $store = temporaryStore();
    // The size in the head of a PNG says 20,000 x 20,000 pixels.
    $bomb = substr_replace($picture(10, 10, 'imagepng'), pack('NN', 20000, 20000), 16, 8);
    $files = ['bomb.png' => $bomb, 'text.jpg' => '<html>Not found</html>', 'svg.svg' => '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'empty.jpg' => '', 'gif.gif' => $picture(10, 10, 'imagegif'), 'large.jpg' => $picture(10, 10) . str_repeat('x', 6 * 1024 * 1024)];
    $source = new FakePictures(array_combine(array_map(static fn (string $f): string => Address::PICTURES . $f, array_keys($files)), $files));
    same(null, $load($store, $source, array_map($activity, [...array_keys($files), 'missing.jpg', null])), 'it still ends');
    same([0, 7], [$saved($store), count($source->asked)]);
    same([null, null], [Banners::read($store, Address::PICTURES . 'bomb.png'), Banners::read($store, null)]);
    $store->write('banner-' . substr(hash('sha256', Address::PICTURES . 'x.jpg'), 0, 24), ['jpeg' => '/9j/" onerror="x', 'width' => 5, 'height' => 5]);
    same(null, Banners::read($store, Address::PICTURES . 'x.jpg'), 'a damaged file');
});
test('the same picture is loaded once, known ones not again, and those of other years go', function () use ($picture, $activity, $load, $saved): void {
    $store = temporaryStore();
    $source = new FakePictures([Address::PICTURES . 'a.jpg' => $picture(60, 40), Address::PICTURES . 'b.jpg' => $picture(60, 40)]);
    $load($store, $source, [1 => $activity('a.jpg'), 2 => $activity('a.jpg')]);
    same([1, 1], [count($source->asked), $saved($store)]);
    $load($store, $source, [1 => $activity('a.jpg'), 2 => $activity('b.jpg')]);
    same([2, 2], [count($source->asked), $saved($store)]);
    $load($store, $source, [2 => $activity('b.jpg')]);
    same([2, 1], [count($source->asked), $saved($store)]);
    $store->write('names', ['downloaded' => 'x']);
    $load($store, $source, []);
    same([0, true], [$saved($store), $store->exists('names')], 'only pictures are deleted');
    // Too many: those of the latest activities, and the ones that still go on.
    $many = [];
    for ($i = 1; $i <= Banners::MOST + 5; $i++) {
        $many[$i] = $activity("m$i.jpg", sprintf('2026-%02d-%02dT00:00:00+00:00', intdiv($i, 28) + 1, $i % 28 + 1));
    }
    $many[999] = $activity('open.jpg', null);
    $source = new FakePictures();
    $load($store, $source, $many);
    same([Banners::MOST, Address::PICTURES . 'open.jpg', false], [count($source->asked), $source->asked[0], in_array(Address::PICTURES . 'm1.jpg', $source->asked, true)]);
});
test('banners are loaded in steps of their own, without a token or a request to vAMSYS', function () use ($picture, $activity): void {
    $store = temporaryStore();
    $activities = $files = [];
    for ($i = 1; $i <= 10; $i++) {
        $activities[$i] = $activity("p$i.jpg");
        $files[Address::PICTURES . "p$i.jpg"] = $picture(30, 20);
    }
    unset($files[Address::PICTURES . 'p3.jpg']);
    ActivitiesFile::write($store, 2026, $activities, 'now');
    $store->write('names-download', ['extras' => time()]);
    $http = new FakeHttp([]);
    $step = static fn (FakePictures $pictures): array => (new Download($store, 20, $pictures))->step(Download::client($http, static function (): void {}), 7, 'SECRET', '2027-01-05', 2026);
    $failed = [];
    // The time was over after the first four.
    same([4, 10], Banners::load($store, new FakePictures($files, static fn () => usleep(30000)), $activities, $failed, microtime(true) + 0.02));
    $store->write('names-download', ['extras' => time(), 'failed' => $failed]);
    $rest = new FakePictures($files);
    same([['done' => true], 6, 0, false], [$step($rest), count($rest->asked), count($http->asked), $store->exists('names-download')], 'what failed is not tried again at once');
    // After a long break, everything starts again, with a login.
    $store->write('names-download', ['extras' => time() - 7200]);
    try {
        $step($rest);
    } catch (Debrief\Vamsys\Failure) {
    }
    same('/oauth/token', $http->asked[0]->path ?? null);
});
