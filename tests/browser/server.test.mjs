import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, test } from 'node:test';
import { SECRET, clean, get, open, servers, slideId, start, text } from './helpers.mjs';

start('fresh', 'demo', 'closed', 'broken', 'locked', 'open', 'nested');

describe('server', () => {
  test('before the setup there is a friendly page, and the demo works', async () => {
    assert.equal((await get('fresh', '')).status, 503);
    const page = await open('fresh', '');
    assert.match(await page.run(text('h1')), /isn.t set up yet/);
    await page.goto(`${servers.fresh.url}?demo`);
    await page.until(`${text('main')}.includes('Agree and continue')`);
  });
  test('wrong settings are named, but their values never shown', async () => {
    const { status, body } = await get('broken', '');
    assert.equal(status, 503);
    assert.match(body, /va\.website/);
    assert.ok(!body.includes(SECRET));
  });
  test('with real settings, Debrief is closed and the demo is off', async () => {
    const page = await open('closed', '?demo#screen=story');
    await page.until(`${text('h1')}.includes('open yet')`);
    clean(page);
    for (const path of ['api/demo.php?demo&pilot=alex', 'staff/', 'staff/?demo']) assert.equal((await get('closed', path)).status, 404, path);
  });
  test('no page contains a setting that is nobody\'s business', async () => {
    for (const path of ['', '?demo', 'staff/', 'settings/', 'api/demo.php?pilot=alex']) {
      const { body } = await get('closed', path);
      for (const value of [SECRET, '987654321', '424242']) assert.ok(!body.includes(value), `${path} contains ${value}`);
    }
  });
  test('every page sends the security headers', async () => {
    for (const path of ['', 'staff/', 'settings/', 'api/demo.php?pilot=alex', 'api/demo.php?pilot=nobody', 'api/demo.php?pilot[]=x']) {
      const { headers } = await get('demo', path);
      assert.match(headers.get('content-security-policy'), /default-src 'none'; script-src 'self'; style-src 'self'.*frame-ancestors 'none'/, path);
      assert.equal(headers.get('cache-control'), 'no-store');
      assert.equal(headers.get('x-content-type-options'), 'nosniff');
      assert.equal(headers.get('referrer-policy'), 'no-referrer');
      assert.equal(headers.get('x-powered-by'), null);
      assert.equal(headers.get('set-cookie'), null);
    }
    assert.match((await get('demo', 'settings/')).headers.get('content-security-policy'), /connect-src 'none'/);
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
  test('the settings page can be switched off', async () => {
    assert.equal((await get('locked', 'settings/')).status, 404);
  });
});
