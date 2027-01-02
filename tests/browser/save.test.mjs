import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { KEEP_PAGES, clean, open, servers, slideId, start, text } from './helpers.mjs';

start('demo', 'long');

const click = (label) => `[...document.querySelectorAll('.panel button')].find((b) => b.textContent === ${JSON.stringify(label)}).click()`;
const status = text('.panel-status');
// Catches files instead of saving them, and every letter that is drawn on a canvas.
const CATCH = `window.saved = []; window.drawn = '';
  URL.createObjectURL = (blob) => { window.saved.push({ blob }); return 'blob:none'; };
  HTMLAnchorElement.prototype.click = function () { window.saved.at(-1).name = this.download; };
  const fill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (...a) { window.drawn += a[0]; return fill.apply(this, a); };
  ${KEEP_PAGES}`;
const [SUMMARY, ALL] = ['Share the summary', 'Share all slides as one picture'];
const ready = `document.querySelector('.panel-status').textContent && !document.querySelector('.panel .button[aria-disabled]')`;
const panel = async (server = 'demo', hash = '', options) => {
  const page = await open(server, `#screen=panel${hash}`, options);
  await page.until(`document.querySelector('.panel') !== null`);
  await page.run(CATCH);
  return page;
};
const bytes = (i) => `saved[${i}].blob.arrayBuffer().then((b) => btoa([...new Uint8Array(b)].map((x) => String.fromCharCode(x)).join('')))`;

describe('panel', () => {
  test('the focus moves in, stays in and returns; Escape, the cross and the background close it', async () => {
    const page = await panel();
    const active = 'document.activeElement.textContent';
    assert.equal(await page.run(active), 'Keep your Debrief');
    const seen = new Set();
    for (let i = 0; i < 14; i++) {
      await page.key('Tab');
      if (await page.run('document.activeElement !== document.body')) {
        assert.ok(await page.run(`document.querySelector('.panel').contains(document.activeElement)`), 'the focus left the panel');
        seen.add(await page.run(`document.activeElement.getAttribute('aria-label') ?? (document.activeElement.textContent || document.activeElement.type)`));
      }
    }
    assert.deepEqual([...seen].sort(), ['Close', ALL, SUMMARY, 'checkbox']);
    await page.key('ArrowLeft');
    assert.equal(await page.run(slideId), 'summary', 'arrow keys must not turn the page');
    for (const close of [`dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`, `document.querySelector('.panel-close').click()`, `document.querySelector('.panel-shade').click()`]) {
      await page.run(close);
      assert.deepEqual(await page.run(`[document.querySelector('.panel') === null, ${active}, document.querySelectorAll('[inert]').length]`), [true, 'Save and share', 0]);
      await page.run('document.activeElement.click()');
    }
    clean(page);
  });
  test('it fits small and large screens', async () => {
    for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) {
      const page = await panel('demo', '', { width, height });
      assert.deepEqual(await page.run(`(() => { const p = document.querySelector('.panel').getBoundingClientRect(); const s = document.querySelector('.stage').getBoundingClientRect(); return [p.left >= s.left - 1, p.right <= s.right + 1, p.top >= s.top - 1, document.querySelector('.panel').scrollWidth <= Math.ceil(p.width)]; })()`), [true, true, true, true], `${width} x ${height}`);
    }
  });
});

