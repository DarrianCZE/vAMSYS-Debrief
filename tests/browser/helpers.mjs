// What the browser tests share: example settings, servers and a browser.
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { launch } from './chrome.mjs';
import { serve } from './server.mjs';

export const SECRET = 'TOPSECRETVALUE';
export const VALID = `<?php return ['va' => ['privacy_url' => 'https://example.com/p'], 'staff' => [987654321],
  'vamsys' => ['pilot_client_id' => 424242, 'redirect_uri' => 'https://debrief.example.com/', 'ops_client_id' => 7, 'ops_client_secret' => '${SECRET}']];`;
export const EVIL = '<img src=x onerror=window.pwned=1>';
export const EVIL_CONFIG = `<?php return ['app' => ['demo' => true], 'thanks' => ['message' => '${EVIL}', 'signed' => '${EVIL}'],
  'activities' => [['id' => 101, 'name' => '${EVIL}']], 'button' => ['label' => '${EVIL}', 'url' => 'https://example.com/"><script>'],
  'texts' => ['welcome.text' => '</script><script>window.pwned=1</script>', 'consent.agree' => '${EVIL}']];`;
export const LONG = `<?php return ['app' => ['demo' => true], 'texts' => [
  'welcome.hello' => 'Herzlich willkommen zurück an Bord,', 'guess.heading' => 'Welches Flugzeugmuster hast du am häufigsten geflogen?',
  'aircraft.heading' => 'Die {aircraft} war dein zweites Wohnzimmer über den Wolken.', 'landing.heading' => 'Deine butterweichste Landung des Jahres',
  'unit.fpm' => 'Fuß pro Minute Sinkgeschwindigkeit', 'title.night' => 'Nachtschichtflugkapitän', 'month.heading' => 'Dein verkehrsreichster Monat',
  'map.look.scroll' => 'Zieh den Globus, um dich umzusehen, und dreh am Mausrad, um näher heranzugehen', 'map.reset' => 'Ansicht zurücksetzen',
  'airports.label' => 'Flughäfen angeflogen und besucht', 'summary.share' => 'Zusammenfassung speichern und teilen', 'queue.heading' => 'Du bist in der Warteschleife.',
  'consent.agree' => 'Einverstanden und weiter zur Anmeldung', 'turn.login' => 'Jetzt bei vAMSYS anmelden', 'loading.heading' => 'Wir bereiten dein Jahr {year} vor.',
]];`;


const DEMO = "<?php return ['app' => ['demo' => true]];";
/** A complete installation with a made-up vAMSYS behind it. */
export const LIVE = (url) => `<?php return ['va' => ['privacy_url' => '${url}privacy'], 'staff' => [1001, 1002], 'vamsys' => ['pilot_client_id' => 42, 'redirect_uri' => '${url}'],
  'activities' => [['id' => 101, 'name' => 'Summer Island Tour'], ['id' => 102, 'name' => 'Northern Lights Challenge'], ['id' => 103, 'name' => 'Bush Trip']],
  'thanks' => ['message' => 'Thanks from the team!', 'signed' => 'Example Virtual'], 'button' => ['label' => 'Our forum', 'url' => 'https://example.com/forum']];`;

const ALL = 'custom/slides/participation';
/** Stands in for the slides "You and the airline", which is only in the demo, and "All activities". Once both are there for everybody, this server needs no files. */
const STAND_IN = {
  [`${ALL}/Slide.php`]: `<?php
use Debrief\\Slides\\{Need, Slide, SlideContext};
use Debrief\\Stats\\YearStats;
defined('DEBRIEF_ROOT') || exit;
return new class implements Slide {
    public function needs(): array { return [Need::Pireps, Need::AircraftNames, Need::Participation]; }
    public function data(YearStats $stats, SlideContext $context): ?array { return $context->participation; }
};`,
  [`${ALL}/slide.js`]: `const say = (d) => JSON.stringify(d); export default { tones: ['white', 'primary', 'secondary'], seconds: 6, render(root, d) { const p = document.createElement('p'); p.className = 'joined'; p.textContent = say(d); root.append(p); }, describe: say };`,
  'custom/slides/airline/Slide.php': `<?php
use Debrief\\Slides\\{Need, Slide, SlideContext};
use Debrief\\Stats\\YearStats;
defined('DEBRIEF_ROOT') || exit;
return new class implements Slide {
    public function needs(): array { return [Need::Pireps, Need::AirlineTotals]; }
    public function data(YearStats $stats, SlideContext $context): ?array { return $stats->comparison($context->airline); }
};`,
  'custom/slides/airline/slide.js': `const say = (d, { t, percent }) => [d.softer && t('airline.landings', { percent: percent(d.softer), va_name: 'us' }), d.one_in && t('airline.share', { count: d.one_in, va_name: 'us' })].filter(Boolean).join(' ');
export default { tones: ['white', 'primary', 'secondary'], seconds: 6, render(root, d, ctx) { const p = document.createElement('p'); p.className = 'compared'; p.textContent = say(d, ctx); root.append(p); }, describe: say };`,
};

