// The aircraft fly exactly on their lines, on every shape of screen.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, servers, slideId, start } from './helpers.mjs';

start('demo');

/** Where nose, middle and tail of the large plane are, compared with the band or line it follows. In design pixels. */
const LOOK = `(() => {
  const stage = document.querySelector('.stage');
  const plane = [...stage.querySelectorAll('.slide path')].find((p) => p.getAttribute('d').startsWith('M0 -17'));
  const on = (path, x, y) => new DOMPoint(x, y).matrixTransform(path.getScreenCTM());
  const points = { nose: on(plane, 0, -17), middle: on(plane, 0, 0), tail: on(plane, 0, 16) };
  const band = stage.querySelector('[data-band]'), lines = [...stage.querySelectorAll('[data-line]')];
  if (band) return Object.entries(points).filter(([, p]) => !band.isPointInFill(p.matrixTransform(band.getScreenCTM().inverse()))).map(([name]) => name + ' beside the band');
  if (lines.length !== 2) return ['no line'];
  const unit = lines[0].getScreenCTM().a; // one design pixel
  const end = (line, at) => on(line, ...(({ x, y }) => [x, y])(line.getPointAtLength(at * line.getTotalLength())));
  const [dx, dy] = [points.nose.x - points.tail.x, points.nose.y - points.tail.y], length = Math.hypot(dx, dy);
  const beside = (p) => Math.abs((p.x - points.tail.x) * dy - (p.y - points.tail.y) * dx) / length / unit;
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / unit;
  const [before, after] = [end(lines[0], 1), end(lines[1], 0)];
  return [beside(before) > 3 && 'the line behind is ' + beside(before).toFixed(1) + ' beside the tail', beside(after) > 3 && 'the line ahead is ' + beside(after).toFixed(1) + ' beside the nose',
    (far(before, points.tail) > 14 || far(before, points.tail) < 3) && 'gap at the tail: ' + far(before, points.tail).toFixed(1), (far(after, points.nose) > 14 || far(after, points.nose) < 3) && 'gap at the nose: ' + far(after, points.nose).toFixed(1)].filter(Boolean);
})()`;

describe('aircraft on their lines', () => {
  for (const [width, height] of [[390, 844], [393, 660], [320, 568], [430, 932], [844, 390], [1280, 800]]) {
    test(`${width} x ${height}`, async () => {
      const page = await open('demo', '#screen=story&still=1', { width, height });
      await page.until(`${slideId} === 'welcome'`);
      const seen = [];
      for (let i = 0; i < 15; i++) {
        const id = await page.run(slideId);
        if (['distance', 'longest', 'landing'].includes(id)) { seen.push(id); assert.deepEqual(await page.run(LOOK), [], id); }
        await page.key('ArrowRight');
      }
      assert.equal(seen.length, 3);
      for (const screen of ['turn', 'loading', 'message-refused']) {
        await page.goto(`${servers.demo.url}#screen=${screen}`);
        await page.until(`document.querySelector('[data-screen]') !== null`);
        assert.deepEqual(await page.run(LOOK), [], screen);
      }
      clean(page);
    });
  }
  test('also in saved pictures and the PDF', async () => {
    const page = await open('demo', '#screen=panel', { width: 393, height: 660 });
    await page.until(`document.querySelector('.panel') !== null`);
    await page.run(`window.print = () => {}; [...document.querySelectorAll('.panel button')].find((b) => b.textContent === 'Save all as PDF').click()`);
    await page.until(`document.querySelectorAll('.print-pages .stage').length === 15`);
    // Only one page at a time, in its real size.
    const result = await page.run(`(() => { const all = [...document.querySelectorAll('.print-pages .stage')]; const out = []; const frame = document.createElement('div'); frame.className = 'press';
      const wanted = all.filter((stage) => [...stage.querySelectorAll('.slide path')].some((p) => p.getAttribute('d').startsWith('M0 -17')));
      document.body.replaceChildren(frame);
      for (const stage of wanted) { frame.replaceChildren(stage); out.push(${LOOK}); } return out; })()`);
    assert.deepEqual(result, [[], [], []]);
  });
});
