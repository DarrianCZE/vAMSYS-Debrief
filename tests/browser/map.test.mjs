import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, servers, slideId, start, text } from './helpers.mjs';

start('demo', 'long');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const airports = (...list) => list.map(([code, lon, lat], i) => ({ code, lon, lat, flights: i ? 30 - i : 99 }));
const star = (list) => ({ number: list.length - 1, airports: list, routes: list.slice(1).map((a, i) => [0, i + 1, a.flights]) });
/** More pilots than the demo has, all made up. */
const PILOTS = {
  one: star(airports(['QEX', 12.65, 55.6], ['QNP', 0.1, 51.5])),
  region: star(airports(['QEX', 12.65, 55.6], ['QNP', 0.1, 51.5], ['QCB', 2.7, 39.6], ['QLS', 11.1, 60.2], ['QDS', -3.6, 40.5], ['QCI', 25.2, 35.3], ['QFJ', 18.9, 69.7], ['QSC', -16.3, 28], ['QRE', -22.6, 64], ['QRA', 28.8, 41.3])),
  world: star(airports(['QEX', 12.65, 55.6], ['QNP', 0.1, 51.5], ['QFP', -73.8, 40.6], ['QAV', 55.4, 25.3], ['QRN', 18.6, -34], ['QTI', 100.7, 13.7], ['QTO', 104, 1.4], ['QTU', 140.4, 35.8], ['QRR', -46.5, -23.4])),
  south: star(airports(['QSA', 151.2, -33.9], ['QSB', 144.8, -37.7], ['QSD', 153.1, -27.4], ['QSE', 115.9, -31.9], ['QSF', 174.8, -37], ['QSG', 147.5, -42.8], ['QSH', 130.9, -12.4])),
  islands: star(airports(['QEX', 23.9, 37.9], ['QAA', 22.9, 40.5], ['QAB', 25.1, 37.4], ['QAC', 25.5, 36.4], ['QAD', 25.4, 37.1], ['QAE', 27.1, 36.8], ['QAF', 28.1, 36.4], ['QAG', 26.9, 37.7], ['QAH', 26.1, 38.3], ['QAI', 26.6, 39.1], ['QAJ', 25.2, 35.3], ['QAL', 24.1, 35.5], ['QNP', 0.1, 51.5], ['QCB', 2.7, 39.6], ['QLS', 10, 53.6])),
};
/** Notes how large the globe of the last picture is, and where its airports and codes are, in design pixels. They can't be read from the page. */
const WATCH = (pilot) => `(() => {
  const P = CanvasRenderingContext2D.prototype; const { clearRect, arc, fillText } = P;
  const seen = (c) => c.canvas.isConnected && c.canvas.classList.contains('globe-canvas') && !c.canvas.closest('.print-pages, .press') ? window : window.saved ??= {};
  P.clearRect = function (...a) { Object.assign(seen(this), { dots: [], codes: [] }); return clearRect.apply(this, a); };
  P.arc = function (x, y, r, ...a) { const w = seen(this); if (r > 60 && a[0] === 0) w.size = r; else if (r === 9) w.dots?.unshift([x, y]); else if (r === 3.4) w.dots?.push([x, y]); return arc.call(this, x, y, r, ...a); };
  P.fillText = function (text, x, y) { seen(this).codes?.push([text, x, y, this.measureText(text).width]); return fillText.call(this, text, x, y); };
  const own = ${JSON.stringify(PILOTS[pilot] ?? null)}; const load = window.fetch;
  if (own) window.fetch = async (url, ...a) => { const answer = await load(url, ...a); if (!String(url).includes('demo.php')) return answer; const story = await answer.json(); story.slides.find(({ id }) => id === 'map').data = own; return new Response(JSON.stringify(story)); };
})()`;
/** Opens the map. Every redraw is counted. */
const map = async (hash = '', { pilot = null, touch = false, server = 'demo', ...options } = {}) => {
  const page = await open(server, 'assets/icon.svg', options);
  if (touch) await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await page.cdp('Page.addScriptToEvaluateOnNewDocument', { source: WATCH(pilot) });
  await page.goto(`${servers[server].url}#screen=story&slide=5${hash}`);
  await page.until(`${slideId} === 'map' && window.dots?.length > 0`);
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
const hint = `(document.querySelector('.map-sign').hidden ? '' : ${text('.map-hint')})`;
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
    assert.equal(await page.run(hint), 'Drag to look around, scroll to zoom');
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
    await page.until(`document.querySelector('.map-reset').hidden && ${hint} === ''`);
    await wait(700);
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

const button = (name) => `[...document.querySelectorAll('.map-slide button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === '${name}')`;
const off = (name) => `${button(name)}.getAttribute('aria-disabled') === 'true'`;
const dots = (page) => page.run('window.dots');
const size = (page) => page.run('window.size');
const near = (a, b, what, most = 2) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= most, `${what}: ${a.map(Math.round)} instead of ${b.map(Math.round)}`);
/** One or two fingers. Each list is where they are at that moment; a finger that is missing was lifted. */
const fingers = async (page, ...moments) => {
  const send = async (type, points) => {
    await page.cdp('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    await page.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(1))))'); // movements arrive with the next picture
  };
  let last = [];
  for (const now of moments) {
    const has = (list, [id]) => list.some((finger) => finger[0] === id);
    // "touchEnd" names the fingers that go up, and the others stay.
    for (const finger of last.filter((f) => !has(now, f))) await send('touchEnd', [finger]);
    if (now.length > 0) await send(now.some((f) => !has(last, f)) ? 'touchStart' : 'touchMove', now);
    last = now;
  }
};
const A = 1; const B = 2;
/** Which fingers the page really noticed, so that no test passes because nothing arrived. */
const noticed = `window.noticed ??= (() => { const all = []; for (const type of ['pointerdown', 'pointerup', 'pointercancel']) addEventListener(type, () => all.push(type.slice(7)), true); return all; })()`;
const wheel = (page, x, y, deltaY, modifiers = 0) => page.cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY, modifiers });
const stays = async (page, what) => assert.deepEqual([await page.run(slideId), await page.run(paused)], ['map', true], what);

