// The "Version" row in demo mode: its states, the band for a withdrawn version, and the dialogs.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, start, tabTo, text } from './helpers.mjs';

start('demo');

const WIDE = { width: 1280, height: 900 };
const show = async (state, options = WIDE) => {
  const page = await open('demo', `staff/#state=${state}`, options);
  await page.until(`document.querySelector('#app').children.length > 0`);
  return page;
};
const press = (label, inside = 'body') => `[...document.querySelectorAll(${JSON.stringify(`${inside} button, ${inside} a`)})].find((b) => b.offsetParent && b.textContent === ${JSON.stringify(label)}).click()`;
const row = `([...document.querySelectorAll('.c-row')].find((e) => e.querySelector('h2')?.textContent === 'Version')?.textContent ?? '')`;
const dialog = text('.ui-dialog[open]');
const title = text('.ui-dialog[open] h2');
const focused = 'document.activeElement.textContent';
/** The heading has the focus first, and can start with the same word as the button. */
const tabToButton = async (page, label) => { await page.key('Tab'); await tabTo(page, label); assert.equal(await page.run('document.activeElement.tagName'), 'BUTTON'); };
const usable = (label) => `[...document.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent === '${label}').getAttribute('aria-disabled') !== 'true'`;

describe('version', () => {
  test('"Check now" keeps the focus, can be used once at a time, and replaces an old result', async () => {
    const page = await show('version-failed');
    assert.match(await page.run(row), /Couldn’t check for updates/);
    await tabTo(page, 'Check now'); await page.key('Enter');
    assert.match(await page.run(row), /Checking for a new version/);
    assert.equal(await page.run(usable('Check now')), false);
    await page.until(`${row}.includes('Up to date, checked today at 14:05.')`);
    assert.deepEqual([await page.run(focused), await page.run(usable('Check now'))], ['Check now', true]);
    for (const state of ['version-off', 'version-dev', 'version-checking']) {
      const other = await show(state);
      const before = await other.run(row);
      assert.equal(await other.run(usable('Check now')), false, state);
      await other.run(press('Check now'));
      assert.equal(await other.run(row), before, state);
      clean(other);
    }
    clean(page);
  });
  test('a whole update with the keyboard, and it can’t be closed while it runs', async () => {
    const page = await show('version-new', { ...WIDE, reducedMotion: false });
    await tabTo(page, 'See what’s new'); await page.key('Enter');
    assert.deepEqual([await page.run(title), await page.run(focused)], ['Install version 1.3.0?', 'Install version 1.3.0?'], 'the focus starts on the heading');
    await page.key('Escape');
    await page.until(`document.querySelector('.ui-dialog') === null`);
    assert.equal(await page.run(focused), 'See what’s new', 'Escape means "Cancel", and the focus returns');
    await page.key('Enter');
    await tabToButton(page, 'Install'); await page.key('Enter');
    assert.equal(await page.run(title), 'Installing version 1.3.0');
    for (let i = 0; i < 4; i++) { await page.key('Escape'); await page.key('Tab'); }
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(await page.run(title), 'Installing version 1.3.0');
    await page.until(`${text('.ui-dialog[open] [role=status]')} === 'Downloading'`);
    assert.deepEqual(await page.run(`[document.querySelector('[aria-current=step]').textContent, document.querySelectorAll('.install-steps .is-done').length]`), ['Downloading', 1]);
    await page.until(`${title} === 'Version 1.3.0 is installed.'`, 15000);
    assert.equal(await page.run(focused), 'Version 1.3.0 is installed.');
    await page.key('Escape');
    await page.until(`document.querySelector('.ui-dialog') === null`);
    assert.match(await page.run(row), /Version 1\.3\.0\. Up to date/);
    assert.equal(await page.run(focused), 'Check now', '"See what’s new" is gone, so the focus needs another place');
    clean(page);
  });
  test('warnings are shown, and nothing starts while Debrief is on or PHP is too old', async () => {
    const warnings = await show('update-warnings');
    assert.match(await warnings.run(dialog), /privacy policy needs a change first:.*After installing, you need to do something:/s);
    for (const [state, label, why] of [['update-on', 'Install', /Turn Debrief off first\./], ['update-back-on', 'Go back', /Turn Debrief off first\./], ['update-php', 'Install', /Needs PHP 8\.4\. Your server has 8\.3/]]) {
      const page = await show(state);
      const before = await page.run(title);
      assert.match(await page.run(dialog), why, state);
      assert.ok(!(await page.run(dialog)).includes('stays off afterwards'), state);
      await tabToButton(page, label); await page.key('Enter'); // it can be reached, but not used
      assert.equal(await page.run(title), before, state);
      clean(page);
    }
    clean(warnings);
  });
  test('a withdrawn version is the first thing on every page, and is announced once', async () => {
    const page = await show('version-withdrawn');
    const first = `document.querySelector('#app button, #app h1, #app p').closest('.c-band') !== null`;
    assert.deepEqual(await page.run(`[${first}, document.querySelector('.c-band').getAttribute('role'), document.querySelectorAll('#app [role=alert]').length]`), [true, 'alert', 1]);
    await page.run(press('Texts'));
    await page.until(`document.querySelector('.is-section') !== null`);
    assert.deepEqual(await page.run(`[${first}, document.querySelector('.c-band').getAttribute('role')]`), [true, null]);
    await page.run(press('Go back to 1.2.4', '.c-band'));
    assert.equal(await page.run(title), 'Go back to version 1.2.4?');
    await page.run(press('Go back', '.ui-dialog'));
    await page.until(`${title} === 'Version 1.2.4 is installed.'`, 15000);
    assert.equal(await page.run(`document.querySelector('.c-band')`), null, 'the band goes as soon as it is no longer true');
    await page.run(press('Close', '.ui-dialog'));
    await page.until(`document.querySelector('.ui-dialog') === null`);
    assert.equal(await page.run(focused), 'Texts');
    const none = await show('version-withdrawn-none');
    assert.match(await none.run(text('.c-band')), /no earlier version is safe/);
    assert.equal(await none.run(`document.querySelectorAll('.c-band button').length`), 0);
    for (const one of [page, none]) clean(one);
  });
  test('an interrupted update has to be continued or undone', async () => {
    const page = await show('update-interrupted');
    for (let i = 0; i < 3; i++) { await page.key('Escape'); await page.key('Tab'); }
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(await page.run(title), 'The last update was interrupted.');
    await page.run(press('Continue', '.ui-dialog'));
    assert.equal(await page.run(`document.querySelectorAll('.install-steps .is-done').length`), 3, 'it goes on where it stopped');
    await page.until(`${title} === 'Version 1.3.0 is installed.'`, 15000);
    const undo = await show('update-interrupted');
    await undo.run(press('Undo', '.ui-dialog'));
    await undo.until(`${title} === 'That didn’t work, so version 1.2.3 is back.'`);
    await undo.key('Escape');
    await undo.until(`document.querySelector('.ui-dialog') === null`);
    const hand = await show('update-readonly');
    await hand.run(press('Show me how', '.ui-dialog'));
    assert.match(await hand.run(dialog), /by hand.*Never delete the folders “custom” and “var”/s);
    for (const one of [page, undo, hand]) clean(one);
  });
  test('release notes and file names are only text, and can be scrolled with the keyboard', async () => {
    const page = await show('update-long');
    await page.run(`import('/assets/js/version.js').then(({ createVersion }) => {
      const latest = { version: '9.9.9', notes: '# <img src=x onerror=window.pwned=1>\\n- <script>window.pwned=1</script> [link](javascript:alert(1))\\n\\n<b>bold</b>', privacy: '<i>x</i>' };
      createVersion({ server: {}, data: { version: { installed: '1.0.0', state: 'new', latest } }, onClosed() {} }).askFirst(latest); })`);
    assert.equal(await page.run(`document.querySelectorAll('.ui-dialog :is(img, script, b, i, a)').length`), 0);
    assert.match(await page.run(`[...document.querySelectorAll('.ui-dialog')].at(-1).textContent`), /<img src=x.*<script>.*<b>bold<\/b>.*<i>x<\/i>/s);
    assert.equal(await page.run('window.pwned ?? null'), null);
    const files = await show('update-files', { width: 390, height: 844 });
    assert.deepEqual(await files.run(`(() => { const e = document.querySelector('.scroll-box'); return [e.tabIndex, e.scrollHeight > e.clientHeight, e.querySelectorAll('li').length]; })()`), [0, true, 20]);
    clean(files);
  });
  test('turning on a withdrawn version asks first, and a fixed version is better than going back', async () => {
    const page = await show('version-withdrawn-fixed');
    assert.match(await page.run(text('.c-band')), /Version 1\.3\.0 was withdrawn\. Please install version 1\.3\.1\./);
    await page.run(`document.querySelector('.c-switch').click()`);
    assert.match(await page.run(dialog), /Turn Debrief on anyway\?.*Please install version 1\.3\.1\.CancelTurn on/s);
    await page.key('Escape');
    await page.until(`document.querySelector('.ui-dialog') === null`);
    assert.equal(await page.run(text('.c-status')), 'Off');
    await page.run(`document.querySelector('.c-switch').click()`);
    await page.run(press('Turn on', '.ui-dialog'));
    await page.until(`${text('.c-status')} === 'On'`);
    await page.run(press('See what’s new', '.c-band'));
    assert.equal(await page.run(title), 'Install version 1.3.1?');
    clean(page);
  });
});
