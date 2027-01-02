// The real setup from the first visit to a working Debrief, with a made-up vAMSYS behind the server.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { open, servers, slideId, start, text } from './helpers.mjs';

start('setup', 'setup2', 'exposed');

const OPS = 'OPS-SECRET-VALUE';
const heading = `([...document.querySelectorAll('[data-heading]')].find((e) => e.offsetParent)?.textContent ?? '')`;
const press = (label, inside = 'body') => `[...document.querySelectorAll(${JSON.stringify(`${inside} button, ${inside} a`)})].find((b) => b.offsetParent && (b.getAttribute('aria-label') ?? b.textContent) === ${JSON.stringify(label)}).click()`;
const fill = (label, value) => `(() => { const e = [...document.querySelectorAll('input, textarea')].find((i) => i.offsetParent && (i.labels?.[0]?.textContent.startsWith(${JSON.stringify(label)}) || i.getAttribute('aria-label') === ${JSON.stringify(label)})); e.focus(); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', { bubbles: true })); })()`;
const post = (server, body, headers = {}) => fetch(`${servers[server].url}api/setup.php`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: servers[server].url.slice(0, -1), ...headers }, body: JSON.stringify(body) }).then(async (r) => [r.status, await r.json()]);
const ACTIONS = [{ action: 'checks' }, { action: 'save', step: 'client', values: { client: '6' } }, { action: 'ticket' }, { action: 'login', code: 'x', verifier: 'v'.repeat(43), ticket: 'x' }, { action: 'login-failed' }, { action: 'secret', client: '1', secret: 'x' },
  { action: 'test-secret', client: '1', secret: 'x' }, { action: 'remove-secret' }, { action: 'logo', area: 'light', picture: '' }, { action: 'finish' }];

