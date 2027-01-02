// The slides with a drawing that stands on the bottom edge: the runway, the parked aircraft and the rosette.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, start } from './helpers.mjs';

start('demo');

const TYPES = [{ name: 'A20N', count: 71 }, { name: 'B738', count: 44 }, { name: 'BCS3', count: 19 }];
const TAILS = [{ registration: 'EX-NTA', code: 'A20N', count: 23 }, { registration: 'EX-RVB', code: 'B738', count: 18 }, { registration: 'EX-PDO', code: null, count: 1 }];
const LONG_TYPES = [{ name: 'De Havilland Canada Dash 8-400', count: 12345 }, { name: 'Example Regional Jet 900', count: 1234 }, TYPES[2]];
const LONG_TAILS = [{ registration: 'EX-N1234AB', code: null, count: 1234 }, { registration: 'EX-WWWWWW', code: 'WWWW', count: 123 }, { registration: 'EX-M', code: 'A20N', count: 12 }];
const LONG_TEXT = { 'title.night.text': 'Most of your flights took between three and six hours, and you made every single one of them look easy.', 'aircraft.tails': 'The aircraft that you liked most this year' };
const CASES = {
  welcome: ['welcome', { name: 'Alex' }],
  'welcome, long name': ['welcome', { name: 'Maximiliane Theodora Alexandrina' }],
  title: ['title', { rule: 'night', name: null, percent: 62 }],
  'title, long': ['title', { rule: 'night', name: 'Queen of the Northern Long-Haul Night', percent: 62 }, LONG_TEXT],
  aircraft: ['aircraft', { types: TYPES, tails: TAILS }],
  'aircraft, one': ['aircraft', { types: TYPES.slice(0, 1), tails: TAILS.slice(0, 1) }],
  'aircraft, no codes': ['aircraft', { types: TYPES, tails: TAILS.map((a) => ({ ...a, code: null })) }],
  'aircraft, no registrations': ['aircraft', { types: TYPES, tails: [] }],
  'aircraft, long': ['aircraft', { types: LONG_TYPES, tails: LONG_TAILS }, LONG_TEXT],
};

/** Draws one slide, in the story or as the page for pictures and the PDF, and measures it. */
const look = (id, data, texts = {}, saved = false) => `(async () => {
  const at = (file) => import(new URL('assets/' + file + '.js', location.href));
  const [{ createContext }, { createStory }, { stillPage }, { pageData }, { default: module }] = await Promise.all(['js/context', 'js/story', 'js/save', 'js/dom', 'slides/${id}'].map(at));
  const page = pageData();
  const ctx = { ...createContext({ ...page, texts: { ...page.texts, ...${JSON.stringify(texts)} } }), firstName: 'Alex' };
  const slide = { id: '${id}', data: ${JSON.stringify(data)}, module };
  await document.fonts.ready;
  document.querySelector('.press')?.remove();
  const press = document.createElement('div'); press.className = 'press'; document.body.append(press);
  let stage;
  if (${saved}) { stage = stillPage(slide, module.tones[0], ctx); press.append(stage); }
  else { const story = createStory([slide], ctx, { autoplay: false }); document.getElementById('app').replaceChildren(story.element); story.start(0); stage = story.element.matches('.stage') ? story.element : story.element.querySelector('.stage'); }
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const box = stage.getBoundingClientRect(), body = stage.querySelector('.body');
  const words = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  const drawing = stage.querySelector('.scene, .apron').getBoundingClientRect();
  const stands = [...stage.querySelectorAll('.stands li')];
  return {
    scrolls: body.scrollHeight - body.clientHeight,
    covered: Math.max(...[...stage.querySelectorAll('.scene-text :is(h1, p, .pill)')].map((e) => words(e).bottom)) - drawing.top,
    edges: [drawing.left - box.left, drawing.right - box.right, drawing.bottom - box.bottom + Math.min(0, body.clientHeight - body.scrollHeight)].map(Math.round),
    height: drawing.height,
    parked: [...stage.querySelectorAll('.parked')].map((e) => Math.round(e.getBoundingClientRect().bottom)),
    plane: Math.min(...[...stage.querySelectorAll('.parked')].map((e) => e.getBoundingClientRect().height)),
    lines: stands.map((e) => [...e.children].slice(1).map((line) => line.textContent)),
    outside: stands.flatMap((e, i) => [...e.children].slice(1).filter((line) => words(line).left < (i ? words(stands[i - 1].children[1]).right : box.left) || words(line).right > box.right).map((line) => line.textContent)),
    headings: [...stage.querySelectorAll('h2')].map((e) => e.textContent),
    hidden: [...stage.querySelectorAll('.scene svg, .apron svg')].every((e) => e.closest('[aria-hidden="true"]')),
    spoken: module.describe(slide.data, ctx),
  }; })()`;

describe('drawings at the bottom edge', () => {
  for (const [width, height] of [[320, 568], [390, 844], [393, 660], [844, 390], [1280, 800]]) {
    test(`${width} x ${height}`, async () => {
      const page = await open('demo', '#screen=consent', { width, height });
      await page.until(`document.querySelector('[data-screen=consent]') !== null`);
      for (const [name, [id, data, texts]] of Object.entries(CASES)) {
        for (const saved of [false, true]) {
          const where = name + (saved ? ', saved' : '');
          const seen = await page.run(look(id, data, texts, saved));
          assert.ok(seen.covered <= 1, `${where}: the drawing covers ${seen.covered} pixels of text`);
          assert.deepEqual(seen.edges, [0, 0, 0], `${where}: the drawing fills the slide down to its edges`);
          assert.ok(seen.hidden, `${where}: a screen reader would stop at a drawing`);
          assert.deepEqual(seen.outside, [], where);
          assert.equal(new Set(seen.parked).size, id === 'aircraft' ? 1 : 0, `${where}: the aircraft stand level`);
          if (id === 'aircraft') assert.ok(seen.plane >= 30, `${where}: an aircraft is only ${seen.plane} pixels high`);
          // A picture or a page can't scroll, and neither does a phone held upright.
          if (saved || (width < height && !name.includes('long'))) assert.ok(seen.scrolls <= 1, `${where}: ${seen.scrolls} pixels are cut off`);
        }
      }
      clean(page);
    });
  }
  test('each registration has its type code, and aircraft without one stay level', async () => {
    const page = await open('demo', '#screen=consent', { width: 390, height: 844 });
    await page.until(`document.querySelector('[data-screen=consent]') !== null`);
    const some = await page.run(look(...CASES.aircraft));
    assert.deepEqual(some.lines, [['EX-NTA', 'A20N', '23 flights'], ['EX-RVB', 'B738', '18 flights'], ['EX-PDO', '1 flight', '\u00a0']]);
    assert.deepEqual(some.headings, ['Your favourite aircraft']);
    assert.match(some.spoken, /Your favourite aircraft: EX-NTA, A20N, 23 flights; EX-RVB, B738, 18 flights; EX-PDO, 1 flight$/);
    const none = await page.run(look(...CASES['aircraft, no codes']));
    assert.deepEqual(none.lines, [['EX-NTA', '23 flights'], ['EX-RVB', '18 flights'], ['EX-PDO', '1 flight']], 'no empty line that nobody needs');
    const empty = await page.run(look(...CASES['aircraft, no registrations']));
    assert.deepEqual([empty.parked.length, empty.lines, empty.headings], [1, [], []], 'one aircraft, and no heading without a list');
    assert.doesNotMatch(empty.spoken, /favourite/);
  });
});
