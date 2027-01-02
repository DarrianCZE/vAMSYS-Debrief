import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, test } from 'node:test';
import { SECRET, clean, get, open, servers, slideId, start, text } from './helpers.mjs';

start('fresh', 'demo', 'closed', 'broken', 'open', 'nested', 'secret', 'rooted', 'exposed');

describe('an address inside public/', () => {
  test('leads to the real one, which is in the settings', async () => {
    const { url } = servers.rooted;
    for (const [path, wanted] of [['public/staff/', '/staff/'], ['public/', '/'], ['public/?utm=x', '/']]) {
      const answer = await fetch(url + path, { redirect: 'manual' });
      assert.deepEqual([answer.status, answer.headers.get('location')], [302, wanted], path);
    }
    assert.equal((await fetch(`${url}public/?code=x&state=y`, { redirect: 'manual' })).status, 200, 'a login that comes back is never lost');
    // Before the setup, no other address is known to work.
    assert.equal((await fetch(`${servers.exposed.url}debrief/public/setup/`, { redirect: 'manual' })).status, 200);
  });
});

describe('server', () => {
  test('before the setup there is a friendly page, and the demo works', async () => {
    for (const path of ['', 'staff/']) {
      const page = await open('fresh', path);
      await page.until(`${text('h1')} === 'Set up Debrief'`);
      assert.match(await page.run('location.pathname'), /^\/setup\/$/);
      clean(page);
    }
    const page = await open('fresh', '');
    await page.goto(`${servers.fresh.url}?demo`);
    await page.until(`${text('main')}.includes('Agree and continue')`);
  });
  test('wrong settings are named, but their values never shown', async () => {
    assert.equal((await get('broken', '')).status, 503);
    assert.ok(!(await get('broken', '')).body.includes('privacy_url'), 'pilots see only the closed screen');
    const pilots = await open('broken', '');
    await pilots.until(`${text('h1')}.includes('open yet')`);
    const { status, body } = await get('broken', 'staff/');
    assert.equal(status, 503);
    assert.match(body, /va\.privacy_url/);
    assert.ok(!body.includes(SECRET));
  });
  test('with real settings, Debrief is closed and the demo is off', async () => {
    const page = await open('closed', '?demo#screen=story');
    await page.until(`${text('h1')}.includes('open yet')`);
    clean(page);
    assert.equal((await get('closed', 'api/demo.php?demo&pilot=alex')).status, 404);
    for (const path of ['staff/', 'staff/?demo']) {
      const login = await open('closed', path);
      await login.until(`${text('h1')} === 'Staff console'`);
      assert.match(await login.run(text('button')), /Log in with vAMSYS/);
      clean(login);
    }
  });
  test('no page contains a setting that is nobody\'s business', async () => {
    for (const path of ['', '?demo', 'staff/', 'setup/', 'api/demo.php?pilot=alex']) {
      const { body } = await get('closed', path);
      // The client ID isn't secret: every browser sends it to vAMSYS. It's only on pages with a login.
      for (const value of [SECRET, '987654321', ...(path === 'staff/' ? [] : ['424242'])]) assert.ok(!body.includes(value), `${path} contains ${value}`);
    }
  });
  test('every page sends the security headers', async () => {
    for (const path of ['', 'staff/', 'setup/', 'api/demo.php?pilot=alex', 'api/demo.php?pilot=nobody', 'api/demo.php?pilot[]=x']) {
      const { headers } = await get('demo', path);
      assert.match(headers.get('content-security-policy'), /default-src 'none'; script-src 'self'; style-src 'self'.*frame-ancestors 'none'/, path);
      assert.equal(headers.get('cache-control'), 'no-store');
      assert.equal(headers.get('x-content-type-options'), 'nosniff');
      assert.equal(headers.get('referrer-policy'), 'no-referrer');
      assert.equal(headers.get('x-powered-by'), null);
      assert.equal(headers.get('set-cookie'), null);
    }
  });
  test('private files reveal nothing, even without server rules', async () => {
    const files = readdirSync(servers.open.app, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.php')).map((entry) => relative(servers.open.app, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
      .filter((file) => !file.startsWith('public/'));
    assert.ok(files.length > 30 && files.includes('custom/config.php') && files.includes('var/example.php'));
    for (const file of files) assert.equal((await get('open', file)).body, '', file);
  });
  test('it works in a folder of a website', async () => {
    const page = await open('nested', 'debrief/public/?demo#screen=story');
    await page.until(`${slideId} === 'welcome'`);
    clean(page);
  });
  test('the console of the demo never gets a secret', async () => {
    assert.ok(!(await get('secret', 'staff/')).body.includes(SECRET));
  });
});
