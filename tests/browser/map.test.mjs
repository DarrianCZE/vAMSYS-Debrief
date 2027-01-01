import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, slideId, start, text } from './helpers.mjs';

start('demo', 'long');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Opens the map. Every redraw is counted. */
const map = async (hash = '', options = {}) => {
  const page = await open('demo', `#screen=story&slide=5${hash}`, options);
  await page.until(`${slideId} === 'map'`);
  await page.run(`window.drawings = 0; { const clear = CanvasRenderingContext2D.prototype.clearRect; CanvasRenderingContext2D.prototype.clearRect = function (...a) { window.drawings++; return clear.apply(this, a); }; }`);
  return page;
};
const picture = `document.querySelector('.globe-canvas').toDataURL()`;
/**
 * How many colour values clearly differ between two pictures. Not simply "equal": Chrome draws
 * with or without the graphics card, and single values can then differ by 1 of 255.
 */
const difference = (page, a, b) => page.run(`(async () => {
  const read = async (source) => {
    const image = new Image(); image.src = source; await image.decode();
    const c = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
    c.drawImage(image, 0, 0); return c.getImageData(0, 0, image.width, image.height).data;
  };
  const [x, y] = await Promise.all([read(${JSON.stringify(a)}), read(${JSON.stringify(b)})]);
  return x.length === y.length ? x.reduce((n, v, i) => n + (Math.abs(v - y[i]) > 8), 0) : Infinity;
})()`);
const same = async (page, a, b, message) => { const n = await difference(page, a, b); assert.equal(n, 0, `${message ?? 'the picture changed'}: ${n} values differ`); };
const turned = async (page, a, b) => { const n = await difference(page, a, b); assert.ok(n > 5000, `it hardly moved: ${n} values differ`); };
const hint = `(document.querySelector('.map-hint').hidden ? '' : ${text('.map-hint')})`;
const paused = `document.querySelector('.pause').getAttribute('aria-label') === 'Play'`;
const drag = async (page, [x, y], [toX, toY], steps = 6) => {
  await page.mouse('mousePressed', x, y);
  for (let i = 1; i <= steps; i++) await page.mouse('mouseMoved', x + ((toX - x) * i) / steps, y + ((toY - y) * i) / steps);
  await page.mouse('mouseReleased', toX, toY);
};

describe('turning the globe', () => {
  test('a drag turns it, pauses the story and never changes the slide; "Reset view" goes back', async () => {
    const page = await map();
    const before = await page.run(picture);
    assert.equal(await page.run(hint), 'Drag to look around');
    assert.equal(await page.run(paused), false);
    for (const to of [[60, 350], [340, 350], [200, 480]]) await drag(page, [200, 350], to);
    assert.equal(await page.run(slideId), 'map');
    assert.equal(await page.run(paused), true);
    await turned(page, await page.run(picture), before);
    assert.equal(await page.run(hint), '');
    await wait(9000);
    assert.equal(await page.run(slideId), 'map', 'it stays paused');
    const loaded = () => page.requests.filter((url) => url.startsWith('http')).length;
    const requests = loaded();
    await page.run(`document.querySelector('.map-reset').click()`);
    await page.until(`${hint} === 'Drag to look around'`);
    await wait(100);
    await same(page, await page.run(picture), before, 'not the first view');
    await page.key('ArrowLeft');
    assert.equal(await page.run(slideId), 'airports', 'after a drag with the mouse, the arrow keys still change the slide');
    assert.equal(loaded(), requests, 'turning and resetting must not load anything');
    clean(page);
  });
  test('taps, tiny movements and swipes next to the globe belong to the story', async () => {
    const page = await map('&still=1&pilot=max');
    const go = async (name) => { assert.equal(await page.run(slideId), name); await page.key(name === 'guess' ? 'ArrowLeft' : 'ArrowRight'); assert.equal(await page.run(slideId), 'map'); };
    await drag(page, [250, 350], [250, 350], 1);
    await go('guess');
    await drag(page, [250, 350], [253, 353], 2);
    await go('guess');
    await drag(page, [60, 350], [60, 350], 1);
    await go('airports');
    await drag(page, [300, 130], [150, 130]); // on the heading
    await go('guess');
    await drag(page, [300, 800], [150, 800]); // at the bottom
    await go('guess');
    await drag(page, [380, 200], [250, 200]); // in the corner beside the globe
    await go('guess');
    clean(page);
  });
  test('arrow keys turn it only while it has the focus', async () => {
    const page = await map('&still=1');
    const before = await page.run(picture);
    await page.run(`document.querySelector('.globe-canvas').focus()`);
    await page.key('ArrowRight');
    assert.equal(await page.run(slideId), 'map');
    await turned(page, await page.run(picture), before);
    await page.key('Tab');
    assert.equal(await page.run('document.activeElement.textContent'), 'Reset view');
    await page.run('document.activeElement.blur()');
    await page.key('ArrowRight');
    assert.equal(await page.run(slideId), 'guess');
  });
  test('the focus is easy to see', async () => {
    const page = await map('&still=1');
    for (let i = 0; i < 12 && !(await page.run(`document.activeElement.matches('.globe-canvas')`)); i++) await page.key('Tab');
    const [width, style] = await page.run(`(() => { const s = getComputedStyle(document.activeElement); return [s.outlineWidth, s.outlineStyle]; })()`);
    assert.deepEqual([width, style], ['3px', 'solid']);
  });
});

