// "You and the airline", and the line with a comparison on five other slides. Both are only in the demo for now.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, slideId, start } from './helpers.mjs';

start('demo');

const NAME = 'Example Virtual International Airways and Friends';
const LONGER = {
  'airline.heading': 'You and everyone else at the airline', 'airline.landings': 'On average, all of your landings in this year were {percent} softer and gentler than the average of all landings at {va_name}.',
  'airline.share': 'Of all the flights at {va_name} in this year, 1 in every {count} was flown by you.', 'flights.compare': 'On average, every one of your flights in this year was {percent} longer than the average flight at {va_name}.',
  'distance.compare': 'Of all the {unit} flown at {va_name} in this whole year, 1 in every {count} was yours.', 'passengers.compare': 'On each of your flights, you carried {percent} more passengers than the average at {va_name}.',
  'cargo.compare': 'On each of your flights, you carried {percent} more cargo than the average at {va_name}.', 'longest.compare': 'That one flight took {count} times as long as the average flight of everybody at {va_name}.',
};
const AIRPORTS = { from: { code: 'QEX', name: 'Example Central International' }, to: { code: 'QFP', name: 'Farewell Point' } };
/** Slide => [the finished sentence, its data, which value is the comparison] */
const LINES = {
  flights: ['Your flights were 20% longer than the average at Example Virtual.', { name: 'Alex', flights: 148, minutes: 18720, longer: 20 }, 'longer'],
  distance: ['1 in every 70 nautical miles flown at Example Virtual was yours.', { distance: 124302, laps: 5.7, one_in: 70 }, 'one_in'],
  passengers: ['You carried 12% more passengers per flight than the average at Example Virtual.', { passengers: 18420, more: 12 }, 'more'],
  cargo: ['You carried 12% more cargo per flight than the average at Example Virtual.', { cargo: 412300, more: 12 }, 'more'],
  longest: ['That is 3 times as long as the average flight at Example Virtual.', { minutes: 317, distance: 2076, ...AIRPORTS, times: 3 }, 'times'],
};

/** Draws slides one after the other and measures each. @param cases list of [slide, data, { tone, texts, name, saved }] */
const look = (cases) => `(async () => {
  const at = (file) => import(new URL('assets/' + file + '.js', location.href));
  const [{ createContext }, { createStory }, { stillPage }, { pageData }] = await Promise.all(['js/context', 'js/story', 'js/save', 'js/dom'].map(at));
  const page = pageData(); const out = [];
  await document.fonts.ready;
  for (const [id, data, { tone, texts = {}, name = 'Example Virtual', saved = false } = {}] of ${JSON.stringify(cases)}) {
    const { default: real } = await at('slides/' + id);
    const module = tone ? { ...real, tones: [tone] } : real;
    const ctx = { ...createContext({ ...page, texts: { ...page.texts, ...texts }, va: { ...page.va, name, logos: null } }), firstName: 'Alex' };
    document.querySelector('.press')?.remove();
    const press = document.createElement('div'); press.className = 'press'; document.body.append(press);
    let stage;
    if (saved) { stage = stillPage({ id, data, module }, module.tones[0], ctx); press.append(stage); stage.querySelector('.slide').layOut?.(); }
    else { const story = createStory([{ id, data, module }], ctx, { autoplay: false }); document.getElementById('app').replaceChildren(story.element); story.start(0); stage = story.element.querySelector('.stage'); }
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const all = (selector) => [...stage.querySelectorAll(selector)];
    const letters = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
    const box = stage.getBoundingClientRect(), body = stage.querySelector('.body');
    const texts2 = all('.body :is(h1, p, strong, .route-name)').filter((e) => e.textContent.trim());
    const line = stage.querySelector('.comparison'), drawing = stage.querySelector('.windows, .boxes');
    const field = stage.querySelector('.airline-field'), top = stage.querySelector('.airline-top'), share = stage.querySelector('.airline-share');
    out.push({
      scrolls: body.scrollHeight - body.clientHeight,
      cut: texts2.filter((e) => { const t = letters(e); return t.left < box.left - 1 || t.right > box.right + 1 || (t.bottom > box.bottom + 1 && body.scrollHeight <= body.clientHeight); }).map((e) => e.textContent),
      line: line?.textContent ?? null,
      edge: line && Math.round(line.getBoundingClientRect().right - box.right),
      covered: line && drawing && line.getBoundingClientRect().bottom - drawing.getBoundingClientRect().top,
      overlap: line && all('.body p, .body h1, .body .number').filter((e) => e !== line && e.getBoundingClientRect().bottom > line.getBoundingClientRect().top + 1 && e.getBoundingClientRect().top < line.getBoundingClientRect().bottom - 1).map((e) => e.textContent),
      planes: field && field.querySelectorAll('.fill-field, .fill-own').length,
      // The words above stand on the background, and no aircraft is under the sentence below.
      mixed: field && [...field.querySelectorAll('.fill-field, .fill-own')].filter((e) => { const p = e.getBoundingClientRect(); return p.top < letters(top.lastElementChild).bottom && p.left < letters(top.lastElementChild).right || (share && p.bottom > share.getBoundingClientRect().top + 2) || p.right > box.right + 1 || p.left < box.left - 1; }).length,
      words: all('.airline-page > :is(h1, p)').map((e) => e.textContent.replace(/\\s+/g, ' ')),
      html: body.parentElement.innerHTML,
      windows: all('.windows rect').map((e) => getComputedStyle(e).fill).filter((v, i, list) => list.indexOf(v) === i).sort(),
      back: getComputedStyle(stage.querySelector('.slide')).backgroundColor,
      plane: [...all('.route-arc path')].at(-1) ? getComputedStyle(all('.route-arc path').at(-1)).fill : null,
      fg: getComputedStyle(stage.querySelector('.slide')).color,
      moving: stage.getAnimations({ subtree: true }).length,
      spoken: real.describe(data, ctx),
    });
  }
  return out; })()`;
