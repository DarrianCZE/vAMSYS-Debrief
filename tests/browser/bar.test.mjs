// The bars of the browser, such as the one with the time and battery on a phone, have the colour of the page below them.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, get, open, servers, slideId, start } from './helpers.mjs';

start('demo', 'closed');

const PHONE = { width: 390, height: 844 };
/** What browsers look at: older ones at the theme colour, Safari since iOS 26 at the background of the page. */
const ASKED = `[document.querySelector('meta[name="theme-color"]')?.content, ...[document.documentElement, document.body].map((e) => getComputedStyle(e).backgroundColor)].map((c) => { const x = new OffscreenCanvas(1, 1).getContext('2d'); x.fillStyle = c; return x.fillStyle; })`;
/** The colour that is really on the screen in the first row, beside the "Demo" button. */
const seen = async (page) => {
  const shot = (await page.screenshot()).toString('base64');
  return page.run(`(async () => { const image = new Image(); image.src = 'data:image/png;base64,${shot}'; await image.decode();
    const x = new OffscreenCanvas(image.width, image.height).getContext('2d'); x.drawImage(image, 0, 0);
    return '#' + [...x.getImageData(Math.round(image.width * 0.8), 1, 1, 1).data.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join(''); })()`);
};
const matches = async (page, what) => { const colour = await seen(page); assert.deepEqual(await page.run(ASKED), [colour, colour, colour], what); return colour; };
const still = (page) => page.run('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))');

describe('the bars of the browser', () => {
  for (const colours of [0, 3, 5]) {
    test(`follow every slide on a phone, colour pair ${colours}`, async () => {
      const page = await open('demo', `#screen=story&still=1&optional=1&colours=${colours}`, PHONE);
      await page.until(`${slideId} === 'welcome'`);
      const all = new Set();
      for (let i = 0; i < 19; i++) { await still(page); all.add(await matches(page, await page.run(slideId))); await page.key('ArrowRight'); }
      assert.equal(all.size, 3, 'primary, secondary and white');
      clean(page);
    });
  }
  test('follow every other screen for pilots', async () => {
    const page = await open('demo', '#screen=consent', PHONE);
    for (const screen of ['consent', 'waiting', 'turn', 'loading', 'closed-before', 'closed-after', 'message-busy', 'message-no_flights']) {
      await page.goto(`${servers.demo.url}#screen=${screen}`);
      await page.until(`document.querySelector('[data-screen]') !== null`);
      await still(page);
      await matches(page, screen);
    }
  });
  test('follow the console and the setup page', async () => {
    for (const path of ['staff/#state=overview', 'staff/#state=titles', 'staff/#state=version-withdrawn', 'staff/#state=login', 'setup/#state=code', 'setup/']) {
      const page = await open('demo', path, PHONE);
      await page.until(`document.querySelector('#app').children.length > 0`);
      await still(page);
      await matches(page, path);
    }
  });
  test('are grey around the card on a large screen, and change when a phone is turned', async () => {
    const page = await open('demo', '#screen=story&still=1', { width: 1280, height: 800 });
    await page.until(`${slideId} === 'welcome'`);
    assert.equal(await matches(page, 'desktop'), '#e4e7ea');
    await page.resize(390, 844);
    await still(page);
    assert.notEqual(await matches(page, 'made narrow'), '#e4e7ea');
  });
  test('have the VA’s colour before the script runs, and paper stays white', async () => {
    assert.match((await get('closed', '')).body, /<meta name="theme-color" content="#24425c">/);
    const page = await open('demo', '#screen=story&still=1', PHONE);
    await page.until(`${slideId} === 'welcome'`);
    await page.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    assert.deepEqual(await page.run(`[document.documentElement, document.body].map((e) => getComputedStyle(e).backgroundColor)`), ['rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
  });
});