describe('the sign', () => {
  const handAt = `document.querySelector('.map-hand').getBoundingClientRect().left`;
  test('the hand moves twice and the globe with it, without stopping the story; then both are where they were', async () => {
    const page = await map('', { reducedMotion: false, pilot: 'region' });
    const [hand, places] = [await page.run(handAt), await dots(page)];
    const way = await page.run(`(async () => { const all = []; const began = performance.now(); while (performance.now() - began < 3600) { await new Promise(requestAnimationFrame); all.push([${handAt}, window.dots[0][0], window.codes.map(([c]) => c).sort().join()]); } return all; })()`);
    const [left, right] = [Math.min(...way.map(([x]) => x)), Math.max(...way.map(([x]) => x))];
    assert.ok(hand - left > 9 && hand - left < 10.5 && right - hand > 9 && right - hand < 10.5, `the hand moved from ${left} to ${right}`);
    const globe = way.map(([, x]) => x - places[0][0]);
    // 26 pixels in the middle of the globe, and less where it curves away.
    assert.ok(Math.min(...globe) < -8 && Math.max(...globe) > 8 && Math.max(...globe.map(Math.abs)) < 26.1, `the globe follows, by ${Math.min(...globe)} to ${Math.max(...globe)}`);
    // Codes come in with the lines, and then stay the same.
    assert.equal(new Set(way.slice(way.length / 2).map(([, , codes]) => codes)).size, 1);
    assert.deepEqual([await page.run(handAt), await dots(page), await page.run(paused), await page.run(hint)], [hand, places, false, 'Drag to look around, scroll to zoom']);
    clean(page);
  });
  test('the first touch ends it for good, and then only airports on the far side are worth a text', async () => {
    const act = { drag: (p) => drag(p, [200, 350], [150, 350]), wheel: (p) => wheel(p, 200, 350, -100), button: (p) => p.run(`${button('Zoom in')}.click()`), key: async (p) => { await p.run(`document.querySelector('.globe-canvas').focus()`); await p.key('ArrowUp'); } };
    for (const [name, action] of Object.entries(act)) {
      const page = await map('', { reducedMotion: false, pilot: 'world' });
      assert.match(await page.run(hint), /^Drag to see \d\u00a0more airports$/, 'the sign says it from the start');
      await wait(1100);
      await action(page);
      await page.until(`${hint} === '' && !${button('Reset view')}.hidden`);
      await page.run(`${button('Reset view')}.click()`);
      await page.until(`${hint}.startsWith('Drag to see') && document.querySelector('.map-hand').hidden`);
      assert.equal(await page.run(`${button('Reset view')}.hidden`), true, name);
    }
  });
});

