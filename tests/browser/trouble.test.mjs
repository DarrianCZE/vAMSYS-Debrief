// What goes wrong during a visit: nothing may leak, and nobody may keep a place. With a made-up vAMSYS.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, test } from 'node:test';
import { open, servers, start, text } from './helpers.mjs';
import { readSteady } from './server.mjs';

start('trouble');

const YEAR = new Date().getFullYear();
const ON = { on: true, opens: `${YEAR}-01-01`, closes: `${YEAR}-12-31` };
const screen = `(document.querySelector('[data-screen]')?.dataset.screen ?? '')`;
const post = (path, body, more = {}) => fetch(servers.trouble.url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: servers.trouble.url.slice(0, -1) }, body: JSON.stringify(body), ...more });
const files = () => readdirSync(join(servers.trouble.app, 'var')).filter((name) => /\.(php|txt)$/.test(name)).map((name) => join(servers.trouble.app, 'var', name)).filter((file) => statSync(file, { throwIfNoEntry: false })?.isFile()).map((file) => readSteady(file) ?? '').join('\n');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** The tickets of everybody who has a place. */
const places = () => Object.keys(servers.trouble.stored('queue')?.tickets ?? {});
async function until(check, what) {
  for (let i = 0; i < 200; i++) { if (check()) return; await wait(50); }
  assert.fail(what);
}

/** Everything the browser does before a visit, without a browser. */
async function logIn() {
  const data = JSON.parse((await (await fetch(servers.trouble.url)).text()).match(/id="data">(.*?)<\/script>/s)[1]);
  const consent = data.consent.version;
  const { ticket, status } = await (await post('api/queue.php', { action: 'join', consent })).json();
  assert.equal(status, 'admitted');
  const verifier = randomBytes(40).toString('hex');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const permission = await (await fetch(`${data.login.address}?${new URLSearchParams({ redirect_uri: data.login.redirect_uri, state: 's', code_challenge: challenge })}`)).text();
  return { code: permission.match(/code=(CODE-[0-9a-f]+)/)[1], verifier, ticket, consent, zone: 'UTC' };
}

