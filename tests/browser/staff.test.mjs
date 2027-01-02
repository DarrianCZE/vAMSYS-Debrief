// The real staff console, with a made-up vAMSYS behind the server.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, test } from 'node:test';
import { open, servers, slideId, start, text } from './helpers.mjs';
import { GD } from './server.mjs';

start('live', 'live2', 'compared', 'choosing');

const YEAR = new Date().getFullYear();
const LOOK = { name: 'Example Virtual', primary: '#00594f', secondary: '#ffc72c', logos: {} };
const OPS = 'OPS-SECRET-VALUE';
const heading = `([...document.querySelectorAll('[data-heading]')].find((e) => e.offsetParent)?.textContent ?? '')`;
const press = (label, inside = 'body') => `[...document.querySelectorAll(${JSON.stringify(`${inside} button, ${inside} a`)})].find((b) => b.offsetParent && (b.getAttribute('aria-label') ?? b.textContent) === ${JSON.stringify(label)}).click()`;
const fill = (label, value) => `(() => { const e = [...document.querySelectorAll('input, textarea, select')].find((i) => i.offsetParent && (i.labels?.[0]?.textContent.startsWith(${JSON.stringify(label)}) || i.getAttribute('aria-label') === ${JSON.stringify(label)})); e.focus(); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })()`;
const message = `[...document.querySelectorAll('.message-line')].filter((e) => e.offsetParent).map((e) => e.textContent).join('|')`;
const bar = `(document.querySelector('.save-bar:not([hidden])')?.dataset.state ?? null)`;
const token = `JSON.parse(document.getElementById('data').textContent).token`;
/** Sends an action from inside the page, with its cookie. */
const act = (body) => `fetch('../api/staff.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}) }).then(async (r) => [r.status, await r.json()])`;
const own = (page) => { page.problems.splice(0, page.problems.length, ...page.problems.filter((line) => !/favicon|status of 40[134]/.test(line))); assert.deepEqual(page.problems, []); };

async function signIn(server, page, answer = '#yes') {
  await page.goto(`${servers[server].url}staff/`);
  await page.until(`${heading} === 'Staff console'`);
  await page.run(press('Log in with vAMSYS'));
  await page.until(`document.querySelector('${answer}') !== null`);
  await page.run(`document.querySelector('${answer}').click()`);
}
async function inside(server = 'live') {
  const page = await open(server, 'staff/', { width: 1280, height: 900 });
  await signIn(server, page);
  await page.until(`document.querySelector('.c-status')?.textContent === 'Off' || document.querySelector('.c-status')?.textContent === 'On'`);
  return page;
}
function reset(server) {
  const s = servers[server];
  s.forget('sessions', 'logins', 'secret', 'names', 'names-download', 'settings', 'setup-code', 'setup-tries', 'checks');
  s.store('status', { on: false });
  s.store('look', LOOK); s.store('queue', { tickets: {} }); s.plan({}); s.asked();
}