describe('zooming', () => {
  const touch = async (pilot = 'region') => {
    const page = await map('', { pilot, touch: true, mobile: true });
    assert.equal(await page.run(hint).then((words) => /pinch to zoom|more airports/.test(words)), true, 'the text fits a touch screen');
    await page.run(noticed);
    return page;
  };
  test('two fingers zoom around the place between them, turn the globe, and never change the slide', async () => {
    const page = await touch();
    const first = await size(page);
    await fingers(page, [[A, 150, 380]], [[A, 150, 380], [B, 250, 380]], [[A, 125, 380], [B, 275, 380]], [[A, 100, 380], [B, 300, 380]]);
    const big = await dots(page);
    assert.ok(Math.abs((await size(page)) / first - 2) < 0.01, 'twice as far apart, twice as large');
    await fingers(page, [[A, 60, 420], [B, 260, 420]]);
    const moved = await dots(page);
    assert.ok(moved[0][0] < big[0][0] - 15 && moved[0][1] > big[0][1] + 15, `both fingers turn it: from ${big[0]} to ${moved[0]}`);
    await fingers(page, [[A, 60, 420], [B, 260, 420]], []);
    await stays(page);
    clean(page);
  });
  test('one finger may be beside the globe, and may come first or second', async () => {
    for (const order of [[A, B], [B, A]]) {
      const page = await touch('world');
      const before = await size(page);
      const on = [A, 195, 350]; const beside = [B, 195, 130];
      const first = order[0] === A ? on : beside;
      await fingers(page, [first], [on, beside], [[A, 195, 380], beside], [[A, 195, 430], beside]);
      assert.ok(Math.abs((await size(page)) / before - 300 / 220) < 0.01, order.join());
      await fingers(page, [[A, 195, 430], beside], []);
      await stays(page, order.join());
    }
  });
  test('when one finger is lifted, the other goes on turning', async () => {
    const page = await touch();
    await fingers(page, [[A, 150, 380]], [[A, 150, 380], [B, 250, 380]], [[A, 110, 380], [B, 290, 380]]);
    const [big, large] = [await dots(page), await size(page)];
    await fingers(page, [[A, 110, 380], [B, 290, 380]], [[B, 290, 380]], [[B, 250, 380]], [[B, 190, 380]]);
    const after = await dots(page);
    assert.ok(Math.abs((await size(page)) / large - 1) < 1e-9 && big[0][0] - after[0][0] > 25, `same size, but turned: ${large} to ${await size(page)}, from ${big[0]} to ${after[0]}`);
    await fingers(page, [[B, 190, 380]], []);
    await stays(page);
    assert.deepEqual(await page.run('window.noticed'), ['down', 'down', 'up', 'up']);
  });
  test('a second finger during a drag is no swipe, and two that only rest do nothing', async () => {
    const page = await touch();
    await fingers(page, [[A, 300, 350]], [[A, 250, 350]], [[A, 200, 350]], [[A, 200, 350], [B, 300, 420]], [[A, 180, 350], [B, 300, 420]], [[B, 300, 420]], [[B, 180, 420]], []);
    await stays(page);
    assert.deepEqual(await page.run('window.noticed'), ['down', 'down', 'up', 'up']);
    const calm = await touch();
    const before = await dots(calm);
    await fingers(calm, [[A, 150, 380]], [[A, 150, 380], [B, 250, 380]], [[B, 250, 380]], []);
    await wait(200);
    assert.deepEqual([await calm.run(slideId), await calm.run(paused), await calm.run(`${button('Reset view')}.hidden`), await dots(calm)], ['map', false, true, before]);
    await fingers(calm, [[A, 250, 380]], []);
    await calm.until(`${slideId} === 'guess'`); // one finger is a tap again
  });
  test('the wheel zooms over the globe and keeps the place under it; beside the globe it does nothing', async () => {
    const page = await map('', { pilot: 'world' });
    await page.run(`window.wheels = []; addEventListener('wheel', (e) => wheels.push(e.defaultPrevented)); 1`);
    const before = await dots(page);
    for (const [x, y] of [[195, 130], [195, 800], [385, 205]]) await wheel(page, x, y, -200);
    await wheel(page, 195, 350, 200); // already the smallest size
    await page.until('wheels.length === 4');
    assert.deepEqual([await page.run('wheels'), await dots(page), await page.run(paused)], [[false, false, false, true], before, false]);
    await wheel(page, ...before[0], -200); await wheel(page, ...before[0], -200);
    await page.until('wheels.length === 6');
    near((await dots(page))[0], before[0], 'the place under the mouse');
    await stays(page);
    for (let i = 0; i < 30; i++) await wheel(page, 195, 350, -240);
    await page.until(off('Zoom in'));
    for (let i = 0; i < 30; i++) await wheel(page, 195, 350, 240);
    await page.until(off('Zoom out'));
    assert.equal(await page.run(`${button('Reset view')}.hidden`), false, 'the smallest size can still be turned');
    clean(page);
  });
  test('the buttons go to the closest view in equal steps, and the one that does nothing stays focusable', async () => {
    for (const pilot of Object.keys(PILOTS)) {
      const page = await map('', { pilot });
      assert.deepEqual([await page.run(off('Zoom in')), await page.run(off('Zoom out'))], [false, true], pilot);
      const before = await page.run(picture);
      let steps = 0;
      for (; steps < 20 && !(await page.run(off('Zoom in'))); steps++) {
        await page.run(`${button('Zoom in')}.click()`);
        const [x, y] = (await dots(page))[0];
        assert.ok(x > 0 && x < 390 && y > 172 && y < 560, `${pilot}: the main base is in sight, at ${x}, ${y}`);
      }
      assert.ok(steps >= 1 && steps <= 8, `${pilot}: ${steps} steps`);
      assert.equal(await page.run(`getComputedStyle(${button('Zoom in')}).borderStyle`), 'dashed');
      const closest = await page.run(picture);
      await page.run(`${button('Zoom in')}.focus(); ${button('Zoom in')}.click()`);
      assert.equal(await page.run(`document.activeElement === ${button('Zoom in')}`), true);
      await same(page, await page.run(picture), closest, 'nothing happens any more');
      for (let i = 0; i < steps; i++) await page.run(`${button('Zoom out')}.click()`);
      assert.equal(await page.run(off('Zoom out')), true, `${pilot}: as many steps back`);
      await page.run(`${button('Reset view')}.click()`);
      await same(page, await page.run(picture), before, `${pilot}: not the first view`);
      await stays(page);
    }
  });
  test('a press on a button is no tap, and around the buttons tapping and swiping work', async () => {
    const page = await map('', { pilot: 'region' });
    const box = await page.run(`(() => { const r = document.querySelector('.map-zoom').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()`);
    const middle = [(box[0] + box[2]) / 2, box[1] + 22];
    await drag(page, middle, middle, 1);
    await stays(page);
    const go = async (name) => { await page.until(`${slideId} === '${name}'`); await page.key(name === 'guess' ? 'ArrowLeft' : 'ArrowRight'); await page.until(`${slideId} === 'map'`); };
    for (const spot of [[box[0] - 8, middle[1]], [box[2] + 8, middle[1]], [middle[0], box[1] - 8]]) { await drag(page, spot, spot, 1); await go('guess'); }
    await drag(page, [middle[0], box[3] + 60], [middle[0] - 120, box[3] + 60]); await go('guess');
    clean(page);
  });
  test('the keys: focus order, plus and minus, and "Reset view" gives the focus to the globe', async () => {
    const page = await map('&still=1', { pilot: 'region' });
    const name = `(document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent)`;
    for (let i = 0; i < 12 && !(await page.run(`document.activeElement.matches('.globe-canvas')`)); i++) await page.key('Tab');
    assert.equal(await page.run(name), 'Globe with the routes flown, main base QEX. Turn it with the arrow keys, zoom with plus and minus.');
    const order = async () => { await page.run(`document.querySelector('.globe-canvas').focus()`); const all = []; for (let i = 0; i < 4; i++) { await page.key('Tab'); all.push(await page.run(name)); } return all; };
    assert.deepEqual((await order()).slice(0, 2), ['Zoom in', 'Zoom out'], 'without "Reset view"');
    await page.run(`document.querySelector('.globe-canvas').focus()`);
    const [before, first] = [await dots(page), await size(page)];
    const press = (key, modifiers = {}) => page.run(`!document.querySelector('.globe-canvas').dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', bubbles: true, cancelable: true, ...${JSON.stringify(modifiers)} }))`);
    assert.equal(await press('+', { ctrlKey: true }), false, 'the zoom of the browser still works');
    assert.deepEqual(await dots(page), before);
    assert.equal(await press('+'), true);
    const one = await size(page);
    await press('=');
    assert.ok(one > first * 1.2 && Math.abs((await size(page)) / one - one / first) < 1e-6, 'equal steps');
    await press('-'); await press('-');
    assert.equal(await page.run(off('Zoom out')), true);
    assert.deepEqual((await order()).slice(0, 3), ['Reset view', 'Zoom in', 'Zoom out']);
    await page.run(`document.querySelector('.globe-canvas').focus()`); await page.key('Tab'); await page.key('Enter');
    assert.equal(await page.run(`document.activeElement.matches('.globe-canvas')`), true);
    await page.key('Tab');
    await page.key('ArrowRight');
    assert.equal(await page.run(slideId), 'guess', 'on a button, the arrow keys change the slide');
  });
  test('with reduced motion, nothing moves by itself; otherwise a press moves for a moment', async () => {
    const calm = await map('', { pilot: 'region', reducedMotion: true });
    await calm.run(`${button('Zoom in')}.click()`);
    const [count, at] = [await calm.run('drawings'), await dots(calm)];
    await wait(1200);
    assert.deepEqual([await calm.run('drawings'), await dots(calm)], [count, at], 'finished at once');
    assert.equal(await calm.run(`document.querySelector('.map-hand').style.transform`), '');
    const page = await map('', { pilot: 'region', reducedMotion: false });
    await wait(3600);
    const before = await size(page);
    await page.run(`${button('Zoom in')}.click()`);
    await wait(600);
    assert.ok((await size(page)) > before * 1.2);
    const drawn = await page.run('drawings');
    assert.ok(drawn > 3, 'it moved');
    await wait(300);
    assert.equal(await page.run('drawings'), drawn, 'and stopped');
  });
});