describe('files', () => {
  test('the summary and the picture of all slides, without any request', async () => {
    const page = await panel();
    const requests = page.requests.length;
    await page.run(click(SUMMARY));
    await page.until(`${status}.includes('Saved')`);
    await page.run(click(ALL));
    assert.match(await page.run(status), /One moment|Slide \d+ of 15/, 'it says at once that it works');
    await page.until('saved.length === 2 && saved[1].name');
    assert.deepEqual(await page.run('saved.map((f) => [f.name, f.blob.type])'), [['Example Virtual Debrief 2026.png', 'image/png'], ['Example Virtual Debrief 2026 - all slides.png', 'image/png']]);
    const size = async (i) => { const png = Buffer.from(await page.run(bytes(i)), 'base64'); return [png.readUInt32BE(16), png.readUInt32BE(20), png.length]; };
    assert.deepEqual((await size(0)).slice(0, 2), [1080, 2337]);
    const [width, height, length] = await size(1);
    assert.deepEqual([width, height], [3713, 3345]);
    assert.ok(length < 8e6, `${length} bytes: many chats refuse large files`);
    assert.equal(await page.run(`pages.querySelectorAll('.poster > .stage').length`), 15);
    // A missing part must be left out, not written as a word.
    assert.deepEqual(await page.run(`(() => { const walk = document.createTreeWalker(pages, NodeFilter.SHOW_TEXT); const all = []; while (walk.nextNode()) all.push(walk.currentNode.data.trim()); return [all.length > 50, all.filter((text) => /^(false|null|undefined|NaN)$/.test(text))]; })()`), [true, []]);
    const all = await page.run('pages.textContent');
    assert.match(all, /^Example Virtual2026Alex’s Debrief/);
    assert.match(all, /It was the A20N\./, 'the guess shows its answer');
    assert.doesNotMatch(all, /Save and share|Join our Discord|Take a guess/);
    assert.deepEqual(page.requests.slice(requests).filter((url) => !/^(blob|data):/.test(url)), []);
    assert.equal(await page.run(`document.querySelector('.press')`), null, 'nothing stays behind');
    clean(page);
  });
  test('the picture of all slides has no gaps, keeps the order, and is the same on every screen', async () => {
    // Every pilot and setting has another number of slides.
    for (const hash of ['', '&optional=1&pilot=max', '&pilot=robin', '&names=0&pilot=robin']) {
      const sizes = new Set();
      for (const [width, height] of [[320, 568], [1280, 800]]) {
        const page = await panel('demo', hash, { width, height });
        await page.run(click(ALL));
        await page.until(ready);
        await page.run('document.body.append(pages)');
        const boxes = await page.run(`[...document.querySelectorAll('.poster > *')].map((e) => { const a = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return [a.left - p.left, a.top - p.top, a.width, a.height].map(Math.round); })`);
        const [wide, high] = await page.run(`(() => { const p = document.querySelector('.poster').getBoundingClientRect(); return [p.width, p.height].map(Math.round); })()`);
        // With its share of the gaps, every box belongs to one place. Together they fill everything.
        const filled = boxes.reduce((sum, [, , w, h]) => sum + (w + 24) * (h + 24), 0);
        assert.equal(filled, (wide - 72) * (high - 72), `${hash}: a gap`);
        const last = boxes.at(-1);
        assert.deepEqual([last[0] + last[2], last[1] + last[3], last[2]], [wide - 48, high - 48, 804], 'the summary is at the bottom right');
        assert.deepEqual(boxes[0].slice(0, 2), [48, 48]);
        const order = boxes.slice(1, -1).map(([x, y]) => y * 10000 + x);
        assert.deepEqual(order, [...order].sort((a, b) => a - b));
        assert.ok(boxes.length > 8);
        sizes.add(JSON.stringify([boxes, await page.run(`createImageBitmap(saved[0].blob).then((b) => [b.width, b.height])`)]));
      }
      assert.equal(sizes.size, 1, `${hash}: it depends on the screen`);
    }
  });
  test('without the name, it is in no file, title or file name', async () => {
    const page = await panel('demo', '&pilot=max&optional=1');
    await page.run(`document.querySelector('.panel-check input').click()`);
    const texts = [];
    for (const label of [SUMMARY, ALL]) {
      await page.run(click(label));
      await page.until(ready, 20000);
      texts.push(await page.run('pages.textContent'));
      await page.run(`document.querySelector('.panel-status').textContent = ''`);
    }
    const result = await page.run('({ drawn, title: document.title, names: saved.map((f) => f.name) })');
    assert.ok(result.drawn.length > 1000 && result.names.length === 2, 'nothing was drawn');
    assert.doesNotMatch(JSON.stringify([result, texts]), /Maximiliana|Alexandrina/);
    assert.match(texts[1], /My Debrief.*Your 2026 title is/s);
    assert.doesNotMatch(texts.join(), /\{|undefined| ,|, \./, 'a hole where the name was');
  });
  test('a translation without these versions still never shows the name', async () => {
    const result = await (await panel('long', '&pilot=max')).run(`import('/assets/js/texts.js').then(({ createTexts }) => {
      const { t } = createTexts({ 'a': 'Hallo {first_name}!', 'b': 'Du, {first_name}', 'b.no_name': 'Du' }, 'de', false);
      return [t('a', { first_name: 'Max' }), t('b', { first_name: 'Max' })]; })`);
    assert.deepEqual(result, ['Hallo !', 'Du']);
  });
  test('the pictures look like the slides, with every colour pair, a logo and long names', async (t) => {
    let worst = 0;
    for (const hash of ['&optional=1', '&pilot=max&colours=3&logo=1', '&colours=6&pilot=robin']) {
      const page = await panel('demo', hash, { width: 390, height: 844, scale: 3 });
      // Lay the pages out visibly, one at a time, and compare a screenshot with the drawing.
      await page.run(click(ALL));
      await page.until(ready);
      await page.run(`(async () => { const { drawStage } = await import('/assets/js/draw.js'); window.stages = [...pages.querySelectorAll('.stage')];
        const frame = document.createElement('div'); frame.className = 'press'; frame.style.setProperty('left', '0'); frame.style.setProperty('z-index', '99'); document.body.append(frame);
        window.show = (i) => { frame.replaceChildren(stages[i]); window.canvas = drawStage(stages[i]);
          // Two frames later, the page is certainly on the screen.
          return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))); };
        window.compare = async (shot) => { const image = new Image(); image.src = 'data:image/png;base64,' + shot; await image.decode();
          const read = (source) => { const c = new OffscreenCanvas(390, 844).getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(source, 0, 0, 390, 844); return c.getImageData(0, 0, 390, 844).data; };
          // Browsers move lines of text to whole pixels on screen, so look one pixel around, too.
          const a = read(image), b = read(canvas); let wrong = 0;
          const near = (i, j) => Math.max(Math.abs(a[i] - b[j]), Math.abs(a[i + 1] - b[j + 1]), Math.abs(a[i + 2] - b[j + 2])) <= 90;
          const around = [-1564, -1560, -1556, -4, 4, 1556, 1560, 1564];
          for (let i = 0; i < a.length; i += 4) if (!near(i, i) && !around.some((step) => near(i, i + step) || near(i + step, i))) wrong++;
          return wrong; }; })()`);
      const count = await page.run('stages.length');
      assert.ok(count >= 12);
      // The comparison must notice if only one small line is missing.
      await page.run(`show(0)`);
      const complete = (await page.screenshot()).toString('base64');
      await page.run(`(() => { const note = stages[0].querySelector('.note'); const text = note.textContent; note.textContent = ''; show(0); note.textContent = text; })()`);
      assert.ok(await page.run(`compare('${complete}')`) > 40, 'a missing line was not noticed');
      for (let i = 0; i < count; i++) {
        await page.run(`show(${i})`);
        const wrong = await page.run(`compare('${(await page.screenshot()).toString('base64')}')`);
        worst = Math.max(worst, wrong);
        assert.ok(wrong <= 40, `${hash}, page ${i + 1}: ${wrong} pixels differ`);
      }
    }
    t.diagnostic(`largest difference: ${worst} of 329,160 pixels`);
  });
  test('the picture of all slides looks like its layout, and nothing leaves its place', async (t) => {
    for (const hash of ['&optional=1&pilot=max&colours=3&logo=1', '&pilot=robin']) {
      const page = await panel('demo', hash);
      await page.run(click(ALL));
      await page.until(ready);
      const [width, height] = await page.run(`(() => { document.body.append(pages); pages.style.cssText = 'left: 0; z-index: 99'; const p = document.querySelector('.poster').getBoundingClientRect(); return [p.width, p.height]; })()`);
      await page.resize(width, height);
      await page.run(`new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))`);
      const shot = (await page.screenshot()).toString('base64');
      const [wrong, title] = await page.run(`(async () => { const image = new Image(); image.src = 'data:image/png;base64,${shot}'; await image.decode();
        const [w, h] = [${width} / 2, ${height} / 2];
        const read = (source) => { const c = new OffscreenCanvas(w, h).getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(source, 0, 0, w, h); return c.getImageData(0, 0, w, h).data; };
        const a = read(image), b = read(await createImageBitmap(saved[0].blob)); let wrong = 0;
        const near = (i, j) => Math.max(Math.abs(a[i] - b[j]), Math.abs(a[i + 1] - b[j + 1]), Math.abs(a[i + 2] - b[j + 2])) <= 90;
        const around = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => (y * w + x) * 4));
        for (let i = 0; i < a.length; i += 4) if (!around.some((step) => near(i, i + step) || near(i + step, i))) wrong++;
        // The name must end before the plane and the curve.
        const box = (s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s)); return r.getBoundingClientRect(); };
        return [wrong / (w * h), [box('.poster-title .huge').right < document.querySelector('.poster-title .band-plane').getBoundingClientRect().left, box('.poster-title .number').right < document.querySelector('.poster-title').getBoundingClientRect().right]]; })()`);
      assert.deepEqual(title, [true, true], hash);
      assert.ok(wrong < 0.0005, `${hash}: ${(wrong * 100).toFixed(3)}% of the pixels differ`);
      t.diagnostic(`${hash}: ${(wrong * 100).toFixed(4)}% of the pixels differ`);
    }
  });
  test('browsers without drawing show no button for it', async () => {
    const page = await open('demo', '#screen=story&slide=15&still=1');
    await page.until(`${slideId} === 'summary'`);
    await page.run(`delete CanvasRenderingContext2D.prototype.roundRect; document.querySelector('.summary .button').click()`);
    assert.deepEqual(await page.run(`[...document.querySelectorAll('.panel .button')].map((b) => b.textContent)`), []);
  });
});
