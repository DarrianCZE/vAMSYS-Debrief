// The setup page with a made-up server. Nothing is sent or saved.
import { demoPanel } from './demo-panel.js';
import { pageData } from './dom.js';
import { createSetup } from './setup-page.js';

const data = pageData();
const wait = (ms = 700) => new Promise((resolve) => setTimeout(resolve, ms));
const CODE = 'T4HN8WQE6MKAR2ZC7PDX9GVL3SUB5FYJ';
const TYPED = 'T4HN-8WQE-6MKA-R2ZC-7PDX-9GVL-3SUB-5FYJ';
const CHECKS = ['PHP version', 'PHP extensions', 'Secure address (HTTPS)', 'Saving files', 'Private files', 'Logos', 'Updates'];
const FINE = ['PHP 8.4', 'All there', 'Works', 'Works', 'Can’t be opened from the web', 'Ready', 'Ready'];
const rows = (changes = {}) => CHECKS.map((name, i) => ({ name, kind: changes[i]?.[0] ?? 'fine', text: changes[i]?.[1] ?? FINE[i] }));
const OLD_PHP = ['problem', 'PHP 8.1 is too old. Choose 8.3 or newer in your host’s settings.'];
const NO_GD = ['warning', 'PHP’s gd extension is missing. You can continue, but not upload logos.'];

const server = {
  opened: 'https://debrief.example.com/',
  console: '../staff/?demo',
  checks: CHECKS,
  async checkCode(code) { await wait(); return code === CODE ? {} : { error: 'wrong' }; },
  async checkBlocked() { await wait(); return null; },
  async checkServer() { await wait(); return rows(); },
  async login() { await wait(900); return { id: 1001 }; },
  async testSecret() { await wait(); return 'fine'; },
  async saveSecret() { return data.today; },
  async removeSecret() {},
  async securityCheck() { await wait(1200); return 'fine'; },
  async save() {},
  async finish() {},
};

const IDS = [1001, 1008, 1015, 1022];
const MANY = Array.from({ length: 25 }, (_, i) => 1001 + i * 7);
const FILLED = { privacy: 'https://example.com/privacy', client: '42', staff: [...IDS], me: 1001, opsClient: '57', secretSaved: data.today, looked: true };