describe('every pilot on every screen', () => {
  const OVERLAPS = `(() => {
    const stage = document.querySelector('.stage').getBoundingClientRect(); const unit = document.querySelector('.globe-ruler').getBoundingClientRect().width / 100; const out = [];
    const box = (e) => { const r = e.getBoundingClientRect(); return { left: (r.left - stage.left) / unit, top: (r.top - stage.top) / unit, right: (r.right - stage.left) / unit, bottom: (r.bottom - stage.top) / unit }; };
    const [sign, zoom] = [box(document.querySelector('.map-sign')), box(document.querySelector('.map-zoom'))]; const wide = stage.width / unit;
    const inside = ([x, y], b, room) => x > b.left - room && x < b.right + room && y > b.top - room && y < b.bottom + room;
    window.dots.forEach((d, i) => { if (inside(d, zoom, 3)) out.push('airport ' + i + ' is under the buttons'); if (inside(d, sign, 3)) out.push('airport ' + i + ' is under the sign'); });
    for (const [code, x, y, w] of window.codes) for (const [name, b] of [['buttons', zoom], ['sign', sign]]) if (x < b.right && x + w > b.left && y > b.top && y - 12 < b.bottom) out.push(code + ' is under the ' + name);
    if (sign.right > zoom.left || zoom.right > wide || sign.left < 0) out.push('the sign and the buttons need more room');
    for (const b of document.querySelectorAll('.map-zoom button')) { const r = b.getBoundingClientRect(); if (r.width < 44 || r.height < 44) out.push('a button is too small: ' + r.width); }
    const hint = document.querySelector('.map-hint'); if (hint.scrollWidth > hint.clientWidth + 1) out.push('the text is cut off');
    return out; })()`;
  for (const size of [[390, 844], [393, 660], [320, 568], [1280, 900]]) test(`${size.join(' x ')}: nothing covers an airport or a code`, async () => {
    for (const pilot of Object.keys(PILOTS)) {
      const page = await map('&still=1', { pilot, width: size[0], height: size[1] });
      assert.deepEqual(await page.run(OVERLAPS), [], pilot);
      assert.ok((await page.run('window.codes.length')) >= 2, pilot);
      assert.equal(await page.run('document.documentElement.scrollWidth > innerWidth'), false);
    }
  });
});

