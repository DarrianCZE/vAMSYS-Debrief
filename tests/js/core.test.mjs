import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { contrast, palette, parseColour } from '../../public/assets/js/palette.js';
import { createTexts } from '../../public/assets/js/texts.js';
import { chooseTones } from '../../public/assets/js/story.js';
import { activityDates, readActivities } from '../../public/assets/js/activities.js';
import { exampleTitle, titleText } from '../../public/assets/js/titles.js';
import { posterPlan } from '../../public/assets/js/save.js';
import { readNotes } from '../../public/assets/js/version.js';

// Always the same "random" colours, so a failure can be repeated.
let seed = 42;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const colour = () => '#' + Math.floor(random() * 0x1000000).toString(16).padStart(6, '0');
const check = (a, b) => {
  const c = palette(a, b);
  const pairs = [['ink', '#ffffff'], ['soft', '#ffffff'], ['on-primary', c.primary], ['on-secondary', c.secondary], ['on-button', c.button], ['on-primary', c['map-land']], ['on-accent-primary', c['accent-primary']], ['on-accent-secondary', c['accent-secondary']], ['on-bars-white', c['bars-white']]];
  for (const [name, area] of pairs) assert.ok(contrast(c[name], area) >= 4.5, `${name} with ${a} and ${b}: ${contrast(c[name], area)}`);
  assert.ok(contrast(c.ink, '#ffffff') >= 9);
  assert.ok(contrast(c['bars-white'], '#ffffff') >= 1.3, 'bars on white must be visible');
  for (const [tone, area] of [['white', '#ffffff'], ['primary', c.primary], ['secondary', c.secondary]]) {
    for (const bar of ['months', 'best']) assert.ok(contrast(c[`${bar}-${tone}`], area) >= 1.2, `${bar} on ${tone} with ${a} and ${b}`);
    assert.notEqual(c[`months-${tone}`], c[`best-${tone}`], `the busiest month on ${tone} with ${a} and ${b}`);
  }
  assert.ok(contrast(c['accent-primary'], c.primary) >= 1.3 && contrast(c['accent-secondary'], c.secondary) >= 1.3, 'the second colour must be visible');
};

test('text is readable with thousands of random colour pairs', () => { for (let i = 0; i < 20000; i++) check(colour(), colour()); });
test('a wrong answer is red only where it can\'t be taken for a colour of the airline', () => {
  for (const other of ['#00594f', '#ffc72c', '#1b2a41', '#a8dcf0', '#5b1a6e', '#ffffff', '#000000']) assert.equal(palette('#00594f', other).wrong, '#c62828', other);
  for (const similar of ['#c62828', '#e30613', '#ff0000', '#8b0000', '#e2602c', '#c2185b', '#7a4a2b']) for (const pair of [[similar, '#ffffff'], ['#1b2a41', similar]]) assert.equal(palette(...pair).wrong, null, pair.join());
  assert.ok(contrast('#ffffff', '#c62828') >= 4.5);
});
test('text is readable with difficult colour pairs', () => {
  for (const pair of [['#1f2a5c', '#4a1d3f'], ['#ffe9a8', '#cdeccf'], ['#e2602c', '#e2602c'], ['#000000', '#ffffff'], ['#ffffff', '#000000'], ['#ffffff', '#ffffff'], ['#000000', '#000000'], ['#a8dcf2', '#1b2940'], ['#777777', '#767676']]) check(...pair);
});
test('bars have the colours of the airline, not a mix', () => {
  const bars = (a, b) => { const c = palette(a, b); return [c['bars-white'], c['on-bars-white']]; };
  assert.deepEqual(bars('#00594f', '#ffc72c'), ['#ffc72c', palette('#00594f', '#ffc72c').ink]);
  assert.equal(bars('#5b1a6e', '#7fe0b0')[0], '#7fe0b0');
  assert.equal(bars('#a8d8f0', '#1b2a41')[0], '#a8d8f0', 'the large shape is navy, so the bars are light blue');
  assert.equal(bars('#00594f', '#ffffff')[0], '#00594f', 'white on white can\'t be seen');
  assert.equal(bars('#f3ead2', '#f1e6cc')[0], palette('#f3ead2', '#f1e6cc').button, 'two pale colours');
  const months = (a, b) => { const c = palette(a, b); return ['primary', 'secondary', 'white'].map((tone) => [c[`months-${tone}`], c[`best-${tone}`]]); };
  assert.deepEqual(months('#00594f', '#ffc72c'), [['#ffc72c', '#ffffff'], ['#00594f', '#ffffff'], ['#ffc72c', '#00594f']]);
  // White beside light grey, or on a very light area, wouldn't stand out. There, the other months step back instead.
  const red = palette('#b8172f', '#c9d5de');
  assert.deepEqual([red['months-primary'], red['best-primary']], [red['track-primary'], '#c9d5de']);
});
test('the calculation matches the approved design', () => {
  const source = readFileSync(new URL('../../docs/design/source/palette.js', import.meta.url), 'utf8');
  const approved = new Function(`${source}; return palette;`)();
  for (let i = 0; i < 500; i++) {
    const [a, b] = [colour(), colour()];
    const now = palette(a, b);
    for (const [name, value] of Object.entries(approved(a, b))) assert.equal(now[name], value, `${name} with ${a} and ${b}`);
  }
});
test('every form of a colour gives the same colour', () => {
  for (const text of ['#00594F', '00594f', ' #00594f ', '0, 89, 79', '0 89 79', '0,89,79', 'rgb(0, 89, 79)', 'RGB( 0 89  79 )']) assert.equal(parseColour(text), '#00594f', text);
  assert.equal(parseColour('#05F'), '#0055ff');
  assert.equal(parseColour('255, 255, 255'), '#ffffff');
});
test('anything else is refused', () => {
  for (const text of ['', '256, 0, 0', '-1, 0, 0', '1.5, 0, 0', '1, 2', '1, 2, 3, 4', 'red', '#00594f80', '#0059', 'rgba(0, 89, 79, 1)', 'rgb(0, 89, 79', '#gggggg', '1,,2,3', 'url(x)', null]) assert.equal(parseColour(text), null, String(text));
});