describe('the setup', () => {
  test('from an empty folder to the first Debrief', async () => {
    const s = servers.setup;
    const page = await open('setup', '', { width: 1280, height: 900 });
    await page.until(`${heading} === 'Set up Debrief'`);
    const code = s.stored('setup-code').setup_code;
    assert.equal(code.replaceAll('-', '').length, 32);
    assert.ok(!(await page.run('document.documentElement.outerHTML')).includes(code.slice(0, 9)), 'the code is only in its file');
    await page.run(fill('Setup code', 'ABCD-EFGH')); await page.run(press('Start setup'));
    await page.until(`${text('.code-field')}.includes('This code isn’t right')`);
    // An old code is replaced, and the page says so.
    s.store('setup-code', { ...s.stored('setup-code'), until: 1 });
    await page.run(fill('Setup code', code)); await page.run(press('Start setup'));
    await page.until(`${text('.code-field')}.includes('This code has expired.')`);
    const fresh = s.stored('setup-code').setup_code;
    assert.notEqual(fresh, code);
    await page.run(fill('Setup code', ` ${fresh.toLowerCase().replaceAll('-', ' ')} `)); await page.run(press('Start setup'));
    await page.until(`${heading} === 'Is your server ready?' && document.querySelectorAll('.check-rows li').length === 7 && !document.querySelector('.is-waiting')`);
    assert.ok(!(await page.run(text('.check-rows'))).includes('can be opened from the web.'));
    await page.run(press('Continue')); await page.until(`${heading} === 'Connect Debrief to vAMSYS'`);
    assert.equal(await page.run(`document.querySelector('.is-address input').value`), s.url);
    await page.run(fill('Privacy policy link', 'https://example.com/privacy')); await page.run(press('Continue'));
    await page.until(`${heading} === 'Enter the client ID'`);
    await page.run(fill('Client ID', '42')); await page.run(press('Continue'));
    await page.until(`${heading} === 'Who may manage Debrief?'`);

    // What was typed before the login survives it.
    await page.run(fill('Add another pilot ID', '1008')); await page.run(press('Add'));
    await page.run(press('Log in with vAMSYS to add yourself'));
    await page.until(`document.querySelector('#yes') !== null`);
    const before = s.stored('sessions').sessions;
    assert.ok(Object.values(before).every((session) => !s.asked().some((request) => JSON.stringify(request).includes(session.token))), 'the token stays here');
    await page.run(`document.querySelector('#yes').click()`);
    await page.until(`${heading} === 'Who may manage Debrief?' && ${text('.step-body')}.includes('Your pilot ID is 1001.')`);
    assert.deepEqual(s.stored('settings').staff, [1008, 1001]);
    assert.equal(await page.run('location.pathname + location.search'), '/setup/');

    // Coming back later needs the code again, and the progress is still there.
    await page.run(press('Continue')); await page.until(`${heading} === 'Add airport and aircraft names'`);
    await page.cdp('Network.clearBrowserCookies');
    await page.run('location.reload()');
    await page.until(`document.readyState === 'complete' && ${heading} === 'Set up Debrief'`);
    await page.until('!!document.querySelector("textarea")');
    for (let i = 0; i < 60 && !s.stored('setup-code'); i++) await new Promise((resolve) => setTimeout(resolve, 50));
    await page.run(fill('Setup code', s.stored('setup-code').setup_code)); await page.run(press('Start setup'));
    await page.until(`${heading} === 'Add airport and aircraft names'`);

    await page.run(fill('Client ID', '57')); await page.run(fill('Secret', OPS)); await page.run(press('Test'));
    await page.until(`${text('.step-body')}.includes('It works.')`);
    await page.run(press('Continue')); await page.until(`${heading} === 'Make it yours'`);
    assert.ok(!(await page.run(`document.documentElement.outerHTML + [...document.querySelectorAll('input')].map((i) => i.value).join()`)).includes(OPS));
    await page.run(fill('VA name', 'Example Virtual')); await page.run(fill('Primary colour', '#5b1a6e')); await page.run(press('Continue'));
    await page.until(`${heading} === 'Ready?' && ${text('.step-body')}.includes('All checks passed.')`);
    assert.match(await page.run(text('.entered')), /1008, 1001.*Saved on.*Example Virtual.*#5B1A6E/s);
    await page.run(press('Finish setup')); await page.until(`${heading} === 'Debrief is set up.'`);

    // Finished: every address of the setup refuses, and Debrief is off.
    assert.deepEqual([s.stored('setup-code'), s.stored('setup'), Boolean(s.stored('installed'))], [null, null, true]);
    for (const body of [{ action: 'blocked' }, { action: 'code', code }, ...ACTIONS]) assert.equal((await post('setup', body))[0], 403, body.action);
    await page.goto(`${s.url}setup/`); await page.until(`${heading} === 'The setup is finished.'`);
    await page.goto(s.url); await page.until(`document.querySelector('[data-screen=closed]') !== null`);

    // The owner logs in, downloads the names, and looks at their own year with the map.
    await page.goto(`${s.url}staff/`); await page.until(`${heading} === 'Staff console'`);
    await page.run(press('Log in with vAMSYS')); await page.until(`document.querySelector('#yes') !== null`);
    await page.run(`document.querySelector('#yes').click()`); await page.until(`document.querySelector('.c-status')?.textContent === 'Off'`);
    await page.run(press('Download now')); await page.until(`${text('#app')}.includes('You no longer need the secret')`);
    await page.run(press('View my Debrief')); await page.until(`document.querySelector('[data-screen=consent]') !== null`);
    await page.run(press('Agree and continue')); await page.until(`document.querySelector('#yes') !== null`);
    await page.run(`document.querySelector('#yes').click()`); await page.until(`${slideId} === 'welcome'`);
    assert.match(await page.run(text('.stage [aria-live]')) + await page.run('document.body.textContent'), /Slide 1 of 13/, 'all but activities and thanks, which aren’t set up');

    for (const name of ['settings', 'look', 'installed', 'sessions', 'logins', 'queue', 'names', 'consents']) assert.ok(!JSON.stringify(s.stored(name)).includes(OPS), name);
    page.problems.splice(0, page.problems.length, ...page.problems.filter((line) => !/favicon|status of 40[13]/.test(line)));
    assert.deepEqual(page.problems, []);
  });
  test('damaged or emptied settings never open the setup again', async () => {
    const s = servers.setup;
    const good = s.stored('settings');
    for (const change of [() => s.forget('settings'), () => s.store('settings', { va: 5 }), () => s.store('settings', {})]) {
      change();
      assert.equal((await post('setup', { action: 'code', code: 'x' }))[0], 403);
      assert.ok(!(await (await fetch(`${s.url}setup/`)).text()).includes('setupOpen'));
      assert.equal((await fetch(s.url)).status, 503);
      assert.match(await (await fetch(`${s.url}staff/`)).text(), /settings (can’t be read|need a correction)/);
    }
    s.store('settings', good);
    assert.equal((await fetch(s.url)).status, 200);
  });
});

describe('without the code', () => {
  test('if the address points to the wrong folder, the setup notices it and waits', async () => {
    const page = await open('exposed', 'debrief/public/');
    await page.until(`${text('.blocked')}.includes('Your private files can be opened from the web.')`);
    assert.equal(servers.exposed.stored('setup-code'), null);
    await page.run(press('Check again'));
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.match(await page.run(text('.blocked')), /private files/);
    assert.equal(servers.exposed.stored('setup-code'), null);
  });
  test('nothing can be read or saved', async () => {
    const s = servers.setup2;
    for (const body of ACTIONS) for (const token of [undefined, 'x', null]) assert.equal((await post('setup2', { ...body, token }))[0], 401, body.action);
    assert.deepEqual((await post('setup2', { action: 'code', code: 'x' }))[1], { error: 'wrong' });
    for (const headers of [{ Origin: 'https://evil.example' }, { 'Sec-Fetch-Site': 'cross-site' }]) assert.equal((await post('setup2', { action: 'blocked' }, headers))[0], 403);
    assert.equal(s.stored('settings'), null);
    assert.equal(s.stored('setup-code'), null, 'no code before private files were checked');
    assert.deepEqual(s.asked(), []);
  });
  test('no code is written while private files can be opened', async () => {
    const s = servers.setup2;
    const [, { ask, id }] = await post('setup2', { action: 'blocked' });
    assert.ok(ask.every((address) => /^\/var\/probe-visitor-[0-9a-f]{16}\.txt$/.test(address)), ask.join());
    assert.ok(existsSync(join(s.app, ask[0])));
    const { readFileSync } = await import('node:fs');
    assert.deepEqual(await post('setup2', { action: 'blocked-seen', id, text: readFileSync(join(s.app, ask[0]), 'utf8') }), [200, { blocked: 'private' }]);
    assert.ok(!existsSync(join(s.app, ask[0])));
    assert.equal(s.stored('setup-code'), null);
    for (const wrong of [id, 'x', '../../custom/config']) assert.deepEqual((await post('setup2', { action: 'blocked-seen', id: wrong, text: '' }))[1], { blocked: 'private' }, 'an answer nobody asked for');
    assert.equal(s.stored('setup-code'), null);
  });
  test('only the person with the code decides whether private files are closed', async () => {
    const s = servers.setup2;
    const [, { id }] = await post('setup2', { action: 'blocked' });
    assert.deepEqual((await post('setup2', { action: 'blocked-seen', id, text: '' }))[1], { blocked: null });
    assert.equal(s.stored('checks'), null, 'somebody said so, without the code');
    const answer = await fetch(`${s.url}api/setup.php`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: s.url.slice(0, -1) }, body: JSON.stringify({ action: 'code', code: s.stored('setup-code').setup_code }) });
    const { token } = await answer.json();
    const Cookie = answer.headers.get('set-cookie').split(';')[0];
    const rows = async () => (await post('setup2', { action: 'checks', token }, { Cookie }))[1].rows.find(({ name }) => name === 'Private files').kind;
    assert.equal(await rows(), 'problem');
    const [, asked] = await post('setup2', { action: 'blocked', token }, { Cookie });
    assert.deepEqual((await post('setup2', { action: 'blocked-seen', token, id: asked.id, text: '' }, { Cookie }))[1], { blocked: null });
    assert.equal(await rows(), 'fine');
    await post('setup2', { action: 'blocked-seen', id: 'x', text: '' });
    assert.equal(await rows(), 'fine', 'a stranger can’t stop the setup either');
  });
});