test('long translations stay clear of the heading and the buttons', async () => {
  for (const [width, height] of [[390, 844], [320, 568]]) {
    const page = await map('&still=1', { server: 'long', pilot: 'region', width, height });
    const look = async () => page.run(`(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); const e = r(document.querySelector('.map-sign').hidden ? '.map-reset' : '.map-sign'); return [e.right <= r('.map-zoom').left, e.top > r('.map-heading').bottom + 100, e.bottom < r('.map-facts').top]; })()`);
    assert.deepEqual(await look(), [true, true, true], `the sign at ${width}`);
    await page.run(`document.querySelector('.map-zoom button').click()`);
    assert.deepEqual(await look(), [true, true, true], `"Reset view" at ${width}`);
  }
});

describe('drawing', () => {
  test('the lines draw in, and then nothing is drawn any more', async () => {
    const page = await map('', { reducedMotion: false });
    const early = await page.run(picture);
    await wait(3800); // the sign stands still, too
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
  test('they show the same first view as the slide, which leaves room for the buttons', async () => {
    for (const pilot of Object.keys(PILOTS)) {
      const page = await map('&still=1', { pilot });
      const onSlide = await dots(page);
      await page.run('window.print = () => {}; 1');
      for (let i = 0; i < 12 && (await page.run(slideId)) !== 'summary'; i++) await page.key('ArrowRight');
      await page.run(`document.querySelector('.summary .button').click()`);
      await page.run(`[...document.querySelectorAll('.panel button')].find((b) => b.textContent === 'Save all as PDF').click()`);
      await page.until(`document.querySelector('.print-pages') && !document.querySelector('.panel .button[aria-disabled]')`);
      const inFile = await page.run('window.saved.dots');
      assert.equal(inFile.length, onSlide.length);
      inFile.forEach((d, i) => near(d, onSlide[i], `${pilot}, airport ${i}`, 0.5));
      assert.deepEqual(await page.run(`[...document.querySelectorAll('.print-pages .map-slide :is(button, .map-hand)')].length`), 0);
    }
  });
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