describe('login', () => {
  beforeEach(() => reset('live'));
  test('only people on the list get in, and only their pilot ID is read', async () => {
    const page = await inside();
    assert.deepEqual(servers.live.asked().filter(({ path }) => !/favicon/.test(path)).map(({ path }) => path), ['/oauth/authorize', '/oauth/token', '/api/v3/pilot/profile']);
    const cookie = (await page.cdp('Network.getCookies')).cookies.find(({ name }) => name === 'debrief_staff');
    assert.deepEqual([cookie.httpOnly, cookie.secure, cookie.sameSite, cookie.path], [true, true, 'Strict', '/']);
    assert.ok(!JSON.stringify(servers.live.stored('sessions')).includes(cookie.value), 'only a hash is saved');
    assert.ok(!(await page.run('document.documentElement.outerHTML')).includes('RANK'));
    await page.run(press('Sign out'));
    await page.until(`${heading} === 'Staff console'`);
    assert.deepEqual(servers.live.stored('sessions').sessions, []);
    await page.goto(`${servers.live.url}staff/`);
    await page.until(`${heading} === 'Staff console'`);
    own(page);
  });
  test('everybody else is told kindly, and nothing is stored about them', async () => {
    for (const [plan, answer, wanted] of [[{ id: 1099 }, '#yes', /not on the staff list.*Your pilot ID is 1099\./s], [{ banned: true }, '#yes', /blocked/], [{ fail: { '/api/v3/pilot/profile': [403, '{"error":"no_pilot"}'] } }, '#yes', /no pilot at this VA/],
      [{ fail: { '/api/v3/pilot/profile': [500, '{}'] } }, '#yes', /didn’t work/], [{}, '#no', /Log in with vAMSYS/]]) {
      reset('live');
      servers.live.plan(plan);
      const page = await open('live', 'staff/');
      await signIn('live', page, answer);
      await page.until(`document.querySelector('.is-login main') !== null && location.pathname === '/'`);
      await page.until(`${wanted}.test(${text('.is-login main')})`);
      assert.equal(servers.live.stored('sessions'), null);
      assert.ok(!JSON.stringify(servers.live.stored('logins')).includes('1099'));
      own(page);
    }
  });
  test('without a session, an expired one, or the request token, nothing works', async () => {
    const page = await open('live', 'staff/', { width: 1280, height: 900 });
    const actions = [{ action: 'turn', on: true }, { action: 'dates', opens: `${YEAR}-01-01`, closes: `${YEAR}-01-02` }, { action: 'save', section: 'more', values: {} }, { action: 'look', ...LOOK }, { action: 'logo', area: 'light', picture: '' }, { action: 'check' },
      { action: 'secret', client: '1', secret: 'x' }, { action: 'test-secret', client: '1', secret: 'x' }, { action: 'remove-secret' }, { action: 'download' }, { action: 'test-ticket' }, { action: 'sign-out' }, { action: 'save-staff', staff: [1] }, { action: 'unknown' }];
    for (const body of actions) for (const extra of [{}, { token: 'x' }, { token: ['x'] }]) assert.equal((await page.run(act({ ...body, ...extra })))[0], 401, body.action);
    await signIn('live', page);
    await page.until(`document.querySelector('.c-status') !== null`);
    for (const body of actions) assert.equal((await page.run(act({ ...body, token: 'wrong' })))[0], 401, body.action);
    assert.deepEqual(servers.live.asked().filter(({ path }) => /operations/.test(path)), []);
    const { sessions } = servers.live.stored('sessions');
    Object.values(sessions)[0].until = 1;
    servers.live.store('sessions', { sessions });
    await page.run(press('Download now') + ', 0').catch(() => {});
    await page.run(press('View my Debrief'));
    await page.until(`${text('.is-login main')}.includes('You were signed out after 30 minutes')`);
    assert.equal(servers.live.stored('status').on, false);
  });
  test('the tickets of pilots, staff and tests never work in each other’s place', async () => {
    const page = await inside();
    const secret = await page.run(token);
    const [, { ticket: testTicket }] = await page.run(act({ action: 'test-ticket', token: secret }));
    const [, { ticket: staffTicket }] = await page.run(act({ action: 'ticket' }));
    servers.live.asked();
    const login = { action: 'login', code: 'CODE-x', verifier: 'v'.repeat(43) };
    for (const ticket of [testTicket, 'f'.repeat(48), undefined]) assert.equal((await page.run(act({ ...login, ticket })))[1].error, 'expired');
    const consent = await page.run(`fetch('../api/queue.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'test', test: '${staffTicket}' }) }).then((r) => r.status)`);
    assert.equal(consent, 403);
    assert.deepEqual(servers.live.asked(), [], 'vAMSYS wasn’t asked');
  });
  test('“View my Debrief” works while it is off, and only for staff', async () => {
    const page = await inside();
    await page.run(press('View my Debrief'));
    await page.until(`document.querySelector('[data-screen=consent]') !== null`);
    assert.match(await page.run(text('main')), /pilot profile \(to check that you are staff\)/);
    assert.equal(await page.run('location.hash'), '');
    await page.run(press('Agree and continue'));
    await page.until(`document.querySelector('#yes') !== null`);
    assert.match(await page.run('location.href'), /pilot%3Aread/);
    await page.run(`document.querySelector('#yes').click()`);
    await page.until(`${slideId} === 'welcome'`);
    // The same way with an account that isn't staff
    await page.goto(`${servers.live.url}staff/`);
    await page.until(`document.querySelector('.c-status') !== null`);
    await page.run(press('View my Debrief'));
    await page.until(`document.querySelector('[data-screen=consent]') !== null`);
    servers.live.plan({ id: 1099 }); servers.live.asked();
    await page.run(press('Agree and continue'));
    await page.until(`document.querySelector('#yes') !== null`);
    await page.run(`document.querySelector('#yes').click()`);
    await page.until(`document.querySelector('[data-screen=message-error]') !== null`);
    assert.deepEqual(servers.live.asked().filter(({ path }) => path.endsWith('/pireps')), [], 'no flight was loaded');
    own(page);
  });
});