test('texts: values, plurals and numbers', () => {
  const { t, number, duration, date } = createTexts({ a: 'Hi {name}, {unknown}', b: { one: '{count} pilot', other: '{count} pilots' } }, 'en');
  assert.equal(t('a', { name: '{unknown}$&' }), 'Hi {unknown}$&, {unknown}');
  assert.deepEqual([0, 1, 2, 100].map((count) => t('b', { count })), ['0 pilots', '1 pilot', '2 pilots', '100 pilots']);
  assert.equal(number(-1234), '−1,234');
  assert.equal(date('2026-04-26'), '26 April');
  assert.equal(duration(59), 'time.short');
});

test('the text of a title has its percentage, number or month, written like everywhere else', () => {
  const ctx = createTexts({ 'title.night.text': '{percent} at night', 'title.frequent.text': { one: '{count} flight', other: '{count} flights' }, 'title.one_month.text': '{month} was yours', 'title.every_month.text': 'All of them' }, 'en');
  const say = (rule, values) => titleText({ rule, percent: null, count: null, month: null, ...values }, ctx);
  assert.equal(say('night', { percent: 41 }), '41% at night');
  assert.deepEqual([1, 2, 1234].map((count) => say('frequent', { count })), ['1 flight', '2 flights', '1,234 flights']);
  assert.equal(say('one_month', { month: 10, percent: 50 }), 'October was yours');
  assert.equal(say('every_month', {}), 'All of them');
});
test('the preview shows numbers that fit the limits, also while something else is typed', () => {
  assert.equal(exampleTitle({ rule: 'streak', days: 10 }, 11).count, 12);
  assert.equal(exampleTitle({ rule: 'streak', days: 30 }, 11).count, 30);
  assert.equal(exampleTitle({ rule: 'streak', days: 'x' }, 11).count, 12);
  assert.deepEqual([40, 90, 120, 'x', 1].map((percent) => exampleTitle({ rule: 'weekday', percent }, 11).percent), [40, 90, 100, 34, 34]);
  assert.equal(exampleTitle({ rule: 'one_month', percent: 40 }, 11).month, 11);
  assert.equal(exampleTitle({ rule: 'all_rounder' }, 11).percent, null);
});
test('the dates of an activity, in the time zone of the airline', () => {
  const day = (text, time = '00:00:00') => `2026-${text}T${time}+00:00`;
  const end = (text) => day(text, '23:59:59');
  assert.equal(activityDates(day('09-12'), end('09-12'), 'UTC'), '12 September 2026');
  assert.equal(activityDates(day('03-02'), end('03-08'), 'UTC'), '2 to 8 March 2026');
  assert.equal(activityDates(day('06-01'), end('08-31'), 'UTC'), '1 June to 31 August 2026');
  assert.equal(activityDates('2025-12-15T00:00:00+00:00', end('01-31'), 'UTC'), '15 December 2025 to 31 January 2026');
  assert.equal(activityDates('2025-03-02T00:00:00+00:00', end('03-08'), 'UTC'), '2 March 2025 to 8 March 2026');
  assert.equal(activityDates(day('12-01'), null, 'UTC'), 'from 1 December 2026');
  assert.equal(activityDates(null, end('01-31'), 'UTC'), 'until 31 January 2026');
  assert.equal(activityDates(null, null, 'UTC'), '');
  // One that ends at midnight UTC ends on that day, which is still the day before in New York.
  assert.equal(activityDates(day('03-02', '12:00:00'), day('03-09'), 'UTC'), '2 to 9 March 2026');
  assert.equal(activityDates(day('03-02', '12:00:00'), day('03-09'), 'America/New_York'), '2 to 8 March 2026');
  assert.equal(activityDates(day('03-02'), day('03-02', '01:00:00'), 'America/New_York'), '1 March 2026');
  assert.equal(activityDates(day('03-02'), end('03-08'), 'Moon/Base'), '2 to 8 March 2026', 'a browser that doesn’t know the zone');
});
test('the list of activities: latest first, and the ID where two would look the same', () => {
  const one = (id, start, end, more = {}) => ({ id, kind: 'event', name: 'Night Mail Week', start, end, ...more });
  const list = readActivities([
    one(5, null, null), one(1, '2026-03-02T00:00:00Z', '2026-03-08T00:00:00Z'), one(2, '2026-03-02T09:00:00Z', '2026-03-08T00:00:00Z'), one(3, '2026-05-04T00:00:00Z', '2026-05-10T00:00:00Z'),
    one(4, '2026-12-01T00:00:00Z', null), one(6, '2026-03-02T00:00:00Z', '2026-03-08T00:00:00Z', { kind: 'tour' }), one(7, null, '2026-01-31T00:00:00Z', { kind: 'something_new' }),
  ], 'UTC');
  assert.deepEqual(list.map(({ id, text }) => [id, text]), [
    [4, 'Event, from 1 December 2026'], [3, 'Event, 4 to 10 May 2026'], [2, 'Event, 2 to 8 March 2026, ID\u00a02'], [1, 'Event, 2 to 8 March 2026, ID\u00a01'], [6, 'Tour, 2 to 8 March 2026'], [7, 'Activity, until 31 January 2026'], [5, 'Event'],
  ]);
  assert.equal(readActivities(null, 'UTC'), null, 'no airline data');
  assert.deepEqual(readActivities([], 'UTC'), []);
});
test('the aircraft of "You and the airline" can be seen with any two colours', () => {
  for (let i = 0; i < 3000; i++) {
    const c = palette(colour(), colour());
    for (const [tone, area] of [['white', 'button'], ['primary', 'accent-primary'], ['secondary', 'accent-secondary']]) {
      assert.ok(contrast(c[`own-${tone}`], c[area]) >= 3, `own on ${tone}: ${JSON.stringify(c)}`);
      assert.ok(contrast(c[`field-${tone}`], c[area]) > 1.3, `the others on ${tone}: ${JSON.stringify(c)}`);
    }
  }
});

