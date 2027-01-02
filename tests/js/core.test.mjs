import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { contrast, palette, parseColour } from '../../public/assets/js/palette.js';
import { createTexts } from '../../public/assets/js/texts.js';
import { chooseTones } from '../../public/assets/js/story.js';
import { readNotes } from '../../public/assets/js/version.js';

// Always the same "random" colours, so a failure can be repeated.
let seed = 42;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const colour = () => '#' + Math.floor(random() * 0x1000000).toString(16).padStart(6, '0');
const check = (a, b) => {
  const c = palette(a, b);
  const pairs = [['ink', '#ffffff'], ['soft', '#ffffff'], ['on-primary', c.primary], ['on-secondary', c.secondary], ['on-button', c.button], ['on-primary', c['map-land']], ['on-accent-primary', c['accent-primary']], ['on-accent-secondary', c['accent-secondary']]];
  for (const [name, area] of pairs) assert.ok(contrast(c[name], area) >= 4.5, `${name} with ${a} and ${b}: ${contrast(c[name], area)}`);
  assert.ok(contrast(c.ink, '#ffffff') >= 9);
  assert.ok(contrast('#000000', c['track-white']) >= 4.5, 'text on grey bars');
  assert.ok(contrast(c['accent-primary'], c.primary) >= 1.3 && contrast(c['accent-secondary'], c.secondary) >= 1.3, 'the second colour must be visible');
};

test('text is readable with thousands of random colour pairs', () => { for (let i = 0; i < 20000; i++) check(colour(), colour()); });
test('text is readable with difficult colour pairs', () => {
  for (const pair of [['#1f2a5c', '#4a1d3f'], ['#ffe9a8', '#cdeccf'], ['#e2602c', '#e2602c'], ['#000000', '#ffffff'], ['#ffffff', '#000000'], ['#ffffff', '#ffffff'], ['#000000', '#000000'], ['#a8dcf2', '#1b2940'], ['#777777', '#767676']]) check(...pair);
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

test('every text with the name has a version without it', () => {
  const lines = readFileSync(new URL('../../lang/en.php', import.meta.url), 'utf8').split('\n');
  const keys = lines.filter((line) => line.includes('{first_name}')).map((line) => line.match(/'([\w.]+)' =>/)[1]).filter((key) => !key.startsWith('message.'));
  assert.ok(keys.length >= 4);
  for (const key of keys) assert.ok(lines.some((line) => line.includes(`'${key}.no_name' =>`) && !line.includes('{first_name}')), key);
});

const slideFolder = new URL('../../public/assets/slides/', import.meta.url);
const tones = Object.fromEntries(readdirSync(slideFolder).map((file) => [file.slice(0, -3), { tones: readFileSync(new URL(file, slideFolder), 'utf8').match(/tones: \[(.*?)\]/)[1].split(', ').map((tone) => tone.slice(1, -1)) }]));
test('two neighbouring slides never have the same background, whichever are skipped', () => {
  const order = ['welcome', 'flights', 'distance', 'passengers', 'cargo', 'airports', 'map', 'guess', 'aircraft', 'activities', 'month', 'records', 'longest', 'landing', 'title', 'networks', 'badges', 'thanks', 'summary'];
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
      const text = readFileSync(new URL(file, url), 'utf8').replaceAll('http://www.w3.org/2000/svg', '').replace('https://www.naturalearthdata.com/', '').replace(/https:\/\/(debrief\.)?example\.com\b/g, '');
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