describe('trouble', () => {
  beforeEach(() => {
    const s = servers.trouble;
    rmSync(join(s.app, 'var/queue.php'), { recursive: true, force: true });
    s.store('status', ON); s.store('look', { name: 'Example Virtual', primary: '#00594f', secondary: '#ffc72c', logos: {} }); s.store('queue', { tickets: {} });
    s.store('secret', { client: 57, secret: 'OPS-SECRET-VALUE', saved: '2027-01-01' });
    s.plan({}); s.asked();
  });

  test('an error at any step shows and stores nothing of the login, also not in the log of the host', async () => {
    const s = servers.trouble;
    // An answer that repeats everything it was sent, which a server should never do.
    const echo = 'PILOT-TOKEN REFRESH-TOKEN SURNAME EMAIL@example.com';
    const answers = [[500, JSON.stringify({ message: echo })], [200, `<html>${echo}</html>`, 'text/html'], [200, `{"data": "${echo}`], [200, JSON.stringify({ data: { first_name: [echo], pilot: echo, id: echo } })], [200, JSON.stringify({ data: [[echo], echo, { id: echo, created_at: echo, departure_time: echo, details: echo }], meta: { next_cursor: [echo] } })], [418, echo, 'text/plain']];
    const steps = ['/oauth/token', ...['/user', '/pireps', '/bookings', '/badges', '/activities/registrations', '/rosters/personal', '/activities/101/progress'].map((path) => `/api/v3/pilot${path}`)];
    const endings = new Set();
    for (const step of steps) for (const answer of answers) {
      s.plan({ fail: { [step]: answer } });
      const visit = await logIn();
      const response = await post('api/visit.php', visit);
      const lines = (await response.text()).split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line));
      const end = lines.at(-1);
      assert.ok(end.story || end.error, `${step} ${answer[0]}`);
      endings.add(end.story ? 'story' : end.error);
      for (const [where, content] of Object.entries({ answer: JSON.stringify(lines), files: files(), log: s.log() })) {
        for (const secret of [visit.code, visit.verifier, 'PILOT-TOKEN', 'REFRESH-TOKEN', 'SURNAME', 'EMAIL', ...(where === 'files' ? [] : ['OPS-SECRET-VALUE', visit.ticket])]) assert.ok(!content.includes(secret), `${secret} is in the ${where} after ${step} ${answer[0]}`);
      }
      assert.deepEqual(places(), [], `the place is still taken after ${step} ${answer[0]}`);
    }
    assert.ok(endings.has('story') && endings.has('error'), [...endings].join());
  });

  test('a mistake of our own gives a friendly answer, and the log has only the place of it', async () => {
    const s = servers.trouble;
    const file = join(s.app, 'src/Visit/Loader.php');
    const code = readFileSync(file, 'utf8');
    const visit = await logIn();
    try {
      writeFileSync(file, code.replace(/(public function load\([^{]*\{)/, '$1 throw new \\LogicException("SECRET-IN-MESSAGE");'));
      const answer = await (await post('api/visit.php', visit)).text();
      assert.deepEqual(JSON.parse(answer.trim().split('\n').at(-1)), { error: 'error' });
      assert.match(s.log(), /Debrief: LogicException in Loader\.php:\d+/);
      for (const secret of ['SECRET-IN-MESSAGE', visit.code, visit.verifier, 'PILOT-TOKEN']) assert.ok(!(answer + s.log() + files()).includes(secret), secret);
      assert.deepEqual(places(), []);
    } finally {
      writeFileSync(file, code);
    }
  });

  test('a visit ends when the pilot closes the page, and the place is free', async () => {
    const s = servers.trouble;
    // The server notices a closed page only when it sends something, and the answer to that takes a moment. So no call may be too quick.
    s.plan({ slow: { '/api/v3/pilot/user': 1.5, '/api/v3/pilot/pireps': 1 } });
    const visit = await logIn();
    const close = new AbortController();
    const answer = await post('api/visit.php', visit, { signal: close.signal });
    assert.equal(answer.status, 200);
    assert.equal(Object.values(s.stored('queue').tickets)[0].status, 'loading');
    const asked = [];
    const loading = () => { asked.push(...s.asked().map(({ path }) => path).filter((path) => path.startsWith('/api'))); return asked.some((path) => path.endsWith('/pireps')); };
    await until(loading, 'the flights are never loaded');
    close.abort();
    await until(() => places().length === 0, 'the place is still taken');
    await wait(300);
    loading();
    // What was already on its way is answered, and perhaps one more page, but the visit doesn't go on to the end.
    assert.ok(asked.filter((path) => path.endsWith('/pireps')).length <= 2, asked.join());
    assert.ok(!asked.some((path) => /progress|bookings/.test(path)), asked.join());
  });

  test('if the file of the queue can’t be written, pilots get in without a queue', async () => {
    const s = servers.trouble;
    s.forget('queue');
    mkdirSync(join(s.app, 'var/queue.php')); // a folder in its place
    const visit = await logIn();
    const lines = (await (await post('api/visit.php', visit)).text()).trim().split('\n');
    assert.ok(JSON.parse(lines.at(-1)).story, lines.at(-1).slice(0, 200));
    assert.equal(s.log().split('\n').filter((line) => /queue/i.test(line) && !/^\s*$/.test(line)).filter((line) => line.includes(visit.ticket)).length, 0);
  });

  test('the words for 0, 1, 2 and 100 pilots ahead', async () => {
    const s = servers.trouble;
    const now = Math.floor(Date.now() / 1000) + 20;
    for (const [ahead, count, label] of [[0, 'You’re next', ''], [1, '1', 'pilot ahead of you'], [2, '2', 'pilots ahead of you'], [100, '100', 'pilots ahead of you']]) {
      const ticket = (i, status) => [createHash('sha1').update(`${status}${i}`).digest('hex'), { order: i + (status === 'waiting' ? 100 : 0), first: false, seen: now, status }];
      s.store('queue', { last: 500, tickets: Object.fromEntries([...Array.from({ length: 12 }, (_, i) => ticket(i, 'loading')), ...Array.from({ length: ahead }, (_, i) => ticket(i, 'waiting'))]) });
      const page = await open('trouble', '');
      await page.until(`${screen} === 'consent'`);
      await page.run(`document.querySelector('[data-screen=consent] .button').click()`);
      await page.until(`${screen} === 'waiting' && ${text('.queue-count')} !== ''`);
      assert.deepEqual(await page.run(`[${text('.queue-count')}, ${text('.pattern-text .sub')}]`), [count, label]);
      assert.deepEqual(page.problems, []);
    }
  });

  test('a logo of the VA’s own can’t run scripts when it is opened', async () => {
    const s = servers.trouble;
    mkdirSync(join(s.app, 'custom/theme'), { recursive: true });
    writeFileSync(join(s.app, 'custom/theme/logo-light.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><script>document.documentElement.setAttribute("data-ran", "yes")</script></svg>');
    const logo = await fetch(`${s.url}api/asset.php?logo=light`);
    assert.equal(logo.headers.get('content-type'), 'image/svg+xml');
    assert.match(logo.headers.get('content-security-policy'), /default-src 'none'.*sandbox$/);
    const page = await open('trouble', 'api/asset.php?logo=light');
    assert.deepEqual(await page.run(`[document.documentElement.tagName, document.documentElement.getAttribute('data-ran')]`), ['svg', null]);
  });
});
