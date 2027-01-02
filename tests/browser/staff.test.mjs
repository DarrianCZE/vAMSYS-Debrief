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
      { action: 'secret', client: '1', secret: 'x' }, { action: 'test-secret', client: '1', secret: 'x' }, { action: 'remove-secret' }, { action: 'download' }, { action: 'test-ticket' }, { action: 'sign-out' }, { action: 'save-staff', staff: [1] }, { action: 'unknown' },
      { action: 'check-airline' }, { action: 'check-ticket' }, { action: 'check-own', code: 'x', verifier: 'x'.repeat(43), ticket: 'a'.repeat(48) }, { action: 'link' }, { action: 'link-picture', key: 'x', picture: '' }];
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

/** Somebody without a session. They only have to send the right origin, which any script can. */
const stranger = (server, body) => fetch(`${servers[server].url}api/staff.php`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: servers[server].url.slice(0, -1) }, body: JSON.stringify(body) }).then((r) => r.json());

describe('a stranger and the check of private files', () => {
  beforeEach(() => reset('live'));
  /** With a recent check, the console doesn't start one of its own after the login. That one would end somewhere in the middle of these tests. */
  const quietly = () => { servers.live.store('checks', { time: Math.floor(Date.now() / 1000), fine: true }); return inside(); };
  test('a stranger can’t change what the security check knows, in either direction', async () => {
    const s = servers.live;
    const page = await quietly();
    const secret = await page.run(token);
    const check = async () => {
      const [, { result, id }] = await page.run(act({ action: 'private-files', token: secret }));
      assert.equal(result, 'ask');
      return (await page.run(act({ action: 'private-files-seen', token: secret, id, text: '' })))[1].result;
    };
    assert.equal(await check(), 'fine');
    const known = s.stored('checks');
    assert.equal(known.fine, true);
    for (const id of ['x', 'f'.repeat(16), '../../custom/config']) assert.equal((await stranger('live', { action: 'private-files-seen', id, text: '' })).result, 'open');
    assert.deepEqual(s.stored('checks'), known, 'made-up answers');
    // A wrong token is no session either.
    await page.run(act({ action: 'private-files-seen', token: 'x', id: 'x', text: '' }));
    assert.deepEqual(s.stored('checks'), known, 'without the request token');
    s.forget('checks');
    const own = await stranger('live', { action: 'private-files' });
    assert.equal((await stranger('live', { action: 'private-files-seen', id: own.id, text: '' })).result, 'fine');
    assert.equal(s.stored('checks'), null, 'a stranger can’t say that everything is fine');
    assert.match((await page.run(act({ action: 'turn', on: true, token: secret })))[1].problem, /private files/);
    // That answer is only good for writing a setup code, which shows nothing when it is opened from the web.
    assert.deepEqual(await stranger('live', { action: 'prepare-code' }), { ok: true });
  });
  test('a stranger can’t use up the test files for staff, or answer for them', async () => {
    const s = servers.live;
    const page = await quietly();
    const secret = await page.run(token);
    const [, { id }] = await page.run(act({ action: 'private-files', token: secret }));
    for (let i = 0; i < 56; i++) assert.equal((await stranger('live', { action: 'private-files' })).result, 'ask', `request ${i}`);
    assert.ok(readdirSync(join(s.app, 'var')).filter((name) => name.startsWith('probe-')).length <= 52, 'nobody can fill the disk');
    assert.equal((await stranger('live', { action: 'private-files-seen', id, text: '' })).result, 'open', 'this question was for somebody else');
    assert.equal((await page.run(act({ action: 'private-files-seen', token: secret, id, text: '' })))[1].result, 'fine');
    assert.equal(s.stored('checks').fine, true);
  });
  test('the owner gets a code without a login, and a new one when it has expired', async () => {
    const s = servers.live;
    const page = await open('live', 'staff/#code', { width: 1280, height: 900 });
    await page.until(`document.querySelector('.code-field') !== null`);
    for (let i = 0; i < 60 && !s.stored('setup-code'); i++) await new Promise((resolve) => setTimeout(resolve, 50));
    const old = s.stored('setup-code');
    s.store('setup-code', { ...old, until: 1 });
    await page.run(fill('Setup code', old.setup_code));
    await page.run(press('Continue'));
    await page.until(`${text('.code-field')}.includes('This code has expired.')`);
    assert.notEqual(s.stored('setup-code').setup_code, old.setup_code, 'the page says that the file has a new one');
    assert.equal(s.stored('checks'), null);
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

describe('debug tools', () => {
  beforeEach(() => { reset('live2'); servers.live2.forget('api-shape', 'link-picture'); });
  const openTools = async (page) => { await page.until(`document.querySelector('.c-nav') !== null`); await page.run(press('Debug tools', '.c-nav')); };
  const debugTools = async () => {
    const page = await inside('live2');
    await openTools(page);
    await page.until(`${heading} === 'Debug tools'`);
    return page;
  };
  const withSecret = async () => {
    const page = await inside('live2');
    assert.ok((await page.run(act({ action: 'secret', client: '57', secret: OPS, token: await page.run(token) })))[1].saved);
    await page.goto(`${servers.live2.url}staff/`);
    await openTools(page);
    return page;
  };
  const found = `[...document.querySelectorAll('.debug-found li')].map((e) => e.textContent)`;
  const answer = text('.debug-answer h2');
  const paths = () => servers.live2.asked().map(({ path }) => path.replace('/api/v3', '')).filter((path) => !/favicon/.test(path));

  test('the whole check, with both logins, and nothing of it stays in the browser', async () => {
    const page = await withSecret();
    servers.live2.plan({ tour: true });
    servers.live2.asked();
    await page.run(press('Start the check'));
    await page.until(`${text('.debug-steps .is-done')}.includes('12 lists checked')`);
    const airline = paths();
    assert.ok(airline.length <= 20 && airline.every((path) => path === '/oauth/token' || path.startsWith('/operations/')), airline.join());
    assert.ok(!airline.includes('/operations/activities'), 'that list has the personal rosters of other pilots');
    await page.run(press('Agree and log in'));
    await page.until(`document.querySelector('#yes') !== null`);
    assert.match(await page.run('location.search'), /scope=identity(%3A|:)basic\+flights(%3A|:)read\+activities(%3A|:)read\+pilot(%3A|:)read/);
    await page.run(`document.querySelector('#yes').click()`);
    await page.until(`${answer} !== ''`);
    assert.equal(await page.run(`${heading}`), 'Debug tools');
    assert.deepEqual([await page.run(answer), await page.run(found), await page.run(text('.debug-answer p'))],
      ['Debrief gets everything it needs.', ['20 lists checked'], 'This was the first check. The next one also shows what has changed.']);
    const own_ = paths();
    assert.ok(own_.length <= 21 && own_.slice(1).every((path) => path === '/oauth/token' || path.startsWith('/pilot/')), own_.join());
    assert.deepEqual(await page.run('[sessionStorage.length, localStorage.length, location.search]'), [0, 0, '']);
    await page.run(press('Show the report'));
    const report = await page.run(text('.debug-report'));
    assert.match(report, /Operations API[\s\S]+GET \/airports[\s\S]+Pilot API, with the login of a staff member[\s\S]+GET \/pireps/);
    assert.doesNotMatch(report + JSON.stringify(servers.live2.stored('api-shape')), /SECRET|SURNAME|EMAIL|RANK|OPS-|Alex/);
    assert.deepEqual(servers.live2.stored('logins').tickets, [], 'every ticket works once');
    // Back leads to the overview, not to the login.
    await page.run('history.back()');
    await page.until(`${heading} === 'Off'`);
    await openTools(page);
    await page.until(`${text('.debug')}.includes('Last checked on')`);
    own(page);
  });
  test('a change and a problem are named, and the report can be copied', async () => {
    const page = await withSecret();
    const check = async () => { await page.run(press('Start the check')); await page.until(`${text('.debug-steps .is-done')} !== ''`); await page.run(press('Skip')); await page.until(`${answer} !== ''`); };
    await check();
    assert.deepEqual([await page.run(answer), await page.run(found)], ['The airline data is fine.', ['12 lists checked', 'Your own data: not checked']]);
    servers.live2.plan({ activity: { colour: 'red' } });
    await page.run(press('Check again'));
    await check();
    assert.deepEqual([await page.run(answer), (await page.run(found))[0]], ['Something is new, but Debrief gets everything it needs.', 'Focus airports: “(unknown name)” is new.']);
    servers.live2.plan({ fail: { '/api/v3/operations/fleet': [500, '{}'] } });
    await page.run(press('Check again'));
    await check();
    assert.deepEqual([await page.run(answer), (await page.run(found))[0]], ['Debrief doesn’t get everything it needs.', 'Fleets: HTTP 500']);
    await page.run(`navigator.clipboard.writeText = async (words) => { window.copied = words; }`);
    await page.run(press('Copy the report'));
    await page.until(`${text('.debug .is-main')} === 'Copied'`);
    assert.match(await page.run('copied'), /- GET \/fleet: HTTP 500/);
    await page.run(`navigator.clipboard.writeText = async () => { throw new Error('no'); }`);
    await page.run(press('Copied'));
    await page.until(`String(getSelection()).includes('GET /fleet: HTTP 500')`);
    assert.deepEqual(await page.run(`(({ href, target, rel }) => [href, target, rel])(document.querySelector('.debug a'))`), ['https://github.com/DarrianCZE/vAMSYS-Debrief/issues/new', '_blank', 'noopener noreferrer']);
    own(page);
  });
  test('whatever is in the way is said kindly, and the check can go on', async () => {
    const page = await debugTools();
    assert.match(await page.run(message), /There is no saved secret/);
    await page.run(press('Skip'));
    const login = async (button) => { await page.run(press('Agree and log in')); await page.until(`document.querySelector('#yes') !== null`); await page.run(`document.querySelector('${button}').click()`); };
    await login('#no');
    await page.until(`${message}.includes('vAMSYS didn’t confirm your login.')`);
    // Somebody else's account: only the profile is read.
    servers.live2.plan({ id: 1099 });
    servers.live2.asked();
    await login('#yes');
    await page.until(`${message}.includes('vAMSYS didn’t confirm your login.') && location.pathname === '/staff/'`);
    assert.deepEqual(paths(), ['/oauth/authorize', '/oauth/token', '/pilot/profile']);
    servers.live2.plan({ fail: { '/api/v3/pilot/pireps': [429, '{}'] } });
    await login('#yes');
    await page.until(`${message}.includes('other tools of your airline are using it')`);
    assert.equal(servers.live2.stored('api-shape'), null);
    servers.live2.plan({});
    await login('#yes');
    await page.until(`${answer} === 'Your own data is fine.'`);
    assert.deepEqual(await page.run(found), ['7 lists checked', 'Airline data: not checked']);
    assert.equal(await page.run('sessionStorage.length'), 0);
    own(page);
  });
  test('a refused secret', async () => {
    const page = await inside('live2');
    await page.run(act({ action: 'secret', client: '57', secret: 'wrong-one', token: await page.run(token) }));
    await page.goto(`${servers.live2.url}staff/`);
    await openTools(page);
    await page.run(press('Start the check'));
    await page.until(`${message}.includes('vAMSYS refused the client ID or the secret.')`);
    await page.run(press('Go to the overview'));
    await page.until(`document.activeElement?.textContent === 'Airline data'`);
    own(page);
  });
  test('while Debrief is on, neither the page nor the server starts it', async () => {
    const page = await withSecret();
    servers.live2.store('status', { on: true, opens: `${YEAR}-01-01`, closes: `${YEAR}-12-31` });
    servers.live2.asked();
    const secret = await page.run(token);
    assert.deepEqual((await page.run(act({ action: 'check-airline', token: secret })))[1], { state: 'on' });
    assert.deepEqual((await page.run(act({ action: 'check-ticket', token: secret })))[1], { error: 'on' });
    await page.run(press('Start the check'));
    await page.until(`${message}.includes('Turn Debrief off first.')`);
    assert.deepEqual(paths(), []);
    await page.goto(`${servers.live2.url}staff/`);
    await openTools(page);
    await page.until(`${text('.debug .ui-box')}.includes('Turn Debrief off first.')`);
    assert.equal(await page.run(`[...document.querySelectorAll('.debug button')].find((b) => b.textContent === 'Start the check').getAttribute('aria-disabled')`), 'true');
    own(page);
  });
});

describe('links', () => {
  beforeEach(() => { reset('live2'); servers.live2.forget('link-picture'); });
  const head = async () => {
    const page = await (await fetch(servers.live2.url)).text();
    return Object.fromEntries([...page.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+|description)" content="([^"]*)">/g)].map(([, name, content]) => [name, content]));
  };
  const drawn = async (after = null) => {
    for (let i = 0; i < 100; i++) {
      const saved = servers.live2.stored('link-picture');
      if (saved && saved.print !== after) return saved;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('no picture was saved');
  };
  test('other apps get a title and a text, also without a picture', async () => {
    const tags = await head();
    assert.deepEqual([tags['og:title'], tags['og:description'], tags['og:site_name'], tags['og:url'], tags['twitter:card'], tags['og:image']],
      [`Your ${YEAR - 1} Debrief`, 'Your flying year at Example Virtual, told in a few slides.', 'Example Virtual', servers.live2.url, 'summary', undefined]);
    servers.live2.store('look', { ...LOOK, name: '"><script>x</script>' });
    assert.ok(!(await (await fetch(servers.live2.url)).text()).includes('<script>x'), 'the name is text');
    servers.live2.store('look', { ...LOOK, name: '' });
    assert.deepEqual(await head(), {});
    assert.equal((await fetch(`${servers.live2.url}api/asset.php?link`)).status, 404);
  });
  test('the console draws the picture, and again after every change that it shows', { skip: GD ? false : 'PHP’s gd extension isn’t installed' }, async () => {
    const page = await inside('live2');
    const first = await drawn();
    const tags = await head();
    assert.deepEqual([tags['og:image'], tags['og:image:width'], tags['og:image:height'], tags['twitter:card']], [`${servers.live2.url}api/asset.php?link&amp;v=${first.print}`, '2400', '1260', 'summary_large_image']);
    const picture = await fetch(tags['og:image'].replace('&amp;', '&'));
    const bytes = Buffer.from(await picture.arrayBuffer());
    assert.deepEqual([picture.status, picture.headers.get('content-type'), bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [200, 'image/png', 2400, 1260]);
    assert.ok(bytes.length < 300000, `${bytes.length} bytes: some apps skip large pictures`);
    const colour = await page.run(`(async () => { const i = new Image(); i.src = 'data:image/png;base64,${bytes.toString('base64')}'; await i.decode(); const c = new OffscreenCanvas(2400, 1260).getContext('2d'); c.drawImage(i, 0, 0); return [[10, 10], [10, 1250], [220, 500]].map(([x, y]) => [...c.getImageData(x, y, 1, 1).data.slice(0, 3)].join()); })()`);
    assert.deepEqual(colour.slice(0, 2), ['0,89,79', '255,199,44'], 'both colours of the airline');
    const secret = await page.run(token);
    const send = async (values) => (await page.run(act({ action: 'link-picture', token: secret, ...values })))[1].ok;
    assert.equal(await send({ key: 'wrong', picture: bytes.toString('base64') }), false, 'a picture of an older look');
    for (const junk of ['', btoa('<?php system(1);'), 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==']) assert.equal(await send({ key: first.key, picture: junk }), false);
    assert.equal(servers.live2.stored('link-picture').print, first.print);
    await page.run(fill('Secondary colour', '#7fe0b0'));
    await page.run(press('Save appearance'));
    const second = await drawn(first.print);
    assert.equal((await head())['og:image'], `${servers.live2.url}api/asset.php?link&amp;v=${second.print}`);
    // A picture with an old year or name is never shown.
    servers.live2.store('look', { ...LOOK, name: 'Another Name' });
    assert.equal((await head())['og:image'], undefined);
    await page.goto(`${servers.live2.url}staff/`);
    await drawn(second.print);
    assert.match((await head())['og:image'], /asset/);
    assert.equal(await page.run(`document.querySelector('.press')`), null, 'nothing stays on the page');
    own(page);
  });
});
