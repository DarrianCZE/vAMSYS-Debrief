import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, slideId, start, text } from './helpers.mjs';

start('demo', 'fresh');

describe('staff console', () => {
  test('the switch asks first while pilots are waiting, and wrong input is explained', async () => {
    const page = await open('demo', 'staff/', { width: 1280, height: 900 });
    await page.until(`document.querySelector('.c-switch') !== null`);
    const status = text('.c-status');
    await page.run(`document.querySelector('.c-switch').click()`);
    assert.equal(await page.run(status), 'On');
    await page.run(`document.querySelector('.c-switch').click()`);
    assert.deepEqual(await page.run(`[${status}, document.querySelector('dialog').open]`), ['On', true]);
    await page.run(`[...document.querySelectorAll('dialog button')].find((b) => b.textContent === 'Turn off').click()`);
    assert.equal(await page.run(status), 'Off');
    const type = (id, value) => page.run(`(() => { const e = document.getElementById('${id}'); e.value = '${value}'; e.dispatchEvent(new Event('input')); return document.getElementById('${id.slice(6)}-error').textContent; })()`);
    assert.match(await type('field-primary', 'red'), /#00594F/);
    assert.equal(await type('field-primary', '91, 26, 110'), '');
    assert.equal(await page.run(`document.documentElement.style.getPropertyValue('--primary')`), '#5b1a6e');
    clean(page);
  });
});

describe('settings page', () => {
  const fill = (path, value) => `(() => { const e = document.querySelector('[data-path="${path}"]'); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); })()`;
  const openFile = (content) => `(() => { const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(content)}], 'config.php')); const i = document.getElementById('open-file'); i.files = d.files; i.dispatchEvent(new Event('change')); })()`;
  const catchFile = `window.files = []; URL.createObjectURL = (blob) => { blob.text().then((t) => files.push(t)); return 'blob:none'; }; HTMLAnchorElement.prototype.click = () => {};`;
  const download = `[...document.querySelectorAll('button')].find((b) => b.textContent === 'Download config.php').click()`;

  test('fills in, checks and downloads, without any request', async () => {
    const page = await open('fresh', 'settings/', { width: 1280, height: 900 });
    await page.until(`${slideId} === 'welcome'`);
    await page.run(catchFile);
    // The page's own font is loaded when the first text appears. Only count what comes after it.
    await page.until(`performance.getEntriesByType('resource').some((r) => r.name.endsWith('archivo-latin.woff2')) && document.fonts.status === 'loaded'`);
    const requests = page.requests.length;
    assert.equal(await page.run(text('[data-error="va.privacy_url"]')), '', 'no complaint before the first try');
    await page.run(download);
    assert.match(await page.run(text('[data-error="va.privacy_url"]')), /missing/);
    assert.deepEqual(await page.run('files'), []);
    await page.run(fill('va.privacy_url', 'https://example.com/privacy'));
    await page.run(fill('vamsys.pilot_client_id', '42'));
    await page.run(fill('vamsys.redirect_uri', 'https://debrief.example.com/'));
    await page.run(fill('staff', '1001, 1002'));
    await page.run(fill('stats.landing_unit', 'g'));
    await page.run(fill('stats.landing_above_g', '1,01'));
    await page.run(fill('thanks.message', "Danke! <b>L'équipe</b> \\ ?>"));
    await page.until(`${slideId} === 'thanks' && ${text('.message')}.includes('<b>')`);
    await page.run(fill('va.website', 'http://example.com'));
    await page.until(`${text('[data-error="va.website"]')}.includes('https://')`);
    await page.run(fill('va.website', ''));
    await page.run(download);
    await page.until('files.length === 1');
    const [file] = await page.run('files');
    assert.match(file, /'pilot_client_id' {3}=> 42,/);
    assert.match(file, /'staff' => \[1001, 1002\]/);
    assert.match(file, /'landing_unit' {6}=> 'g'/);
    assert.match(file, /'landing_above_g' {3}=> 1\.01,/);
    assert.ok(file.includes("'message' => 'Danke! <b>L\\'équipe</b> \\\\ ?>'"));
    await page.run(openFile(file.replace('1001, 1002', '77')));
    await page.until(`${text('.s-message')}.includes('is open')`);
    assert.equal(await page.run(`document.querySelector('[data-path="staff"]').value`), '77');
    assert.deepEqual(page.requests.slice(requests).filter((url) => !url.startsWith('blob:')), [], 'the page must not load or send anything');
    clean(page);
  });
  test('a file with code is refused, and the form stays as it is', async () => {
    const page = await open('fresh', 'settings/', { width: 1280, height: 900 });
    await page.until(`${slideId} === 'welcome'`);
    await page.run(fill('staff', '5'));
    await page.run(openFile("<?php return ['staff' => [getenv('X')]];"));
    await page.until(`${text('.s-message')}.includes('can’t be opened')`);
    assert.match(await page.run(text('.s-message')), /line 1/);
    assert.equal(await page.run(`document.querySelector('[data-path="staff"]').value`), '5');
  });
  test('slides can be switched off and moved with the keyboard', async () => {
    const page = await open('fresh', 'settings/', { width: 1280, height: 900 });
    await page.until(`${slideId} === 'welcome'`);
    await page.run(catchFile);
    await page.run(`document.querySelector('[aria-label="Move Welcome down"]').focus()`);
    await page.key('Enter');
    assert.equal(await page.run('document.activeElement.getAttribute("aria-label")'), 'Move Welcome down', 'the focus moves along');
    await page.run(`[...document.querySelectorAll('.s-check')].find((l) => l.textContent === 'Distance').querySelector('input').click()`);
    for (const [path, value] of [['va.privacy_url', 'https://example.com/p'], ['vamsys.pilot_client_id', '1'], ['vamsys.redirect_uri', 'https://debrief.example.com/']]) await page.run(fill(path, value));
    await page.run(download);
    await page.until('files.length === 1');
    assert.match((await page.run('files'))[0], /'slides' => \[\n {8}'flights', 'welcome', 'airports'/);
  });
});
