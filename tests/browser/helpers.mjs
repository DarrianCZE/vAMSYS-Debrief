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
  'airports.label' => 'Flughäfen angeflogen und besucht', 'summary.share' => 'Zusammenfassung speichern und teilen', 'queue.heading' => 'Du bist in der Warteschleife.',
  'consent.agree' => 'Einverstanden und weiter zur Anmeldung', 'turn.login' => 'Jetzt bei vAMSYS anmelden', 'loading.heading' => 'Wir bereiten dein Jahr {year} vor.',
]];`;


const DEMO = "<?php return ['app' => ['demo' => true]];";
const SERVERS = {
  fresh: {},
  demo: { config: DEMO },
  closed: { config: VALID },
  broken: { config: `<?php return ['va' => ['website' => '${SECRET}'], 'app' => ['language' => '${SECRET}']];` },
  evil: { config: EVIL_CONFIG },
  long: { config: LONG },
  locked: { config: "<?php return ['app' => ['demo' => true, 'settings_page' => false]];" },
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
export const slideId = '(document.querySelector(".stage")?.dataset.slide ?? "")';