const consent = async (options) => {
  const page = await open('demo', '#screen=consent', options);
  await page.until(`document.querySelector('[data-screen=consent]') !== null`);
  return page;
};

describe('the pilot and the airline', () => {
  for (const [width, height] of [[320, 568], [390, 844], [393, 660], [844, 390], [1280, 800]]) {
    test(`everything fits ${width} x ${height}, also with a very long name and longer texts`, async () => {
      const page = await consent({ width, height });
      const facts = [[18, 84], [5, 5], [41, 200], [99, 2], [7, 8], [18, null], [null, 84], [null, 200], [null, 5]];
      const cases = [];
      for (const more of [{}, { name: NAME }, { name: NAME, texts: LONGER }, { saved: true }, { saved: true, name: NAME, texts: LONGER }]) {
        for (const [softer, one_in] of facts) cases.push(['airline', { softer, one_in }, more]);
        for (const [id, [, data]] of Object.entries(LINES)) cases.push([id, data, more]);
      }
      const seen = await page.run(look(cases));
      seen.forEach((slide, i) => {
        const [id, data, more] = cases[i];
        const where = JSON.stringify([id, data.softer, data.one_in, more.name, more.saved]);
        assert.deepEqual(slide.cut, [], where);
        // A picture can't scroll. On phones held upright, the slides don't either, except for texts that are long in every way.
        if (more.saved || (height >= 600 && !more.texts)) assert.ok(slide.scrolls <= 1, `${where} scrolls by ${slide.scrolls}`);
        if (id === 'airline') {
          assert.equal(slide.planes, data.one_in ?? 1, where);
          assert.equal(slide.mixed, 0, `${where}: aircraft and text overlap`);
        } else {
          assert.equal(slide.edge, 0, `${where}: the line runs off the right edge`);
          assert.deepEqual(slide.overlap, [], where);
          if (slide.covered !== null) assert.ok(slide.covered < 0, `${where}: the drawing covers the line`);
        }
      });
      clean(page);
    });
  }
  test('the sentences, on the slide and for screen readers, in the order of the slide', async () => {
    const page = await consent({ width: 390, height: 844 });
    const [both, landings, share, ...lines] = await page.run(look([['airline', { softer: 18, one_in: 84 }], ['airline', { softer: 18, one_in: null }], ['airline', { softer: null, one_in: 84 }], ...Object.entries(LINES).map(([id, [, data]]) => [id, data])]));
    const [soft, one] = ['Your landings were 18% softer than the average at Example Virtual.', '1 in every 84 flights at Example Virtual was yours.'];
    assert.deepEqual(both.words, ['You and the airline', soft, one]);
    assert.deepEqual([both.spoken, landings.spoken, share.spoken], [`You and the airline. ${soft} ${one}`, `You and the airline. ${soft}`, `You and the airline. ${one}`]);
    assert.deepEqual([landings.words, share.words], [['You and the airline', soft], ['You and the airline', one]]);
    Object.values(LINES).forEach(([sentence], i) => { assert.equal(lines[i].line, sentence); assert.ok(lines[i].spoken.includes(sentence), lines[i].spoken); });
    assert.equal(lines[0].spoken, `148 flights, Alex. 312 hours in the air. ${LINES.flights[0]} That is 13 days without touching the ground.`);
  });
  test('without a comparison, nothing of it is there', async () => {
    const page = await consent({ width: 390, height: 844 });
    const without = Object.entries(LINES).flatMap(([id, [, data, key]]) => { const { [key]: gone, ...old } = data; return [[id, { ...old, [key]: null }], [id, old]]; });
    const seen = await page.run(look(without));
    for (let i = 0; i < seen.length; i += 2) {
      assert.equal(seen[i].line, null);
      assert.equal(seen[i].html, seen[i + 1].html);
      assert.doesNotMatch(seen[i].html, /--down|ruler|comparison/, 'the slide is as it was before the line');
      assert.doesNotMatch(seen[i].spoken, /Example Virtual|null|undefined|false/);
    }
  });
  test('windows can be seen on white, and the aircraft on a dark primary', async () => {
    const page = await consent({ width: 390, height: 844 });
    const [white, coloured, dark] = await page.run(look([['passengers', { passengers: 10 }, { tone: 'white' }], ['passengers', { passengers: 10 }, { tone: 'secondary' }], ['longest', { minutes: 317, distance: 2076, ...AIRPORTS }, { tone: 'primary' }]]));
    assert.ok(!white.windows.includes(white.back) && white.windows.length === 2, String(white.windows));
    assert.ok(coloured.windows.includes('rgb(255, 255, 255)'));
    assert.equal(dark.plane, dark.fg);
  });
  test('the digits flip, then the aircraft appear; not with reduced motion and never in a saved picture', async () => {
    for (const calm of [false, true]) {
      const page = await consent({ width: 390, height: 844 });
      await page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }] });
      const [live] = await page.run(look([['airline', { softer: 18, one_in: 84 }]]));
      assert.ok(calm ? live.moving === 0 : live.moving > 84, `${live.moving} movements`);
      const [saved] = await page.run(look([['airline', { softer: 18, one_in: 84 }, { saved: true }]]));
      assert.equal(saved.moving - (calm ? 0 : live.moving) <= 0, true);
      assert.doesNotMatch(saved.html, /opacity/);
    }
  });
  test('in the demo: the slide is among those that are off, and the lines come and go with it', async () => {
    for (const [hash, expected] of [['&optional=1', ['flights', 'distance', 'passengers', 'cargo', 'longest', 'airline']], ['', []]]) {
      const page = await open('demo', `#screen=story${hash}&still=1`, { width: 390, height: 844 });
      await page.until(`${slideId} === 'welcome'`);
      const seen = [];
      for (let i = 0; i < 20; i++) {
        const id = await page.run(slideId);
        if (await page.run(`document.querySelector('.slide :is(.comparison, .airline-page)') !== null`)) seen.push(id);
        await page.key('ArrowRight');
      }
      assert.deepEqual(seen, expected, hash);
      clean(page);
    }
    const page = await consent({ width: 390, height: 844 });
    assert.doesNotMatch(await page.run(`document.querySelector('main, #app').textContent`), /compares/, 'the standard slides compare nothing');
  });
  test('the live preview of the console shows the lines only while the slide is on', async () => {
    const page = await open('demo', '', { width: 1280, height: 800 });
    const seen = await page.run(`(async () => {
      const at = (file) => import(new URL('assets/js/' + file + '.js', location.href));
      const [{ createPreview }, { loadModules }, { pageData }] = await Promise.all(['preview', 'slides', 'dom'].map(at));
      const story = await (await fetch('api/demo.php?demo&pilot=alex&all')).json();
      story.slides = await loadModules(story.slides);
      const page = pageData(), all = story.slides.map(({ id }) => id), out = [];
      let slides = all;
      const preview = createPreview({ story, texts: page.texts, look: () => page.va, start: 'flights', settings: () => ({ slides, slide_order: all, titles: [], thanks: {}, button: {}, activities: [], texts: {}, app: { language: 'en', distance: 'nm', weight: 'kg' } }) });
      document.getElementById('app').replaceChildren(preview.element);
      for (slides of [all, all.filter((id) => id !== 'airline'), all]) {
        out.push(['flights', 'distance', 'passengers', 'cargo', 'longest'].filter((id) => { preview.show(id); return preview.element.querySelector('.comparison') !== null; }).length);
      }
      return out; })()`);
    assert.deepEqual(seen, [5, 0, 5]);
    clean(page);
  });
});
