// A real update in the browser: a release installed by hand, a made-up GitHub, and throwaway keys.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, test } from 'node:test';
import { get, open, servers, start, tabTo, text } from './helpers.mjs';

start('update', 'broken_update', 'disturbed_update', 'release');

const press = (label, inside = 'body') => `[...document.querySelectorAll(${JSON.stringify(`${inside} button, ${inside} a`)})].find((b) => b.offsetParent && b.textContent === ${JSON.stringify(label)}).click()`;
const row = `([...document.querySelectorAll('.c-row')].find((e) => e.querySelector('h2')?.textContent === 'Version')?.textContent ?? '')`;
const title = text('.ui-dialog[open] h2');
const LOOK = { name: 'Example Virtual', primary: '#00594f', secondary: '#ffc72c', logos: {}, from_the_future: 3 };
const active = (server) => readFileSync(join(servers[server].app, 'app/active.php'), 'utf8').match(/\d+\.\d+\.\d+/)[0];
const act = (body) => `fetch('../api/staff.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}) }).then(async (r) => [r.status, await r.json()])`;
const token = `JSON.parse(document.getElementById('data').textContent).token`;
/** Only problems that aren't a page which is meant to be missing. */
const own = (page) => assert.deepEqual(page.problems.filter((line) => !/favicon|status of 40[0134]|status of 50[03]/.test(line)), []);

async function inside(server) {
  const s = servers[server];
  s.store('look', LOOK); s.store('status', { on: false }); s.store('settings', { app: { title: 'My {year}' } });
  const page = await open(server, 'staff/', { width: 1280, height: 900 });
  await page.until(`document.querySelector('.is-login') !== null`);
  await page.run(press('Log in with vAMSYS'));
  await page.until(`document.querySelector('#yes') !== null`);
  await page.run(`document.querySelector('#yes').click()`);
  await page.until(`document.querySelector('.c-status') !== null`);
  return page;
}
const requests = (server) => { const file = join(servers[server].shop, 'requests.txt'); return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []; };

