// The slide with all activities: every state of the approved design, measured.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { KEEP_PAGES, clean, open, pictureOfAll, slideId, start } from './helpers.mjs';

start('demo');

const kinds = (...list) => list.map(([kind, count, more = false]) => ({ kind, count, more }));
const FIVE = kinds(['event', 12], ['tour', 5], ['focus_airport', 3], ['roster', 2], ['community_goal', 1]);
const NINE = kinds(['event', 96], ['focus_airport', 31], ['tour', 18], ['roster', 12, true], ['personal_roster', 11], ['community_challenge', 8], ['curated_roster', 6], ['slotted_event', 4], ['community_goal', 1]);
const LONG = 'Around the Northern Lights and the Midnight Sun Challenge';
const GERMAN = { 'participation.heading': { one: 'Aktivität, und du warst dabei', other: 'Aktivitäten, und du warst dabei' }, 'participation.top': 'Dein Höhepunkt', 'participation.event': { other: 'Veranstal\u00adtungen' }, 'participation.focus_airport': { other: 'Schwerpunkt\u00adflughäfen' },
  'participation.community_challenge': { other: 'Gemein\u00adschafts\u00adheraus\u00adforde\u00adrungen' }, 'participation.slotted_event': { other: 'Veranstal\u00adtungen mit Slots' }, 'participation.personal_roster': { other: 'Persönliche Umlaufpläne' } };
const year = (more = {}, top = {}) => ({ count: 23, more: false, kinds: FIVE, top: { name: 'Summer Island Tour', completed: true, picture: 1.5, ...top }, ...more });
const nine = (top = {}) => year({ count: 187, more: true, kinds: NINE }, top);

/** Draws the slide with a picture of this shape, in the story or as a saved picture, and measures it in design pixels. */
const look = (data, { texts = {}, tone = 0 } = {}) => `(async () => {
  const at = (file) => import(new URL('assets/' + file + '.js', location.href));
  const [{ createContext }, { createStory }, { pageData }, { default: module }] = await Promise.all(['js/context', 'js/story', 'js/dom', 'slides/participation'].map(at));
  const page = pageData(), data = ${JSON.stringify(data)};
  if (data.top?.picture) { const c = Object.assign(document.createElement('canvas'), { width: 600, height: Math.round(600 / data.top.picture) }); c.getContext('2d').fillRect(0, 0, 600, 600); data.top.picture = { src: c.toDataURL(), width: c.width, height: c.height }; }
  const ctx = { ...createContext({ ...page, texts: { ...page.texts, ...${JSON.stringify(texts)} } }), firstName: 'Alex' };
  await document.fonts.ready;
  const story = createStory([{ id: 'participation', data, module: { ...module, tones: [module.tones[${tone}]] } }], ctx, { autoplay: false });
  document.getElementById('app').replaceChildren(story.element); story.start(0);
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const stage = document.querySelector('.stage'), box = stage.getBoundingClientRect(), body = stage.querySelector('.body');
  const ticket = stage.querySelector('.ticket'), picture = stage.querySelector('.ticket-picture'), p = picture?.getBoundingClientRect(), t = ticket?.getBoundingClientRect();
  const words = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  const all = [...stage.querySelectorAll('.ticket-words p, .joined-kinds li > *, .joined > h1, .joined > .number')];
  return {
    scrolls: body.scrollHeight - body.clientHeight, beside: ticket?.classList.contains('is-beside') ?? null,
    seen: p ? (p.width / p.height) / (picture.naturalWidth / picture.naturalHeight) : null,
    right: t ? Math.round(t.right - box.right) : null,
    outside: all.filter((e) => words(e).right > box.right - 4 || e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
    hidden: ticket ? Math.round(Math.max(0, stage.querySelector('.ticket-text').getBoundingClientRect().bottom - t.bottom)) : 0,
    texts: all.map((e) => e.textContent), stripe: stage.querySelector('.backdrop') !== null, spoken: module.describe(data, ctx),
  }; })()`;

