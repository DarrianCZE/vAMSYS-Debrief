import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, servers, slideId, start, text } from './helpers.mjs';

start('demo', 'long');

const click = (label) => `[...document.querySelectorAll('.panel button')].find((b) => b.textContent === ${JSON.stringify(label)}).click()`;
const status = text('.panel-status');
// Catches files instead of saving them, and every letter that is drawn on a canvas.
const CATCH = `window.saved = []; window.drawn = '';
  URL.createObjectURL = (blob) => { window.saved.push({ blob }); return 'blob:none'; };
  HTMLAnchorElement.prototype.click = function () { window.saved.at(-1).name = this.download; };
  const fill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (...a) { window.drawn += a[0]; return fill.apply(this, a); };
  window.print = () => { window.printed = { title: document.title, text: document.querySelector('.print-pages').textContent }; };`;
const panel = async (server = 'demo', hash = '', options) => {
  const page = await open(server, `#screen=panel${hash}`, options);
  await page.until(`document.querySelector('.panel') !== null`);
  await page.run(CATCH);
  return page;
};
const bytes = (i) => `saved[${i}].blob.arrayBuffer().then((b) => btoa([...new Uint8Array(b)].map((x) => String.fromCharCode(x)).join('')))`;

/** Reads a ZIP the way other programs do: from the list at its end. */
function unzip(zip) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const files = [];
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const nameLength = zip.readUInt16LE(at + 28);
    const start = zip.readUInt32LE(at + 42);
    const data = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
    files.push({ name: zip.toString('utf8', at + 46, at + 46 + nameLength), data: zip.subarray(data, data + zip.readUInt32LE(at + 20)) });
    at += 46 + nameLength;
  }
  return files;
}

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
    assert.deepEqual([...seen].sort(), ['Close', 'Save all as PDF', 'Save all as images', 'Share as image', 'checkbox']);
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
  test('one picture, all pictures and the PDF, without any request', async () => {
    const page = await panel();
    const requests = page.requests.length;
    await page.run(click('Share as image'));
    await page.until(`${status}.includes('Saved')`);
    await page.run(click('Save all as images'));
    await page.until('saved.length === 2 && saved[1].name');
    await page.run(click('Save all as PDF'));
    await page.until('window.printed');
    assert.deepEqual(await page.run('saved.map((f) => [f.name, f.blob.type])'), [['Example Virtual Debrief 2026.png', 'image/png'], ['Example Virtual Debrief 2026.zip', 'application/zip']]);
    const png = Buffer.from(await page.run(bytes(0)), 'base64');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 2337]);
    const files = unzip(Buffer.from(await page.run(bytes(1)), 'base64'));
    assert.equal(files.length, 15);
    assert.deepEqual([files[0].name, files[4].name, files[14].name], ['01 Welcome', '05 Map of the year', '15 Summary'].map((name) => `Example Virtual Debrief 2026 - ${name}.png`));
    for (const { name, data } of files) assert.equal(data.toString('latin1', 1, 4) + data.readUInt32BE(16), 'PNG1080', name);
    assert.equal(await page.run('printed.title'), 'Example Virtual Debrief 2026');
    // A missing part must be left out, not written as a word.
    assert.deepEqual(await page.run(`(() => { const walk = document.createTreeWalker(document.querySelector('.print-pages'), NodeFilter.SHOW_TEXT); const all = []; while (walk.nextNode()) all.push(walk.currentNode.data.trim()); return [all.length > 50, all.filter((text) => /^(false|null|undefined|NaN)$/.test(text))]; })()`), [true, []]);
    assert.match(await page.run('printed.text'), /It was the A20N\./, 'the guess shows its answer');
    assert.doesNotMatch(await page.run('printed.text'), /Save and share|Join our Discord|Take a guess/);
    assert.deepEqual(page.requests.slice(requests).filter((url) => !/^(blob|data):/.test(url)), []);
    clean(page);
  });
  test('without the name, it is in no file, title or file name', async () => {
    const page = await panel('demo', '&pilot=max&optional=1');
    await page.run(`document.querySelector('.panel-check input').click()`);
    for (const label of ['Share as image', 'Save all as images', 'Save all as PDF']) {
      await page.run(click(label));
      await page.until(`!document.querySelector('.panel .button[aria-disabled]')`, 20000);
    }
    const result = await page.run('({ drawn, printed, names: saved.map((f) => f.name) })');
    assert.ok(result.drawn.length > 1000, 'nothing was drawn');
    assert.doesNotMatch(JSON.stringify(result), /Maximiliana|Alexandrina/);
    assert.match(result.printed.text, /Your 2026 title is/);
    assert.doesNotMatch(result.printed.text, /\{|undefined| ,|, \./, 'a hole where the name was');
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
      await page.run(`print = () => {}; ${click('Save all as PDF')}`);
      await page.until(`!document.querySelector('.panel .button[aria-disabled]')`);
      await page.run(`(async () => { const { drawStage } = await import('/assets/js/draw.js'); window.stages = [...document.querySelectorAll('.print-pages .stage')];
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
  test('the PDF has one page per slide, filled to the edge, and nothing is cut off on A4', async () => {
    const page = await panel('demo', '&optional=1');
    await page.run(click('Save all as PDF'));
    await page.until('window.printed');
    const pdf = async (options) => Buffer.from((await page.cdp('Page.printToPDF', { printBackground: true, ...options })).data, 'base64').toString('latin1');
    const own = await pdf({ preferCSSPageSize: true });
    assert.equal(own.match(/\/Type\s*\/Page\b/g).length, 20);
    const [, width, height] = own.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/).map(Number);
    // The slide is 292.5 x 633 points. A larger page would leave a white line.
    assert.ok(Math.abs(width - 291) < 0.5 && Math.abs(height - 630) < 0.5, `${width} x ${height}`);
    assert.equal((await pdf({ paperWidth: 8.27, paperHeight: 11.69 })).match(/\/Type\s*\/Page\b/g).length, 20);
    await page.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    await page.resize(794, 1123);
    assert.deepEqual(await page.run(`[...document.querySelectorAll('.print-page')].map((p) => { const a = p.getBoundingClientRect(), b = p.firstChild.getBoundingClientRect(); return [b.width, b.height, Math.round(b.left - a.left), b.top >= a.top, b.bottom <= a.bottom].join(); }).filter((v, i, all) => all.indexOf(v) === i)`), ['390,844,202,true,true']);
  });
  test('browsers without printing or drawing show no button for it', async () => {
    const page = await open('demo', '#screen=story&slide=15&still=1');
    await page.until(`${slideId} === 'summary'`);
    await page.run(`window.print = undefined; delete CanvasRenderingContext2D.prototype.roundRect; document.querySelector('.summary .button').click()`);
    assert.deepEqual(await page.run(`[...document.querySelectorAll('.panel .button')].map((b) => b.textContent)`), []);
  });
});