const SERVERS = {
  compared: { fake: true, config: LIVE, files: STAND_IN },
  live: { fake: true, config: LIVE },
  live2: { fake: true, config: LIVE },
  update: { fake: true, config: LIVE, release: '0.9.0' },
  broken_update: { fake: true, config: LIVE, release: '0.9.0' },
  release: { config: DEMO, release: '0.9.0', webRoot: '' },
  /** Nothing about activities is in config.php, so staff can choose them. */
  choosing: { fake: true, config: (url) => LIVE(url).replace(/^.*'activities' => .*$/m, '') },
  setup: { fake: true },
  setup2: { fake: true },
  exposed: { webRoot: '..' },
  fresh: {},
  demo: { config: DEMO },
  closed: { config: VALID },
  broken: { config: `<?php return ['va' => ['privacy_url' => '${SECRET}'], 'app' => ['language' => '${SECRET}']];` },
  evil: { config: EVIL_CONFIG },
  long: { config: LONG },
  secret: { config: `<?php return ['app' => ['demo' => true], 'vamsys' => ['ops_client_id' => 7, 'ops_client_secret' => '${SECRET}']];` },
  open: { config: VALID, webRoot: '', files: { 'var/example.php': `<?php exit; ?>${SECRET}` } },
  nested: { config: DEMO, webRoot: '..' },
};

export const servers = {};
let browser;
/** Starts a browser and only the servers a test file needs. */
export function start(...names) {
  before(async () => {
    [browser] = await Promise.all([launch(), ...names.map(async (name) => { servers[name] = await serve(SERVERS[name]); })]);
  });
  after(() => Promise.all([browser?.close(), ...Object.values(servers).map((server) => server.stop())]));
}
/** Reads the answer to the end: an unread one can make Node fail later, in another test. */
export async function get(server, path) {
  const response = await fetch(servers[server].url + path);
  return { status: response.status, headers: response.headers, body: await response.text() };
}
export async function open(server, path, options) {
  const page = await browser.page(options);
  await page.goto(servers[server].url + path);
  return page;
}
export function clean(page) {
  assert.deepEqual(page.problems, []);
  const own = new URL(page.requests.find((url) => url.startsWith('http'))).origin;
  assert.deepEqual(page.requests.filter((url) => !url.startsWith(own) && !/^(about|blob|data):/.test(url)), [], 'requests to other sites');
}
export const text = (selector) => `(document.querySelector(${JSON.stringify(selector)})?.textContent ?? '')`;
/** Tabs until the wanted control has the focus, so everything must be reachable without a mouse. */
export async function tabTo(page, name) {
  for (let i = 0; i < 80; i++) {
    if (await page.run(`(() => { const e = document.activeElement; return [e.labels?.[0]?.textContent, e.getAttribute('aria-label'), e.textContent].some((t) => t?.startsWith(${JSON.stringify(name)})) && e !== document.body && !e.matches('[data-heading]'); })()`)) return;
    await page.key('Tab');
  }
  throw new Error(`"${name}" can't be reached with the Tab key`);
}
/** Everything in #app that leaves the window, is cut off or has no name. */
export const PROBLEMS = `(() => { const wide = document.documentElement.clientWidth; const out = [];
  const roots = '#app, .ui-dialog[open], .c-dialog[open]';
  if (document.documentElement.scrollWidth > wide) out.push('the page scrolls sideways: ' + document.documentElement.scrollWidth);
  for (const e of document.querySelectorAll(\`:is(\${roots}) :is(h1, h2, p, li, label, legend, button, input, select, textarea, dt, dd, strong, span, .ui-box-text, .ui-help)\`)) {
    if (!e.offsetParent || e.closest('.mini, .sr-only, [aria-hidden=true]')) continue;
    const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect();
    if (r.width && (r.left < -0.5 || r.right > wide + 0.5)) out.push(e.className + ': ' + e.textContent.slice(0, 40));
    if (e.matches('button') && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) out.push('cut off: ' + e.textContent);
  }
  for (const e of document.querySelectorAll(\`:is(\${roots}) :is(button, input, select, textarea, a)\`)) if (e.offsetParent && !e.matches('[aria-hidden=true]') && !(e.labels?.length || e.getAttribute('aria-label') || e.hasAttribute('aria-labelledby') || e.textContent.trim())) out.push('no name: ' + e.outerHTML.slice(0, 80));
  return out; })()`;
export const LONGER = `(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const all = []; while (w.nextNode()) if (w.currentNode.parentElement.closest('#app, .ui-dialog[open]')) all.push(w.currentNode);
  for (const t of all) { const words = t.data.trim().split(/\\s+/).filter((x) => /^[A-Za-z’]+[.,?]?$/.test(x)); if (words.length && !t.parentElement.closest('.mini, option')) t.data += ' ' + words.slice(0, Math.max(1, Math.ceil(words.length * 0.3))).join(' '); } })()`;
/** Opens every prepared state of a demo page in several sizes, also with texts that are 30% longer. */
export async function checkEveryState(path, atLeast, [width, height]) {
  const page = await open('demo', path, { width, height });
  await page.until(`document.querySelector('.demo-field') !== null`);
  const states = await page.run(`[...document.querySelector('.demo-field').querySelectorAll('option')].map((o) => o.value)`);
  assert.ok(states.length > atLeast);
  for (const state of states) {
    await page.run(`document.querySelectorAll('dialog[open]').forEach((d) => d.close()); location.hash = 'state=${state}'; new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))`);
    assert.deepEqual(await page.run(PROBLEMS), [], state);
    await page.run(LONGER);
    assert.deepEqual(await page.run(PROBLEMS), [], `${state}, longer texts`);
  }
  clean(page);
}
export const SIZES = [[320, 568], [390, 844], [1000, 700], [1280, 900]];
export const slideId = '(document.querySelector(".stage")?.dataset.slide ?? "")';