/** Every prepared state: a label and how to get there. */
const STATES = {
  start: ['Setup code', (p) => p.showCode()],
  'code-filled': ['Setup code: filled', (p) => p.showCode({ entered: TYPED })],
  'code-checking': ['Setup code: checking', (p) => p.showCode({ entered: TYPED, error: 'checking' })],
  'code-wrong': ['Setup code: wrong', (p) => p.showCode({ entered: TYPED, error: 'wrong' })],
  'code-expired': ['Setup code: expired', (p) => p.showCode({ entered: TYPED, error: 'expired' })],
  'code-many': ['Setup code: too many wrong codes', (p) => p.showCode({ entered: TYPED, error: 'many' })],
  'code-away': ['Setup code: coming back', (p) => p.showCode({ reason: 'away' })],
  'code-elsewhere': ['Setup code: continued somewhere else', (p) => p.showCode({ reason: 'elsewhere' })],
  'blocked-https': ['Blocked: no HTTPS', (p) => p.showBlocked('https')],
  'blocked-private': ['Blocked: private files are open', (p) => p.showBlocked('private')],
  'blocked-write': ['Blocked: can’t save files', (p) => p.showBlocked('write')],
  'server-checking': ['Step 1: checking', (p) => p.showStep(1, { state: { rows: CHECKS.map((name) => ({ name, kind: 'waiting', text: 'Checking ...' })) } })],
  server: ['Step 1: all fine', (p) => p.showStep(1, { state: { rows: rows() } })],
  'server-problem': ['Step 1: a warning and a problem', (p) => p.showStep(1, { state: { rows: rows({ 0: OLD_PHP, 5: NO_GD }) } })],
  'server-others': ['Step 1: other results', (p) => p.showStep(1, { state: { rows: rows({ 1: ['problem', 'Missing: curl. Ask your host to switch it on.'], 6: ['warning', 'PHP’s sodium extension is missing. You can continue, but not update in the console.'] }) } })],
  connect: ['Step 2: filled', (p) => p.showStep(2)],
  'connect-copied': ['Step 2: address copied', (p) => p.showStep(2, { state: { copied: true } })],
  'connect-warning': ['Step 2: another address', (p) => { p.values.redirect = 'https://example.com/debrief/'; p.showStep(2); }],
  'connect-error': ['Step 2: errors', (p) => { Object.assign(p.values, { redirect: 'debrief.example.com', privacy: 'example.com/privacy' }); p.showStep(2, { state: { check: true } }); }],
  client: ['Step 3: filled', (p) => p.showStep(3)],
  'client-missing': ['Step 3: missing', (p) => { p.values.client = ''; p.showStep(3, { state: { check: true } }); }],
  'client-number': ['Step 3: not a number', (p) => { p.values.client = 'forty-two'; p.showStep(3, { state: { check: true } }); }],
  'staff-empty': ['Step 4: nobody yet', (p) => { Object.assign(p.values, { staff: [], me: null }); p.showStep(4); }],
  'staff-waiting': ['Step 4: waiting for the login', (p) => { Object.assign(p.values, { staff: [], me: null }); p.showStep(4, { state: { login: 'waiting' } }); }],
  'staff-one': ['Step 4: one person', (p) => { p.values.staff = [1001]; p.showStep(4); }],
  staff: ['Step 4: four people', (p) => p.showStep(4)],
  'staff-many': ['Step 4: 25 people', (p) => { Object.assign(p.values, { staff: [...MANY], me: null }); p.showStep(4); }],
  'staff-client': ['Step 4: client unknown', (p) => p.showStep(4, { state: { login: 'client' } })],
  'staff-no-pilot': ['Step 4: no pilot at this VA', (p) => p.showStep(4, { state: { login: 'no_pilot' } })],
  'staff-refused': ['Step 4: no access given', (p) => p.showStep(4, { state: { login: 'refused' } })],
  'staff-number': ['Step 4: not a number', (p) => p.showStep(4, { state: { wrong: 'ten' } })],
  names: ['Step 5: empty', (p) => { Object.assign(p.values, { opsClient: '', secretSaved: null }); p.showStep(5); }],
  'names-testing': ['Step 5: testing', (p) => { p.values.secretSaved = null; p.showStep(5, { state: { test: 'testing', secret: 'not-a-real-secret-value' } }); }],
  'names-fine': ['Step 5: it works', (p) => { p.values.secretSaved = null; p.showStep(5, { state: { test: 'fine', secret: 'not-a-real-secret-value' } }); }],
  'names-wrong': ['Step 5: refused', (p) => { p.values.secretSaved = null; p.showStep(5, { state: { test: 'refused', secret: 'not-a-real-secret-value' } }); }],
  'names-silent': ['Step 5: no answer', (p) => { p.values.secretSaved = null; p.showStep(5, { state: { test: 'silent', secret: 'not-a-real-secret-value' } }); }],
  'names-rights': ['Step 5: too many rights', (p) => { p.values.secretSaved = null; p.showStep(5, { state: { test: 'rights', secret: 'not-a-real-secret-value' } }); }],
  'names-saved': ['Step 5: saved earlier', (p) => p.showStep(5)],
  look: ['Step 6: filled', (p) => p.showStep(6)],
  'look-missing': ['Step 6: name missing', (p) => { p.values.look.name = ''; p.showStep(6, { state: { check: true } }); }],
  'look-long': ['Step 6: very long name', (p) => { p.values.look.name = 'Example Virtual International Airlines Group'; p.showStep(6); }],
  'summary-running': ['Step 7: check running', (p) => p.showStep(7, { state: { check: 'running' } })],
  summary: ['Step 7: all checks passed', (p) => p.showStep(7, { state: { check: 'fine' } })],
  'summary-failed': ['Step 7: check failed, steps skipped', (p) => { Object.assign(p.values, { opsClient: '', secretSaved: null }); p.values.look.logos = {}; p.showStep(7, { state: { check: 'failed' } }); }],
  done: ['Done', (p) => p.showDone()],
  finished: ['Setup address opened later', (p) => p.showClosed('finished')],
  damaged: ['Damaged settings', (p) => p.showClosed('damaged')],
};

demoPanel(Object.fromEntries(Object.entries(STATES).map(([id, [label]]) => [id, label])),
  'Everything is made up. Nothing is saved, so please don’t enter a real secret. The code T4HN-8WQE-6MKA-R2ZC-7PDX-9GVL-3SUB-5FYJ works.',
  (id, [primary, secondary]) => {
    const page = createSetup(document.getElementById('app'), { server, preview: { texts: data.texts, year: data.year }, colours: data.neutral });
    // The first state starts empty, so the whole setup can be tried. The others are filled in.
    if (id !== 'start') Object.assign(page.values, structuredClone(FILLED), { look: { name: 'Example Virtual', primary, secondary, logos: { light: new URL('../demo/logo-light.svg', import.meta.url).href, dark: new URL('../demo/logo-dark.svg', import.meta.url).href } } });
    if (/^look/.test(id)) page.values.look.logos = {};
    STATES[id][1](page);
  },
  [['Slides and screens', '../?demo'], ['Staff console', '../staff/?demo']]);
