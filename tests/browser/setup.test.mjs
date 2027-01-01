import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { SIZES, checkEveryState, clean, get, open, start, tabTo, text } from './helpers.mjs';

start('demo', 'closed');

const CODE = 't4hn 8wqe-6mka r2zc 7pdx9gvl 3sub 5fyj'; // other dashes, spaces and case than in the file
const SECRET = 'TYPED-SECRET-VALUE';
const heading = `([...document.querySelectorAll('[data-heading]')].find((e) => e.offsetParent)?.textContent ?? '')`;
const setup = async (state, options) => {
  const page = await open('demo', `setup/#state=${state}`, options);
  await page.until(`document.querySelector('#app').children.length > 0`);
  return page;
};
const press = (label) => `[...document.querySelectorAll('#app button')].find((b) => b.offsetParent && b.textContent === ${JSON.stringify(label)}).click()`;
const type = async (page, value) => page.cdp('Input.insertText', { text: value });
test('the whole setup works with the keyboard only', async () => {
  const page = await setup('start', { width: 1280, height: 900 });
  const at = (title) => page.until(`${heading} === ${JSON.stringify(title)} && document.activeElement.textContent === ${JSON.stringify(title)}`);
  await at('Set up Debrief');
  await tabTo(page, 'Setup code');
  await type(page, CODE);
  await page.key('Enter');
  await at('Is your server ready?');
  await page.until(`document.querySelectorAll('.check-rows .is-fine').length === 7`);
  await tabTo(page, 'Continue'); await page.key('Enter');
  await at('Connect Debrief to vAMSYS');
  await tabTo(page, 'Continue'); await page.key('Enter');
  assert.equal(await page.run('document.activeElement.labels[0].textContent'), 'Privacy policy link', 'the first wrong field gets the focus');
  assert.match(await page.run(`document.getElementById(document.activeElement.getAttribute('aria-describedby').split(' ').at(-1)).textContent`), /Enter a full address/);
  await type(page, 'https://example.com/privacy');
  assert.equal(await page.run('document.activeElement.hasAttribute("aria-invalid")'), false);
  await tabTo(page, 'Continue'); await page.key('Enter');
  await at('Enter the client ID');
  await tabTo(page, 'Client ID'); await type(page, '42');
  await tabTo(page, 'Continue'); await page.key('Enter');
  await at('Who may manage Debrief?');
  await tabTo(page, 'Log in with vAMSYS'); await page.key('Enter');
  await page.until(`${text('.step-body')}.includes('Your pilot ID is 1001.')`);
  await tabTo(page, 'Add another pilot ID'); await type(page, '1008'); await page.key('Enter');
  assert.deepEqual(await page.run(`[...document.querySelectorAll('.pilot-ids span')].map((e) => e.textContent)`), ['1001', '1008']);
  await page.run(`document.querySelector('[aria-label="Remove 1001"]').focus()`); await page.key('Enter');
  assert.equal(await page.run('document.activeElement.getAttribute("aria-label")'), 'Remove 1008', 'the focus goes to the next entry');
  await page.key('Enter');
  assert.equal(await page.run('document.activeElement.labels[0].textContent'), 'Add another pilot ID', 'and to the field when the list is empty');
  assert.match(await page.run(text('.step-body')), /Without staff, nobody can turn Debrief on/);
  await tabTo(page, 'Continue'); await page.key('Enter');
  await at('Add airport and aircraft names');
  await tabTo(page, 'Client ID'); await type(page, '57');
  await tabTo(page, 'Continue'); await page.key('Enter');
  assert.equal(await page.run('document.activeElement.labels[0].textContent'), 'Secret');
  await type(page, SECRET);
  await tabTo(page, 'Continue'); await page.key('Enter');
  await at('Make it yours');
  await tabTo(page, 'Continue'); await page.key('Enter');
  assert.match(await page.run(text('.step-body')), /Enter the name of your VA/);
  await type(page, 'Example <b>Virtual</b>');
  await tabTo(page, 'Continue'); await page.key('Enter');
  await at('Ready?');
  await page.until(`${text('.step-body')}.includes('All checks passed.')`);
  const everything = await page.run(`document.documentElement.outerHTML + [...document.querySelectorAll('input')].map((i) => i.value).join()`);
  assert.ok(!everything.includes(SECRET), 'the secret is still on the page');
  assert.match(await page.run(text('.entered')), /Saved on 5 January 2027.*Example <b>Virtual<\/b>/s);
  await page.run(press('Back')); await page.run(press('Back'));
  assert.ok(!(await page.run(`document.documentElement.outerHTML + [...document.querySelectorAll('input')].map((i) => i.value).join()`)).includes(SECRET), 'the secret came back with the step');
  await page.run(press('Continue')); await page.until(`${heading} === 'Make it yours'`); await page.run(press('Continue')); await page.until(`${text('.step-body')}.includes('All checks passed.')`);
  await tabTo(page, 'Finish setup'); await page.key('Enter');
  await at('Debrief is set up.');
  assert.deepEqual(await page.run('(async () => [localStorage.length, sessionStorage.length, document.cookie, location.search])()'), [0, 0, '', '']);
  clean(page);
});

test('nothing continues while there is a problem, and the button says so', async () => {
  for (const [state, label] of [['server-problem', 'Continue'], ['summary-failed', 'Finish setup'], ['summary-running', 'Finish setup'], ['code-checking', 'Start setup']]) {
    const page = await setup(state);
    const before = await page.run(heading);
    await page.run(press(label));
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(await page.run(heading), before, state);
    assert.equal(await page.run(`[...document.querySelectorAll('#app button')].find((b) => b.textContent === '${label}').disabled`), false, 'it must stay focusable');
  }
});
test('the help about the address disappears while it would contradict the message', async () => {
  const help = `[...document.querySelectorAll('.is-address .ui-help')].some((e) => e.offsetParent)`;
  assert.equal(await (await setup('connect')).run(help), true);
  assert.equal(await (await setup('connect-warning')).run(help), false);
  assert.equal(await (await setup('connect-error')).run(help), false);
});
test('"Back" on the first step returns to the setup code', async () => {
  const page = await setup('server');
  await page.run(press('Back'));
  assert.equal(await page.run(heading), 'Set up Debrief');
});
test('the neutral colours stay until the setup is done', async () => {
  const primary = `document.documentElement.style.getPropertyValue('--primary')`;
  for (const [state, colour] of [['start', '#24425c'], ['look', '#24425c'], ['summary', '#24425c'], ['done', '#00594f'], ['finished', '#24425c']]) assert.equal(await (await setup(state)).run(primary), colour, state);
});
test('the demo refuses a secret that looks real', async () => {
  const page = await setup('names');
  await page.run("document.querySelector('input[type=password]').focus()");
  await type(page, 'Ab1'.repeat(14));
  assert.equal(await page.run("document.querySelector('input[type=password]').value"), '');
  assert.match(await page.run("document.querySelector('.demo-dialog[open]').textContent"), /looks like a real secret/);
});
test('after the setup, its address shows only that it is finished', async () => {
  for (const path of ['setup/', 'setup/?demo']) {
    const page = await open('closed', path);
    await page.until(`${heading} === 'The setup is finished.'`);
    assert.ok(!(await get('closed', path)).body.includes('setupOpen'));
    clean(page);
  }
});

describe('every state', () => {
  for (const size of SIZES) test(`fits ${size[0]} pixels, also with texts that are 30% longer`, () => checkEveryState('setup/', 40, size));
});