describe('drawing', () => {
  test('the lines draw in, and then nothing is drawn any more', async () => {
    const page = await map('', { reducedMotion: false });
    const early = await page.run(picture);
    await wait(3000);
    await turned(page, await page.run(picture), early);
    const drawn = await page.run('drawings');
    await wait(700);
    assert.equal(await page.run('drawings'), drawn);
  });
  test('with reduced motion it is finished at once and doesn\'t roll on', async () => {
    const page = await map('&still=1', { reducedMotion: true });
    const before = await page.run(picture);
    await wait(500);
    await same(page, await page.run(picture), before);
    await drag(page, [200, 350], [100, 350]);
    const after = await page.run(picture);
    await wait(500);
    await turned(page, after, before);
    await same(page, await page.run(picture), after);
  });
  test('turning stays fast with 45 routes', async () => {
    const page = await map('&still=1&pilot=max', { scale: 3 });
    const time = await page.run(`(async () => { const c = document.querySelector('.globe-canvas'); c.focus(); const began = performance.now();
      for (let i = 0; i < 40; i++) c.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true })); c.getContext('2d').getImageData(0, 0, 1, 1); return (performance.now() - began) / 40; })()`);
    assert.ok(time < 16, `${time.toFixed(1)} ms for one picture`);
  });
  test('it fits every screen and turns with the phone', async () => {
    const page = await map('&still=1&pilot=max');
    for (const [width, height] of [[320, 568], [844, 390], [1280, 800], [390, 844]]) {
      await page.resize(width, height);
      await wait(150);
      const [wide, high, canvasWide, canvasHigh] = await page.run(`(() => { const c = document.querySelector('.globe-canvas'); const r = c.getBoundingClientRect(); return [r.width, r.height, c.width, c.height]; })()`);
      assert.ok(Math.abs(canvasWide / canvasHigh - wide / high) < 0.01, `stretched at ${width} x ${height}`);
    }
  });
});

describe('saved files', () => {
  test('they show the first view, also after turning, and name what is beyond the horizon', async () => {
    const page = await map('&still=1&pilot=max');
    await page.run('window.print = () => {}; 1');
    const saved = async () => {
      for (let i = 0; i < 12 && (await page.run(slideId)) !== 'summary'; i++) await page.key('ArrowRight');
      await page.run(`document.querySelector('.summary .button').click()`);
      await page.run(`[...document.querySelectorAll('.panel button')].find((b) => b.textContent === 'Save all as PDF').click()`);
      await page.until(`document.querySelector('.print-pages') && !document.querySelector('.panel .button[aria-disabled]')`);
      const result = await page.run(`(() => { const p = document.querySelectorAll('.print-pages .map-slide'); return [p.length, p[0].querySelector('canvas').toDataURL(), p[0].querySelector('.map-hint').textContent, p[0].querySelector('.map-reset') === null]; })()`);
      await page.run(`document.querySelector('.panel-close').click()`);
      for (let i = 0; i < 14 && (await page.run(slideId)) !== 'map'; i++) await page.key('ArrowLeft');
      return result;
    };
    const first = await saved();
    await drag(page, [200, 350], [60, 300]);
    const second = await saved();
    await same(page, first[1], second[1], 'the saved picture changed after turning');
    assert.equal(first[0], 1);
    assert.match(first[2], /^\d airports? beyond the horizon$/);
    assert.equal(first[3], true);
  });
});

test('screen readers get the routes, the most flown one and the main base', async () => {
  const page = await map('&still=1');
  const spoken = await page.run(text('.story > .sr-only'));
  assert.match(spoken, /18 different routes\. Most flown: QEX–QAV, 35 flights\. Your main base: QEX\./);
  assert.match(await page.run(`document.querySelector('.globe-canvas').getAttribute('aria-label')`), /main base QEX/);
});