test('every text with a number has a singular and a plural', () => {
  const lines = readFileSync(new URL('../../lang/en.php', import.meta.url), 'utf8').split('\n').filter((line) => line.includes('{count}') && line.includes('=>'));
  assert.equal(lines.length, 10);
  for (const line of lines) assert.match(line, /'one' => (['"]).+\1, 'other' => (['"]).+\2/);
});

test('every text with the name has a version without it', () => {
  const lines = readFileSync(new URL('../../lang/en.php', import.meta.url), 'utf8').split('\n');
  const keys = lines.filter((line) => line.includes('{first_name}')).map((line) => line.match(/'([\w.]+)' =>/)[1]).filter((key) => !key.startsWith('message.'));
  assert.ok(keys.length >= 4);
  for (const key of keys) assert.ok(lines.some((line) => line.includes(`'${key}.no_name' =>`) && !line.includes('{first_name}')), key);
});

const slideFolder = new URL('../../public/assets/slides/', import.meta.url);
const tones = Object.fromEntries(readdirSync(slideFolder).map((file) => [file.slice(0, -3), { tones: readFileSync(new URL(file, slideFolder), 'utf8').match(/tones: \[(.*?)\]/)[1].split(', ').map((tone) => tone.slice(1, -1)) }]));
test('two neighbouring slides never have the same background, whichever are skipped', () => {
  const order = ['welcome', 'flights', 'distance', 'passengers', 'cargo', 'airports', 'map', 'guess', 'aircraft', 'activities', 'participation', 'month', 'records', 'longest', 'landing', 'airline', 'title', 'networks', 'badges', 'thanks', 'summary'];
  assert.equal(order.length, Object.keys(tones).length);
  for (let mask = 1; mask < 2 ** order.length; mask += 7) {
    const ids = order.filter((_, i) => mask & (1 << i));
    const chosen = chooseTones(ids.map((id) => tones[id]));
    chosen.forEach((tone, i) => {
      // Both are drawn with the primary colour on top. See docs/DESIGN.md, section 9.
      if (ids[i] === 'flights' && ids[i + 1] === 'map') return;
      assert.notEqual(tone, chosen[i + 1], `mask ${mask}`);
    });
  }
});

test('no script or style loads anything from another site', () => {
  for (const folder of ['js', 'css', 'slides']) {
    const url = new URL(`../../public/assets/${folder}/`, import.meta.url);
    for (const file of readdirSync(url)) {
      let source = readFileSync(new URL(file, url), 'utf8');
      if (file === 'debug.js') {
        // A link that staff may open themselves. Nothing is loaded from there.
        assert.deepEqual(source.match(/.{6}ISSUES\b/g), ['const ISSUES', 'href: ISSUES']);
        source = source.replace("const ISSUES = 'https://github.com/DarrianCZE/vAMSYS-Debrief/issues/new';", '');
      }
      const text = source.replaceAll('http://www.w3.org/2000/svg', '').replace('https://www.naturalearthdata.com/', '').replace(/https:\/\/(debrief\.)?example\.com\b/g, '');
      assert.ok(!/https?:\/\/(?!\.)[a-z]/.test(text.replace(/placeholder: '[^']*'/g, '')), file);
      if (folder === 'css') assert.ok(!/#a11212|\bred\b/i.test(text), `${file}: errors have a symbol, not a red text`);
      assert.ok(!/innerHTML|insertAdjacentHTML|document\.write|\beval\(|localStorage|indexedDB|document\.cookie/.test(text), file);
    }
  }
});

test('release notes: only headings and lists are recognised', () => {
  assert.deepEqual(readNotes('## New ##\r\n\r\n- One\n  goes on\n* Two\n\nA text\nin two lines\n\n- Three'), [
    { type: 'heading', text: 'New' }, { type: 'list', items: ['One goes on', 'Two'] }, { type: 'text', text: 'A text in two lines' }, { type: 'list', items: ['Three'] },
  ]);
  assert.deepEqual(readNotes('#hash\n\n-5 degrees\n\n**bold** <b>x</b>').map(({ type, text }) => [type, text]), [['text', '#hash'], ['text', '-5 degrees'], ['text', '**bold** <b>x</b>']]);
  for (const empty of ['', '\n \n', null, undefined]) assert.deepEqual(readNotes(empty), []);
});
test('the picture of all slides is always full, whatever the number of slides', () => {
  for (let slides = 3; slides <= 40; slides++) {
    const { columns, title } = posterPlan(slides);
    assert.equal(title + (slides - 1) + 4, 3 * columns, `${slides} slides`);
    assert.ok(title >= 2 && title <= Math.min(columns, 4), `${slides} slides`);
  }
});