describe('updates', () => {
  test('a release works in any folder, and its private files reveal nothing, even without server rules', async () => {
    const { app } = servers.release;
    const files = readdirSync(app, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith('.php'))
      .map((entry) => relative(app, join(entry.parentPath, entry.name)).replaceAll('\\', '/')).filter((file) => !file.startsWith('public/') || file === 'public/start.php');
    assert.ok(files.length > 70 && ['app/active.php', 'app/0.9.0/files.php', 'app/0.9.0/pages/staff.php', 'bin/names.php'].every((file) => files.includes(file)));
    for (const file of files) assert.equal((await get('release', file)).body, '', file);
    for (const path of ['#screen=story&logo=1', 'staff/', 'setup/']) {
      const page = await open('release', `public/${path}`);
      await page.until(`document.querySelectorAll('button').length > 1`);
      await new Promise((resolve) => setTimeout(resolve, 200));
      assert.ok(page.requests.some((url) => url.includes('/public/assets/0.9.0/')));
      own(page); assert.deepEqual(page.problems, []);
    }
  });
  test('a release installed by hand finds, installs and runs the next version', async () => {
    const s = servers.update;
    for (const path of ['', 'setup/', 'api/asset.php?logo=light']) await get('update', path);
    assert.deepEqual(requests('update'), [], 'a visit never asks GitHub');
    s.publish('0.10.0', (source) => writeFileSync(join(source, 'lang/en.php'), readFileSync(join(source, 'lang/en.php'), 'utf8') + '\n// changed'));
    s.list(['0.9.0', '0.10.0']);
    const page = await inside('update');
    await page.until(`${row}.includes('Version 0.10.0 is available. You have 0.9.0.')`);
    assert.deepEqual(requests('update').map(({ path }) => path.replace(/^.*\/(storage|download)\//, '$1/').replace(/^\/repos.*\//, '')), ['releases', 'download/v0.10.0/release.json', 'storage/v0.10.0/release.json', 'download/v0.10.0/release.json.sig', 'storage/v0.10.0/release.json.sig']);
    assert.ok(requests('update').every(({ agent }) => agent === 'Debrief/0.9.0'));
    assert.match(await page.run(`document.querySelector('script[type=module]').src`), /\/assets\/0\.9\.0\/js\/console-live\.js$/);
    // Not while Debrief is on, not without a confirmation, and not another version
    const secret = await page.run(token);
    assert.equal((await page.run(act({ action: 'update', version: '0.10.0', token: secret })))[0], 400);
    assert.deepEqual((await page.run(act({ action: 'update', version: '0.9.5', confirmed: true, token: secret })))[1], { error: 'changed' });
    s.store('status', { on: true });
    assert.deepEqual((await page.run(act({ action: 'update', version: '0.10.0', confirmed: true, token: secret })))[1], { error: 'on' });
    s.store('status', { on: false });
    for (const action of ['check-version', 'update', 'update-step', 'update-undo']) assert.equal((await page.run(act({ action, version: '0.10.0', confirmed: true })))[0], 401, action);
    assert.equal((await get('update', 'api/health.php')).status, 404, 'only while an update is tested');

    await page.run(press('See what’s new'));
    assert.match(await page.run(text('.ui-dialog[open]')), /Notes of 0\.10\.0/);
    await page.key('Tab'); await tabTo(page, 'Install'); await page.key('Enter');
    await page.until(`${title} === 'Version 0.10.0 is installed.'`, 30000);
    assert.equal(active('update'), '0.10.0');
    assert.deepEqual([s.stored('look'), s.stored('settings').app], [{ ...LOOK }, { title: 'My {year}' }], 'the settings are the same');
    await page.run(press('Close', '.ui-dialog'));
    await page.until(`document.querySelector('script[type=module]')?.src.includes('/assets/0.10.0/') && ${row}.includes('Version 0.10.0. Up to date')`);
    assert.deepEqual(readdirSync(join(s.app, 'app')).sort(), ['0.10.0', '0.9.0', 'active.php']);
    assert.ok(!existsSync(join(s.app, 'var/update.php')) && !existsSync(join(s.app, 'var/update.zip')));
    assert.match((await get('update', '')).body, /assets\/0\.10\.0\/js\/start\.js/, 'pilots get the new version, too');
    // And back, because it was withdrawn
    s.list(['0.9.0']);
    await page.run(press('Check now'));
    await page.until(`${text('.c-band')}.includes('Version 0.10.0 was withdrawn. Please go back to version 0.9.0.')`);
    await page.run(press('Go back to 0.9.0', '.c-band')); await page.run(press('Go back', '.ui-dialog'));
    await page.until(`${title} === 'Version 0.9.0 is installed.'`, 30000);
    assert.deepEqual([active('update'), s.stored('look').from_the_future], ['0.9.0', 3]);
    await page.run(press('Close', '.ui-dialog'));
    await page.until(`document.querySelector('script[type=module]')?.src.includes('/assets/0.9.0/') && document.querySelector('.c-band') === null`);
    own(page);
  });
  test('somebody without a login can’t stop an update', async () => {
    const s = servers.disturbed_update;
    s.publish('0.9.1');
    s.list(['0.9.0', '0.9.1']);
    const page = await inside('disturbed_update');
    await page.until(`${row}.includes('Version 0.9.1 is available')`);
    const secret = await page.run(token);
    const ask = async (body, query = '') => (await page.run(act({ token: secret, ...body }).replace('staff.php', `staff.php${query}`)))[1];
    const look = async () => { const { id } = await ask({ action: 'private-files' }); assert.equal((await ask({ action: 'private-files-seen', id, text: '' })).result, 'fine'); };
    // The public address says when an update is being tested, so a stranger knows the right moment.
    const stranger = async () => {
      assert.equal((await get('disturbed_update', 'api/health.php')).status, 200);
      for (const query of ['', '?previous']) await (await fetch(`${s.url}api/staff.php${query}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: s.url.slice(0, -1) }, body: JSON.stringify({ action: 'private-files-seen', id: 'x', text: '' }) })).text();
    };
    await look();
    assert.deepEqual(await ask({ action: 'update', version: '0.9.1', confirmed: true }), { ok: true });
    let answer = {};
    for (let i = 0; i < 20 && !answer.result; i++) {
      const testing = answer.step === 4;
      if (testing) { await look(); await stranger(); }
      answer = await ask({ action: 'update-step', works: testing ? true : null }, testing ? '?previous' : '');
    }
    assert.deepEqual([answer.result, answer.reason, active('disturbed_update')], ['installed', undefined, '0.9.1']);
  });
  test('a new version that doesn’t start is taken back, and an interrupted update can be continued', async () => {
    const s = servers.broken_update;
    s.publish('0.9.1', (source) => writeFileSync(join(source, 'src/Web/App.php'), '<?php this is broken'));
    s.list(['0.9.0', '0.9.1']);
    const page = await inside('broken_update');
    await page.until(`${row}.includes('Version 0.9.1 is available')`);
    await page.run(press('See what’s new')); await page.run(press('Install', '.ui-dialog'));
    await page.until(`document.querySelector('[aria-current=step]')?.textContent === 'Testing'`, 20000);
    assert.equal(active('broken_update'), '0.9.1');
    assert.equal((await get('broken_update', 'staff/')).status, 500, 'it really is broken');
    await page.until(`${title} === 'That didn’t work, so version 0.9.0 is back.'`, 30000);
    assert.match(await page.run(text('.ui-dialog[open]')), /Your settings are unchanged\. The new version didn’t start\./);
    assert.deepEqual([active('broken_update'), readdirSync(join(s.app, 'app')).sort()], ['0.9.0', ['0.9.0', 'active.php']]);
    await page.run(press('Close', '.ui-dialog'));
    // The page is closed in the middle of the next update.
    const secret = await page.run(token);
    assert.deepEqual((await page.run(act({ action: 'update', version: '0.9.1', confirmed: true, token: secret })))[1], { ok: true });
    assert.deepEqual((await page.run(act({ action: 'update-step', token: secret })))[1], { step: 1 });
    await page.goto(`${s.url}staff/`);
    await page.until(`${title} === 'The last update was interrupted.'`);
    assert.match((await page.run(act({ action: 'turn', on: true, token: await page.run(token) })))[1].problem, /Finish or undo the update first/);
    await page.run(press('Undo', '.ui-dialog'));
    await page.until(`${title} === 'That didn’t work, so version 0.9.0 is back.'`, 15000);
    assert.deepEqual([active('broken_update'), existsSync(join(s.app, 'var/update.php'))], ['0.9.0', false]);
    own(page);
  });
});
