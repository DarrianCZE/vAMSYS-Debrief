import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, start } from './helpers.mjs';

start('demo');

/** Draws the title slide and the summary of each demo pilot with a title, and finds broken words and text that leaves its place. */
const LOOK = `(async () => {
  const [{ createContext }, { loadModules }, { createStory }, { stillPage }, { pageData }, { applyPalette }] = await Promise.all(['context', 'slides', 'story', 'save', 'dom', 'palette'].map((file) => import('/assets/js/' + file + '.js')));
  const data = pageData();
  const ctx = createContext({ ...data, va: { ...data.va, logos: null } });
  applyPalette(document.documentElement, ctx.colours);
  await document.fonts.ready;
  const lines = (node, from, to) => { const r = document.createRange(); r.setStart(node, from); r.setEnd(node, to); return new Set([...r.getClientRects()].filter((b) => b.width > 0.5).map((b) => Math.round(b.top))).size; };
  const check = (stage, where, out) => {
    const box = stage.getBoundingClientRect();
    const h1 = stage.querySelector('.slide h1');
    const node = h1.firstChild;
    // On the title slide, a new line after a hyphen is fine. The summary has a hyphen that never breaks.
    for (const word of node.data.matchAll(/[^\\s-]+-?/g)) if (lines(node, word.index, word.index + word[0].length) > 1) out.push(where + ': broken word in ' + node.data);
    // On a low screen, a slide can scroll. A picture or a page can't.
    for (const e of stage.querySelectorAll('.slide :is(h1, p, dt, dd)')) {
      const r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect();
      if (t.width && (t.left < box.left - 1 || t.right > box.right + 1 || (t.bottom > box.bottom + 1 && where.includes('saved')))) out.push(where + ': leaves the slide: ' + e.textContent);
    }
    const facts = stage.querySelector('.facts')?.getBoundingClientRect();
    const all = h1.getBoundingClientRect();
    if (facts && all.bottom > facts.top) out.push(where + ': covers the numbers: ' + node.data);
    const count = lines(node, 0, node.data.length);
    if (count > (facts ? 2 : 3)) out.push(where + ': ' + count + ' lines: ' + node.data);
    if (/[{}]|undefined|null|NaN/.test(stage.textContent)) out.push(where + ': ' + stage.textContent);
  };
  const out = [], seen = {};
  const host = document.createElement('div'); host.className = 'press'; document.body.append(host);
  for (const id of Object.keys(data.pilots).filter((id) => id.startsWith('title-'))) {
    const story = await (await fetch('api/demo.php?demo&pilot=' + id)).json();
    const slides = await loadModules(story.slides.filter((slide) => ['title', 'summary'].includes(slide.id)));
    const own = { ...ctx, firstName: story.first_name };
    const player = createStory(slides, own, { autoplay: false });
    document.getElementById('app').replaceChildren(player.element);
    for (const i of [0, 1]) {
      player.start(i);
      check(player.element.matches('.stage') ? player.element : player.element.querySelector('.stage'), id + ' ' + slides[i].id, out);
      for (const withName of [own, { ...own.withoutName(), firstName: '' }]) {
        const page = stillPage(slides[i], slides[i].module.tones[0], withName);
        host.replaceChildren(page);
        page.querySelector('.slide').layOut?.();
        check(page, id + ' saved ' + slides[i].id, out);
      }
      if (i === 0) seen[id.slice(6)] = player.element.querySelector('.note').textContent;
    }
    player.destroy?.();
  }
  return { out, seen }; })()`;

describe('titles', () => {
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1280, 800]]) {
    test(`all 20 names and texts fit ${width} x ${height}, also in the summary and in saved files`, async () => {
      const page = await open('demo', '#screen=consent', { width, height });
      await page.until(`document.querySelector('[data-screen=consent]') !== null`);
      const { out, seen } = await page.run(LOOK);
      assert.deepEqual(out, []);
      assert.equal(Object.keys(seen).length, 20);
      assert.match(seen.frequent, /^\d+ flights\. The crew room knows your name\.$/);
      assert.equal(seen.one_month, 'October was all yours.');
      assert.match(seen.globetrotter, /^\d times around the Earth\.$/);
      assert.match(seen.soft_landing, /^100% of your landings/);
      clean(page);
    });
  }
  test('the demo can show every title', async () => {
    const page = await open('demo', '#screen=story&pilot=title-medium_haul&still=1&slide=1');
    await page.until(`(document.querySelector('.stage')?.dataset.slide ?? '') === 'welcome'`);
    assert.equal(await page.run(`[...document.querySelectorAll('.demo-field option')].filter((o) => o.textContent.startsWith('Title: ')).length`), 20);
    for (let i = 0; i < 20 && await page.run(`document.querySelector('.stage').dataset.slide`) !== 'title'; i++) await page.key('ArrowRight');
    assert.match(await page.run(`document.querySelector('.slide h1').textContent`), /Medium-Haul Maestro/);
    clean(page);
  });
});