describe('inside', () => {
  beforeEach(() => reset('live2'));
  test('turning on runs the security check, and turning off empties the queue', async () => {
    const page = await inside('live2');
    await page.run(`document.querySelector('.c-switch').click()`);
    await page.until(`document.querySelector('.c-status').textContent === 'On'`);
    const status = servers.live2.stored('status');
    assert.deepEqual([status.on, status.opens <= new Date().toISOString().slice(0, 10), status.closes.slice(0, 4)], [true, true, String(YEAR)]);
    assert.equal(servers.live2.stored('checks').fine, true);
    servers.live2.store('queue', { tickets: { ['a'.repeat(40)]: { order: 1, first: false, seen: 1, status: 'waiting' } } });
    await page.run(`document.querySelector('.c-switch').click()`);
    await page.until(`document.querySelector('.c-status').textContent === 'Off'`);
    assert.deepEqual([servers.live2.stored('status').on, servers.live2.stored('queue')], [false, null]);
    servers.live2.store('look', { ...LOOK, name: '' });
    await page.run(`document.querySelector('.c-switch').click()`);
    await page.until(`${text('.c-reason')}.includes('Enter the VA name first')`);
    own(page);
  });
  test('settings, dates and look are saved on the server', async () => {
    const page = await inside('live2');
    await page.run(fill('Opens', `${YEAR}-01-05`)); await page.run(fill('Closes', `${YEAR}-02-05`)); await page.run(press('Save dates'));
    await page.until(`document.querySelector('.c-dates button').textContent === 'Saved!'`);
    assert.deepEqual([servers.live2.stored('status').opens, servers.live2.stored('status').closes], [`${YEAR}-01-05`, `${YEAR}-02-05`]);
    await page.run(fill('VA name', '<b>Example</b>')); await page.run(fill('Primary colour', '#5b1a6e')); await page.run(press('Save appearance'));
    await page.until(`document.querySelector('.c-va').textContent === '<b>Example</b> Staff Section'`);
    assert.deepEqual([servers.live2.stored('look').name, servers.live2.stored('look').primary], ['<b>Example</b>', '#5b1a6e']);
    await page.run(press('More')); await page.until(`${heading} === 'More'`);
    await page.run(fill('Most pilots', '150')); await page.run(press('Save'));
    await page.until(`${bar} === 'saved'`);
    assert.equal(servers.live2.stored('settings').queue.max_waiting, 150);
    await page.run(press('Messages to pilots')); await page.until(`${heading} === 'Messages to pilots'`);
    assert.equal(await page.run(`document.querySelector('textarea').readOnly`), true, 'set in config.php');
    await page.run(press('Slides')); await page.until(`${heading} === 'Slides'`);
    await page.run(`document.querySelector('[aria-label="Passengers"]').click()`); await page.run(press('Save'));
    await page.until(`${bar} === 'saved'`);
    assert.ok(servers.live2.stored('settings').slides.includes('passengers'));
    own(page);
  });
  test('protected settings open with the setup code, and the person who changes the staff list stays signed in', async () => {
    const page = await inside('live2');
    const refused = await page.run(act({ action: 'save', section: 'protected', values: { 'app.updates': false }, token: await page.run(token) }));
    assert.deepEqual(refused, [200, { error: 'code' }]);
    await page.run(press('Protected settings')); await page.until(`${heading} === 'Protected settings'`);
    await page.run(press('Change'));
    await page.until(`document.activeElement.matches('textarea')`);
    for (let i = 0; i < 60 && !servers.live2.stored('setup-code')?.setup_code; i++) await new Promise((resolve) => setTimeout(resolve, 50));
    const code = servers.live2.stored('setup-code').setup_code;
    await page.run(fill('Setup code', 'nonsense')); await page.run(press('Continue'));
    await page.until(`${message}.includes('This code isn’t right')`);
    await page.run(fill('Setup code', code)); await page.run(press('Continue'));
    await page.until(`${text('.c-form')}.includes('open for 30 minutes')`);
    assert.equal(servers.live2.stored('setup-code'), null, 'it works once');
    await page.run(`document.querySelector('[aria-label="Updates"]').click()`); await page.run(press('Save'));
    await page.until(`${bar} === 'saved'`);
    assert.equal(servers.live2.stored('settings').app.updates, false);
    await page.run(press('Overview')); await page.until(`document.querySelector('.c-dates') !== null`);
    await page.run(press('Check again')); await page.until(`${text('.security-results')}.includes('All checks passed')`);
    own(page);
  });
  test('the airline data is downloaded, and the secret can’t be found anywhere but in its file', async () => {
    const page = await inside('live2');
    await page.run(press('Add a secret'));
    await page.run(fill('Client ID', '57')); await page.run(fill('Secret', 'wrong-one')); await page.run(press('Test', '.c-box'));
    await page.until(`${message}.includes('vAMSYS refused this ID and secret.')`);
    await page.run(fill('Secret', OPS)); await page.run(press('Test', '.c-box'));
    await page.until(`${message}.includes('It works.')`);
    await page.run(press('Save', '.c-box'));
    await page.until(`${text('.c-box')}.includes('Saved on')`);
    await page.run(press('Download now'));
    await page.until(`${message}.includes('You no longer need the secret')`);
    assert.equal(Object.keys(servers.live2.stored('names').airports).length, 12);
    await page.goto(`${servers.live2.url}staff/`);
    await page.until(`${text('.c-box')}.includes('Saved on')`);
    assert.ok(!(await page.run('document.documentElement.outerHTML')).includes(OPS));
    for (const name of ['settings', 'sessions', 'names', 'queue', 'status', 'logins', 'checks']) assert.ok(!JSON.stringify(servers.live2.stored(name)).includes(OPS), name);
    assert.ok(servers.live2.asked().filter(({ path }) => path !== '/oauth/token').every(({ query, form }) => !JSON.stringify([query, form]).includes(OPS)));
    await page.run(press('Remove the secret')); await page.run(press('Remove', '.ui-dialog'));
    await page.until(`${text('.c-box')}.includes('Not set')`);
    assert.ok(!JSON.stringify(servers.live2.stored('secret')).includes(OPS));
    own(page);
  });
  test('the airline’s totals come with the download, and pilots are compared without another request', async () => {
    const s = servers.compared;
    reset('compared');
    s.forget('airline', 'activities');
    s.store('settings', { slides: ['welcome', 'flights', 'landing', 'airline', 'summary'] });
    const totals = ['/api/v3/operations/statistics/airline', '/api/v3/operations/statistics/general'];
    const statistics = () => s.asked().filter(({ path }) => path.includes('/operations/statistics')).map(({ path }) => path).sort();
    const page = await inside('compared');
    await page.run(press('Add a secret'));
    await page.run(fill('Client ID', '57')); await page.run(fill('Secret', OPS)); await page.run(press('Save', '.c-box'));
    await page.until(`${text('.c-box')}.includes('Saved on')`);
    // If vAMSYS refuses them, the names are there all the same, and the secret stays for another try.
    s.plan({ fail: { [totals[0]]: [403, '{}'] } });
    await page.run(press('Download now'));
    await page.until(`${message}.includes('The airline’s figures for ${YEAR - 1} are missing. Download again')`);
    assert.deepEqual([Object.keys(s.stored('names').airports).length, s.stored('airline'), statistics()], [12, null, totals]);
    assert.match(await page.run(text('.c-box')), /Saved on/);
    await page.goto(`${s.url}staff/`);
    await page.until(`${message}.includes('figures for ${YEAR - 1} are missing')`);
    s.plan({});
    await page.run(press('Download now'));
    await page.until(`${message}.includes('You no longer need the secret')`);
    assert.deepEqual(statistics(), totals);
    const { downloaded, ...saved } = s.stored('airline');
    assert.deepEqual(saved, { format: 1, year: YEAR - 1, accepted: 12420, landing_rate: -250.5, enough_pilots: true, seconds: 89100000, distance: 8701000, passengers: 1225000, cargo: 24000000 });
    assert.deepEqual([s.stored('activities').year, Object.values(s.stored('activities').activities).map(({ kind, name }) => [kind, name])], [YEAR - 1, [['focus_airport', 'Focus on Northport']]]);
    assert.ok(!JSON.stringify(s.stored('activities')).includes('EXTRA'));
    own(page);
    const visit = async () => {
      s.store('status', { on: true, opens: `${YEAR}-01-01`, closes: `${YEAR}-12-31` }); s.asked();
      const pilot = await open('compared', '');
      await pilot.until(`document.querySelector('[data-screen=consent]') !== null`);
      assert.match(await pilot.run(text('main')), /It also compares your flights, flight time and average landing rate with the totals of the whole airline\./);
      await pilot.run(press('Agree and continue'));
      await pilot.until(`document.querySelector('#yes') !== null`);
      await pilot.run(`document.querySelector('#yes').click()`);
      await pilot.until(`${slideId} === 'welcome'`);
      await pilot.key('ArrowRight');
      const line = await pilot.run(`document.querySelector('.slide .comparison')?.textContent ?? null`);
      await pilot.key('ArrowRight'); await pilot.key('ArrowRight');
      const seen = [await pilot.run(slideId), line, await pilot.run(`[...document.querySelectorAll('.airline-page > p')].map((e) => e.textContent).join(' ')`)];
      assert.deepEqual(s.asked().filter(({ path }) => path.includes('/operations/')), [], 'a visit never asks for them');
      own(pilot);
      return seen;
    };
    const [id, line, words] = await visit();
    assert.equal(id, 'airline');
    assert.match(line, /^Your flights were \d+% longer than the average at .+\.$/);
    assert.match(words, /^Your landings were \d+% softer than the average at .+\. 1 in every 84 flights at .+ was yours\.$/);
    s.store('airline', { ...saved, downloaded, enough_pilots: false });
    assert.deepEqual((await visit()).slice(0, 2), ['summary', null], 'in a small airline, the slide is skipped and there is no line');
  });
  test('activities are chosen from the downloaded list, without asking vAMSYS, and names stay text', async () => {
    const s = servers.choosing;
    reset('choosing');
    s.forget('airline', 'activities');
    const page = await inside('choosing');
    await page.run(press('Activities'));
    await page.until(`${text('.activities')}.includes('Download the airline data')`);
    await page.run(press('Overview')); await page.until(`document.querySelector('.c-dates') !== null`);
    await page.run(press('Add a secret'));
    await page.run(fill('Client ID', '57')); await page.run(fill('Secret', OPS)); await page.run(press('Save', '.c-box'));
    await page.until(`${text('.c-box')}.includes('Saved on')`);
    await page.run(press('Download now'));
    await page.until(`${message}.includes('Downloaded: 12 airports')`);
    s.asked();
    // The list is there at once, without opening the page again.
    await page.run(press('Activities')); await page.until(`${heading} === 'Activities'`);
    await page.run(press('Add an activity'));
    assert.match(await page.run(text('.found')), /Focus on Northport/);
    const evil = '<img src=x onerror=window.pwned=1>';
    const saved = s.stored('activities');
    saved.activities['301'].name = evil;
    s.store('activities', saved);
    await page.goto(`${s.url}staff/`); await page.until(`document.querySelector('.c-status') !== null`);
    await page.run(press('Activities')); await page.until(`${heading} === 'Activities'`);
    await page.run(press('Add an activity'));
    assert.ok((await page.run(text('.found'))).includes(evil));
    await page.run(`document.querySelector('.found button').click()`);
    await page.run(press('Save')); await page.until(`${bar} === 'saved'`);
    assert.equal(await page.run('window.pwned ?? null'), null);
    assert.deepEqual(s.stored('settings').activities, [{ id: 301, name: evil }], 'the ID and the name, as before');
    assert.deepEqual(s.asked().filter(({ path }) => path.includes('/api/')), [], 'vAMSYS wasn’t asked');
    // The server still checks everything itself.
    for (const activities of [[{ id: 'x', name: 'y' }], [{ id: 5, name: '' }], [{ id: 5 }], Array.from({ length: 11 }, (_, i) => ({ id: i + 1, name: 'x' }))]) {
      const [, answer] = await page.run(`fetch('../api/staff.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save', section: 'activities', values: { activities: ${JSON.stringify(activities)} }, token: ${token} }) }).then(async (r) => [r.status, await r.json()])`);
      assert.equal(answer.error, 'wrong', JSON.stringify(activities).slice(0, 60));
    }
    own(page);
  });
  test('activities come from the flights, and vAMSYS is asked only what they leave open', async () => {
    const s = servers.compared;
    reset('compared');
    s.store('settings', { slides: ['welcome', 'activities', 'participation', 'summary'] });
    const year = YEAR - 1;
    const rule = { legs: [{ from: [501], to: [], or: false }], networks: null, fleets: null, landing: null, distance: null, ask: false };
    const entry = (name, more = {}, limits = {}) => ({ kind: 'event', name, start: `${year}-01-01T00:00:00+00:00`, end: `${year}-12-31T23:59:59+00:00`, leeway: 0, registration: false, picture: null, every_leg: false, rules: [{ ...rule, ...limits }], ...more });
    s.store('activities', { year, activities: { 101: entry('Flown'), 102: entry('Ranked', {}, { ask: true }), 103: entry('Elsewhere', {}, { legs: [{ from: [999], to: [], or: false }] }), 104: entry('Registered', { registration: true, kind: 'roster' }) } });
    s.store('status', { on: true, opens: `${YEAR}-01-01`, closes: `${YEAR}-12-31` });
    const pilot = await open('compared', '');
    await pilot.until(`document.querySelector('[data-screen=consent]') !== null`);
    assert.match(await pilot.run(text('main')), /your first name, flights, activity progress, activity registrations and personal rosters from vAMSYS/);
    await pilot.run(press('Agree and continue'));
    await pilot.until(`document.querySelector('#yes') !== null`);
    await pilot.run(`document.querySelector('#yes').click()`);
    await pilot.until(`${slideId} === 'welcome'`);
    const asked = s.asked().map(({ path }) => path.replace('/api/v3/pilot', '')).filter((path) => /activities|rosters/.test(path)).sort();
    assert.deepEqual(asked, ['/activities/102/progress', '/activities/registrations', '/rosters/personal']);
    await pilot.key('ArrowRight');
    assert.match(await pilot.run(text('.slide')), /You took part in 2 activities.*Summer Island Tour.*Northern Lights/s);
    await pilot.key('ArrowRight');
    assert.deepEqual(await pilot.run(`[...document.querySelectorAll('.joined > :is(p, h1), .ticket-label, .ticket-name, .joined-kinds li')].map((e) => e.textContent)`), ['3', 'activities joined', 'Your highlight', 'Flown', '2Events', '1Roster']);
    own(pilot);
  });
  test('banners come with the airline data, and a pilot gets one without an address of its own', { skip: GD ? false : 'PHP’s gd extension isn’t installed' }, async () => {
    const s = servers.compared;
    reset('compared');
    // Known banners aren't loaded again.
    const banners = () => readdirSync(join(s.app, 'var')).filter((file) => file.startsWith('banner-')).map((file) => file.slice(0, -4));
    s.forget('activities', 'activity-costs', ...banners());
    s.store('settings', { slides: ['welcome', 'participation', 'summary'] });
    s.store('secret', { client: 57, secret: 'OPS-SECRET-VALUE', saved: '2027-01-01' });
    const page = await inside('compared');
    await page.run(press('Download now'));
    await page.until(`${message}.includes('You no longer need the secret')`, 20000);
    const pictures = () => s.asked().filter(({ path }) => path.startsWith('/pictures/'));
    assert.deepEqual(pictures().map(({ path, token: sent, agent }) => [path, sent, agent.startsWith('Debrief/')]), [['/pictures/focus.png', '', true]]);
    own(page);
    s.store('status', { on: true, opens: `${YEAR}-01-01`, closes: `${YEAR}-12-31` });
    const pilot = await open('compared', '');
    await pilot.until(`document.querySelector('[data-screen=consent]') !== null`);
    await pilot.run(press('Agree and continue'));
    await pilot.until(`document.querySelector('#yes') !== null`);
    await pilot.run(`document.querySelector('#yes').click()`);
    await pilot.until(`${slideId} === 'welcome'`);
    await pilot.key('ArrowRight');
    await pilot.until(`document.querySelector('.ticket-picture')?.complete`);
    assert.deepEqual(await pilot.run(`(() => { const i = document.querySelector('.ticket-picture'); return [i.src.slice(0, 23), i.naturalWidth, i.naturalHeight, document.querySelector('.ticket-name').textContent]; })()`), ['data:image/jpeg;base64,', 1098, 732, 'Focus on Northport']);
    assert.equal(pictures().length, 0, 'a visit loads no picture');
    assert.equal(banners().length, 1);
    assert.ok(pilot.requests.every((url) => !/pictures|cdn/.test(url)), 'the browser asks only our server');
    own(pilot);
  });
  test('logos are uploaded, checked and shown, also to pilots', { skip: GD ? false : 'PHP’s gd extension isn’t installed' }, async () => {
    const page = await inside('live2');
    const choose = (bytes, type) => `(async () => { const c = new OffscreenCanvas(40, 20); c.getContext('2d').fillRect(0, 0, 40, 20); const blob = await c.convertToBlob(); const d = new DataTransfer(); d.items.add(new File([${bytes}], 'logo.png', { type: '${type}' })); const i = document.querySelector('.logo-row input'); i.files = d.files; i.dispatchEvent(new Event('change')); })()`;
    await page.run(choose('blob', 'image/png'));
    await page.until(`document.querySelector('.logo-frame img') !== null`);
    await page.run(press('Save appearance'));
    await page.until(`document.querySelector('.look .ui-button.is-main').textContent === 'Saved!'`);
    const print = servers.live2.stored('look').logos.light;
    const logo = await fetch(`${servers.live2.url}api/asset.php?logo=light&v=${print}`);
    assert.deepEqual([logo.status, logo.headers.get('content-type'), /immutable/.test(logo.headers.get('cache-control')), /sandbox/.test(logo.headers.get('content-security-policy'))], [200, 'image/png', true, true]);
    for (const path of ['logo=dark', 'logo=../../custom/config', 'logo[]=light', 'slide=../x', 'slide=welcome', '']) assert.equal((await fetch(`${servers.live2.url}api/asset.php?${path}`)).status, 404, path);
    const secret = await page.run(token);
    const [, refused] = await page.run(act({ action: 'logo', area: 'light', picture: btoa('<?php system(1);'), token: secret }));
    assert.match(refused.problem, /PNG, JPEG or WebP/);
    await page.goto(servers.live2.url);
    await page.until(`document.querySelector('.brand-logo, .stage img')?.naturalWidth === 40`);
    own(page);
  });
  test('the owner gets back in with the setup code, and only to the staff list', async () => {
    const page = await open('live2', 'staff/', { width: 1280, height: 900 });
    await page.until(`${heading} === 'Staff console'`);
    await page.run(press('I can’t log in any more'));
    for (let i = 0; i < 60 && !servers.live2.stored('setup-code')?.setup_code; i++) await new Promise((resolve) => setTimeout(resolve, 50));
    await page.run(fill('Setup code', servers.live2.stored('setup-code').setup_code)); await page.run(press('Continue'));
    await page.until(`${text('.start-side p')} === 'Only the staff list is open.'`);
    assert.deepEqual(await page.run(`[...document.querySelectorAll('.pilot-ids span')].map((e) => e.textContent)`), ['1001', '1002']);
    assert.equal((await page.run(act({ action: 'check', token: 'x' })))[0], 401);
    own(page);
  });
});
