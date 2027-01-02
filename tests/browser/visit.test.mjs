// A complete visit of a pilot, with a made-up vAMSYS behind the server.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, test } from 'node:test';
import { clean, open, servers, slideId, start, text } from './helpers.mjs';

start('live', 'live2');

const YEAR = new Date().getFullYear();
const ON = { on: true, opens: `${YEAR}-01-01`, closes: `${YEAR}-12-31` };
const LOOK = { name: 'Example Virtual', primary: '#00594f', secondary: '#ffc72c', logos: {} };
const screen = `(document.querySelector('[data-screen]')?.dataset.screen ?? '')`;
const press = (label) => `[...document.querySelectorAll('button, a')].find((b) => b.textContent === ${JSON.stringify(label)}).click()`;
const at = (page, selector) => page.until(`document.querySelector('${selector}') !== null`);
/** Every file the app wrote, with its content. */
const files = (server) => Object.fromEntries(readdirSync(join(servers[server].app, 'var')).map((name) => [name, readFileSync(join(servers[server].app, 'var', name), 'utf8')]));
const post = (server, path, body, headers = {}) => fetch(`${servers[server].url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: servers[server].url.slice(0, -1), ...headers }, body: JSON.stringify(body) });
const consentOf = async (server) => JSON.parse((await (await fetch(servers[server].url)).text()).match(/id="data">(.*?)<\/script>/s)[1]).consent.version;
/** Our own errors only: the made-up vAMSYS has no icon. */
const cleanOwn = (page) => { page.problems.splice(0, page.problems.length, ...page.problems.filter((text) => !text.includes('favicon'))); assert.deepEqual(page.problems, []); };
async function logIn(page) {
  await page.until(`${screen} === 'consent'`);
  await page.run(press('Agree and continue'));
  await at(page, '#yes');
}

/** The pilot ID only as a number of its own: a time, a port such as 51001 or a random code can contain it by chance. */
const contains = (content, secret) => (secret === '1001' ? /(?<![0-9a-f])1001(?![0-9a-f])/ : new RegExp(secret)).test(content);
test('a pilot ID is found wherever it could be written, but not inside other numbers', () => {
  for (const leak of ['{"id":1001}', '"1001"', 'pilot 1001,', '[1001]', 'id=1001&', '1001']) assert.ok(contains(leak, '1001'), leak);
  for (const other of ['http://127.0.0.1:51001/', '"seen":1798910012', 'a1001f']) assert.ok(!contains(other, '1001'), other);
});

describe('a visit', () => {
  beforeEach(() => {
    const s = servers.live;
    s.store('status', ON); s.store('look', LOOK); s.store('queue', { tickets: {} }); s.plan({}); s.asked();
  });

  test('consent, login, loading and slides, and nothing is left behind', async () => {
    const s = servers.live;
    const page = await open('live', '');
    await page.until(`${screen} === 'consent'`);
    const before = files('live');
    assert.match(await page.run(text('main')), /Example Virtual will load your first name, flights and activity progress from vAMSYS/);
    assert.equal(await page.run('document.title'), `Your ${YEAR - 1} Debrief – Example Virtual`);
    assert.deepEqual([s.asked(), s.stored('queue').tickets, await page.run('sessionStorage.length')], [[], {}, 0], 'nothing before the pilot agrees');
    assert.ok(page.requests.every((url) => url.startsWith(s.url)));

    await logIn(page);
    const login = new URL(await page.run('location.href'));
    assert.equal(login.searchParams.get('scope'), 'identity:basic flights:read activities:read');
    assert.equal(login.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(Object.values(s.stored('queue').tickets)[0].status, 'admitted');
    await page.run(`document.querySelector('#yes').click()`);
    await page.until(`${slideId} === 'welcome'`);
    assert.match(await page.run(text('.stage')), /Alex/);
    assert.deepEqual(await page.run('[location.search + location.hash, sessionStorage.length, localStorage.length, document.cookie, history.state]'), ['', 0, 0, '', null]);

    // The pilot is looking at the slides. The place in the queue has been free since the data was made.
    assert.equal(Object.keys(s.stored('queue').tickets).length, 0);
    const asked = s.asked().filter(({ path }) => path.startsWith('/api') || path === '/oauth/token');
    // Four of them are sent at the same time, so their order can change.
    assert.deepEqual(asked.map(({ path }) => path.replace('/api/v3/pilot', '')).sort(), ['/activities/101/progress', '/activities/102/progress', '/activities/103/progress', '/oauth/token', '/pireps', '/pireps', '/user']);
    assert.equal(asked[0].path, '/oauth/token');
    assert.ok(asked.every(({ agent, accept }) => /^Debrief\/[\d.]+$/.test(agent) && accept === 'application/json'));

    const after = files('live');
    const changed = Object.keys(after).filter((name) => after[name] !== before[name]);
    assert.deepEqual(changed.filter((name) => !name.startsWith('queue')), [], 'only the queue may change during a visit');
    for (const secret of ['CODE-', 'PILOT-TOKEN', 'REFRESH-TOKEN', 'SURNAME', 'EMAIL', 'Alex', '1001']) {
      assert.ok(!contains(Object.values(after).join(), secret), `${secret} is in a file`);
      if (secret !== 'Alex') assert.ok(!contains(await page.run('document.documentElement.outerHTML'), secret), `${secret} is on the page`);
    }
    await page.run('location.reload()');
    await page.until(`${screen} === 'consent'`); // the slides existed only in that page
    cleanOwn(page);
  });

  test('"No thanks" and refusing at vAMSYS load nothing', async () => {
    const page = await open('live', '');
    await page.until(`${screen} === 'consent'`);
    await page.run(press('No thanks'));
    await page.until(`${screen} === 'message-refused'`);
    assert.deepEqual(servers.live.stored('queue').tickets, {});
    await page.run(press('Try again'));
    await logIn(page);
    await page.run(`document.querySelector('#no').click()`);
    await page.until(`${screen} === 'message-refused'`);
    assert.deepEqual(servers.live.asked().filter(({ path }) => path !== '/oauth/authorize' && path !== '/favicon.ico'), []);
    assert.equal(await page.run('sessionStorage.length + location.search'), '0');
    cleanOwn(page);
  });

  test('a login that we didn’t start is refused', async () => {
    const page = await open('live', '?code=CODE-stolen&state=wrong');
    await page.until(`${screen} === 'message-error'`);
    assert.deepEqual([servers.live.asked(), await page.run('location.search')], [[], '']);
    await page.run(`sessionStorage.setItem('debrief', JSON.stringify({ kind: 'pilot', state: 'right', verifier: 'v', ticket: 't' }))`);
    await page.run(`location.search = '?code=CODE-stolen&state=wrong'`);
    await page.until(`document.readyState === 'complete' && location.search === '' && ${screen} === 'message-error'`);
    assert.deepEqual(servers.live.asked(), []);
  });

  test('each answer of vAMSYS gets its own friendly page, and frees the place', async () => {
    const json = (status, body) => [status, JSON.stringify(body)];
    for (const [plan, wanted] of [
      [{ fail: { '/oauth/token': json(400, { error: 'invalid_grant' }) } }, 'expired'], [{ fail: { '/oauth/token': json(400, { error: 'invalid_client' }) } }, 'error'],
      [{ fail: { '/api/v3/pilot/user': json(403, { error: 'no_pilot' }) } }, 'no_pilot'], [{ fail: { '/api/v3/pilot/user': json(403, { error: 'account_banned' }) } }, 'banned'],
      [{ fail: { '/api/v3/pilot/pireps': json(429, {}) } }, 'busy'], [{ fail: { '/api/v3/pilot/pireps': [200, '<html>', 'text/html'] } }, 'error'], [{ pilot: 'kim' }, 'no_flights'],
    ]) {
      servers.live.plan(plan);
      servers.live.store('queue', { tickets: {} });
      const page = await open('live', '');
      await logIn(page);
      await page.run(`document.querySelector('#yes').click()`);
      await page.until(`${screen} === 'message-${wanted}'`);
      assert.equal(Object.keys(servers.live.stored('queue').tickets).length, 0, wanted);
      if (wanted === 'no_flights') assert.match(await page.run(text('main')), /Kim.*Our forum/s);
      cleanOwn(page);
    }
  });

  test('HTML in a name stays text', async () => {
    servers.live.plan({ name: '<img src=x onerror=window.pwned=1>' });
    const page = await open('live', '');
    await logIn(page);
    await page.run(`document.querySelector('#yes').click()`);
    await page.until(`${slideId} === 'welcome'`);
    assert.ok((await page.run(text('.stage'))).replace(/\s/g, '').includes('<imgsrc=x'));
    assert.equal(await page.run('window.pwned ?? null'), null);
    cleanOwn(page);
  });

  test('closed or off: the server refuses every step, also when called directly', async () => {
    const consent = await consentOf('live');
    const visit = { code: 'CODE-x', verifier: 'v'.repeat(43), consent, zone: 'UTC' };
    for (const [status, heading, phase] of [[{ on: false }, /open yet/, 'off'], [{ on: true, opens: `${YEAR}-12-30`, closes: `${YEAR}-12-31` }, /open yet.*30 December/s, 'before'], [{ on: true, opens: `${YEAR}-01-01`, closes: `${YEAR}-01-01` }, /has landed/, 'after']]) {
      servers.live.store('status', ON);
      const { ticket } = await (await post('live', 'api/queue.php', { action: 'join', consent })).json();
      servers.live.store('status', status);
      if (phase === 'after' && new Date().getMonth() === 0 && new Date().getDate() === 1) continue; // today is the last day
      assert.equal((await (await post('live', 'api/queue.php', { action: 'join', consent })).json()).status, 'closed');
      assert.equal((await (await post('live', 'api/queue.php', { action: 'check', ticket })).json()).status, 'closed');
      assert.equal((await (await post('live', 'api/visit.php', { ...visit, ticket })).json()).error, 'stopped');
      const page = await open('live', '');
      await page.until(`${screen} === 'closed'`);
      assert.match(await page.run(text('main')), heading);
      assert.ok(!(await page.run(`document.getElementById('data').textContent`)).includes('"consent":{'));
      clean(page);
    }
    assert.deepEqual(servers.live.asked(), [], 'vAMSYS wasn’t asked');
  });

  test('a pilot who comes back from the login after Debrief was turned off is told that it has closed', async () => {
    const page = await open('live', '');
    await logIn(page);
    // The switch in the console also empties the queue.
    servers.live.store('status', { ...ON, on: false });
    servers.live.forget('queue');
    servers.live.asked();
    await page.run(`document.querySelector('#yes').click()`);
    await page.until(`${screen} === 'message-stopped'`);
    assert.deepEqual(servers.live.asked().filter(({ path }) => path.startsWith('/api/') || path === '/oauth/token'), [], 'nothing was loaded');
  });

  test('turning Debrief off stops a visit that is still loading', async () => {
    servers.live.plan({ slow: { '/api/v3/pilot/user': 1.2 } });
    const page = await open('live', '');
    await logIn(page);
    await page.run(`document.querySelector('#yes').click()`);
    await page.until(`${screen} === 'loading'`);
    await new Promise((resolve) => setTimeout(resolve, 500));
    servers.live.store('status', { ...ON, on: false });
    await page.until(`${screen} === 'message-stopped'`);
    assert.equal(servers.live.asked().filter(({ path }) => path.endsWith('/pireps')).length, 1, 'the second page wasn’t loaded any more');
  });
});

describe('the queue', () => {
  beforeEach(() => {
    const s = servers.live2;
    s.store('status', ON); s.store('look', LOOK); s.store('queue', { tickets: {} }); s.plan({}); s.asked();
  });

  test('waiting, your turn, login; a reload keeps the place, and leaving gives it back', async () => {
    const s = servers.live2;
    const now = () => Math.floor(Date.now() / 1000);
    const others = (count) => Object.fromEntries(Array.from({ length: count }, (_, i) => [String(i).padStart(40, 'a'), { order: i + 1, first: false, seen: now(), status: 'loading' }]));
    s.store('queue', { last: 50, tickets: { ...others(12), ['b'.repeat(40)]: { order: 20, first: false, seen: now(), status: 'waiting' }, ['c'.repeat(40)]: { order: 21, first: false, seen: now(), status: 'waiting' } } });
    const page = await open('live2', '');
    await page.until(`${screen} === 'consent'`);
    await page.run(press('Agree and continue'));
    await page.until(`${screen} === 'waiting' && ${text('.queue-count')} === '2'`);
    assert.match(await page.run(text('main')), /pilots ahead of you/);
    await page.run('location.reload()');
    await page.until(`document.readyState === 'complete' && ${screen} === 'waiting' && ${text('.queue-count')} === '2'`);
    const { tickets } = s.stored('queue');
    const [mine] = Object.keys(tickets).filter((id) => !/^(a|b|c)|^0/.test(id) || tickets[id].order > 50);
    s.store('queue', { last: 51, tickets: { [mine]: tickets[mine] } });
    await page.until(`${screen} === 'turn'`, 12000);
    assert.equal(await page.run('document.title'), 'Your turn');
    await page.run(press('Log in with vAMSYS'));
    await at(page, '#yes');
    await page.run(`document.querySelector('#yes').click()`);
    await page.until(`${slideId} === 'welcome'`);

    // Closing the page while it waits, or during the turn, tells the server. Leaving for the login doesn't.
    for (const inside of [12, 0]) {
      s.store('queue', { last: 50, tickets: others(12) });
      const closing = await open('live2', '');
      await closing.until(`${screen} === 'consent'`);
      await closing.run(press('Agree and continue'));
      await closing.until(`${screen} === 'waiting'`);
      const held = () => Object.values(s.stored('queue').tickets).find(({ order }) => order > 50);
      if (!inside) {
        s.store('queue', { last: 51, tickets: Object.fromEntries(Object.entries(s.stored('queue').tickets).filter(([, { order }]) => order > 50)) });
        await closing.until(`${screen} === 'turn'`, 12000);
      }
      assert.equal(held().away, undefined);
      await closing.cdp('Page.navigate', { url: 'about:blank' });
      for (let i = 0; i < 40 && !held()?.away; i++) await new Promise((resolve) => setTimeout(resolve, 50));
      assert.ok(held().away >= now() - 5, `${inside}`);
    }

    s.store('queue', { last: 50, tickets: others(12) });
    const second = await open('live2', '');
    await second.until(`${screen} === 'consent'`);
    await second.run(press('Agree and continue'));
    await second.until(`${screen} === 'waiting'`);
    await second.run(press('Leave the queue'));
    await second.until(`${screen} === 'consent' && sessionStorage.length === 0`);
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal(Object.values(s.stored('queue').tickets).filter(({ status }) => status === 'waiting').length, 0);
    cleanOwn(page);
  });

  test('tickets, consent and requests from elsewhere are refused before vAMSYS is asked', async () => {
    const s = servers.live2;
    const consent = await consentOf('live2');
    const good = { code: 'CODE-x', verifier: 'v'.repeat(43), consent, zone: 'UTC' };
    const { ticket } = await (await post('live2', 'api/queue.php', { action: 'join', consent })).json();
    for (const [body, wanted] of [[{ ...good, ticket: 'f'.repeat(40) }, 'expired'], [{ ...good, ticket, consent: '0'.repeat(64) }, 'consent']]) assert.equal((await (await post('live2', 'api/visit.php', body)).json()).error, wanted);
    for (const body of [{}, { ...good }, { ...good, ticket: '../x' }, { ...good, ticket, consent: undefined }, { ...good, ticket, code: 'a\nb' }, { ...good, ticket, verifier: 'short' }, { ...good, ticket, zone: '<script>' }, [1], 'x']) assert.equal((await post('live2', 'api/visit.php', body)).status, 400, JSON.stringify(body));
    for (const headers of [{ Origin: 'https://evil.example' }, { Origin: 'null' }, { Origin: '' }, { 'Sec-Fetch-Site': 'cross-site' }]) for (const path of ['api/visit.php', 'api/queue.php', 'api/staff.php']) assert.equal((await post('live2', path, { ...good, ticket }, headers)).status, 403, path + JSON.stringify(headers));
    assert.equal((await post('live2', 'api/visit.php', { ...good, ticket }, { 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await post('live2', 'api/visit.php', { ...good, ticket, more: 'x'.repeat(9000) })).status, 413);
    for (const path of ['api/visit.php', 'api/queue.php', 'api/staff.php', 'api/setup.php']) assert.equal((await fetch(s.url + path)).status, 405);
    assert.equal((await (await post('live2', 'api/queue.php', { action: 'join', consent: 'x' })).json()).status, 'consent');
    assert.equal((await post('live2', 'api/queue.php', { action: 'join', consent, test: 'a'.repeat(48) })).status, 403);
    assert.equal(s.stored('queue').tickets[ticket].status, 'admitted', 'the real place is still there');
    assert.deepEqual(s.asked(), []);
  });
});