describe('all activities', () => {
  const STATES = {
    year: [year(), false], 'taken part': [year({}, { completed: false }), false], 'no picture': [year({}, { picture: null }), false], nine: [nine(), false], 'nine, long name': [nine({ name: LONG, completed: false }), false], 'nine, long name, no picture': [nine({ name: LONG, picture: null }), false],
    'long translation': [nine(), true, GERMAN], 'very wide': [year({}, { picture: 4 }), false], '3 to 1': [year({}, { picture: 3 }), false], '16 to 9': [year({}, { picture: 16 / 9 }), false], square: [year({}, { picture: 1 }), true], tall: [year({}, { picture: 0.6 }), true],
  };
  test('every state of the design fits at 390 x 844, and most of a banner is always seen', async () => {
    const page = await open('demo', '#screen=consent', { width: 390, height: 844 });
    await page.until(`document.querySelector('[data-screen=consent]') !== null`);
    for (const [name, [data, beside, texts]] of Object.entries(STATES)) {
      for (const tone of [0, 1, 2]) {
        const r = await page.run(look(data, { texts, tone }));
        assert.deepEqual([r.scrolls, r.outside, r.hidden, r.right], [0, [], 0, 0], `${name}: ${JSON.stringify(r)}`);
        if (data.top.picture) {
          assert.equal(r.beside, beside, name);
          assert.ok(r.seen >= 0.99 && r.seen <= (beside ? 1.01 : 1 / 0.849), `${name}: ${r.seen}`);
        }
      }
    }
    clean(page);
  });
  test('on other screens, nothing is cut off, and a banner without room stands beside the name', async () => {
    for (const [width, height, beside] of [[320, 568, true], [393, 660, true], [844, 390, true], [1280, 800, false]]) {
      const page = await open('demo', '#screen=consent', { width, height });
      await page.until(`document.querySelector('[data-screen=consent]') !== null`);
      for (const [name, data] of Object.entries({ year: year(), nine: nine(), 'nine, long name': nine({ name: LONG }) })) {
        const r = await page.run(look(data));
        assert.deepEqual([r.outside, r.hidden, r.right], [[], 0, 0], `${width} x ${height}, ${name}: ${JSON.stringify(r)}`);
        if (name === 'year') assert.equal(r.beside, beside, `${width} x ${height}`);
        if (height > 540) assert.equal(r.scrolls, 0, `${width} x ${height}, ${name}`);
        assert.ok(r.seen >= 0.99 && r.seen <= 1 / 0.849, `${width} x ${height}, ${name}: ${r.seen}`);
      }
      // It changes again when the phone is turned back.
      await page.run(look(year()));
      await page.resize(390, 844);
      await page.until(`document.querySelector('.ticket').classList.contains('is-beside') === false`);
    }
  });
  test('the texts: one kind only, more than could be counted, and what screen readers hear', async () => {
    const page = await open('demo', '#screen=consent');
    await page.until(`document.querySelector('[data-screen=consent]') !== null`);
    const one = await page.run(look({ count: 4, more: false, kinds: kinds(['personal_roster', 4]), top: null }));
    assert.deepEqual([one.texts, one.stripe, one.spoken], [['4', 'Personal rosters'], true, '4 Personal rosters.']);
    const single = await page.run(look({ count: 1, more: false, kinds: kinds(['tour', 1]), top: { name: 'Bush Trip', completed: true, picture: null } }));
    assert.deepEqual([single.texts, single.spoken], [['1', 'Tour', 'Your highlight', 'Bush Trip'], '1 Tour. Your highlight: Bush Trip.']);
    const many = await page.run(look(nine({ completed: false })));
    assert.deepEqual([many.texts.slice(0, 4), many.texts.includes('12+')], [['187+', 'activities joined', 'Your highlight, taken part', 'Summer Island Tour'], true]);
    assert.match(many.spoken, /^187\+ activities joined\. Your highlight, taken part: Summer Island Tour\. 96 Events, .*12\+ Rosters, .*1 Community goal\.$/);
    const evil = await page.run(look(year({}, { name: '<img src=x onerror=window.pwned=1>' })));
    assert.ok(evil.texts.includes('<img src=x onerror=window.pwned=1>'));
    assert.equal(await page.run('window.pwned'), undefined);
    clean(page);
  });
  test('it is off by default, and the demo shows it with the optional slides, also in the picture of all slides', async () => {
    const page = await open('demo', '#screen=panel&optional=1');
    await page.until(`document.querySelector('.panel') !== null`);
    await page.run(KEEP_PAGES);
    await pictureOfAll(page);
    assert.deepEqual(await page.run(`[pages.querySelectorAll('.ticket').length, pages.querySelectorAll('.stage').length]`), [1, 21]);
    const usual = await open('demo', '#screen=panel');
    await usual.until(`${slideId} === 'summary'`);
    await usual.run(KEEP_PAGES);
    await pictureOfAll(usual);
    assert.equal(await usual.run(`pages.querySelectorAll('.ticket').length`), 0);
    for (const one of [page, usual]) clean(one);
  });
});
