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
/** Shortly after the page has loaded, the colour is a tiny step off for a moment, see browser-bar.js. */
const matches = async (page, what) => {
  for (let i = 0; ; i++) {
    const [colour, asked] = [await seen(page), await page.run(ASKED)];
    if (asked.every((c) => c === colour)) return colour;
    if (i === 30) assert.deepEqual(asked, [colour, colour, colour], what);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
};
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
  test('say their colour again once the page is there, because some browsers keep the one of the page before', async () => {
    const page = await open('demo', '#screen=consent', PHONE);
    await page.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.said = []; addEventListener('load', () => { const look = () => { const now = ${ASKED}; if (document.documentElement.style.getPropertyValue('--browser-bar') && now.join() !== window.said.at(-1)?.join()) window.said.push(now); requestAnimationFrame(look); }; look(); });` });
    for (const path of ['?again#screen=loading', 'staff/?again#state=overview']) {
      await page.goto(`${servers.demo.url}${path}`);
      await page.until('window.said?.length >= 3', 5000);
      const said = await page.run('window.said');
      assert.deepEqual(said.at(-1), said[0], 'in the end, it is the right one again');
      const parts = (colour) => colour.match(/[0-9a-f]{2}/g).map((v) => parseInt(v, 16));
      for (const i of [0, 1, 2]) {
        const steps = parts(said[1][i]).map((v, n) => Math.abs(v - parts(said[0][i])[n]));
        assert.deepEqual(steps, [0, 0, 1], 'a change that nobody can see');
      }
      await page.run('new Promise((r) => setTimeout(r, 1500))');
      assert.equal((await page.run('window.said')).length, 3, 'only once');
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
    const { body } = await get('closed', '');
    assert.match(body, /<meta name="theme-color" content="#24425c">/);
    assert.match(body, /<body bgcolor="#24425c">\n<div class="app"/, 'for Safari, which looks at the background');
    // Without our script, like in the moment before it runs
    const early = await open('closed', '', PHONE);
    await early.cdp('Network.enable'); await early.cdp('Network.setBlockedURLs', { urls: ['*.js'] });
    await early.goto(`${servers.closed.url}?early`);
    assert.equal(await early.run('getComputedStyle(document.body).backgroundColor'), 'rgb(36, 66, 92)');
    // The console and the setup would be all in that colour for a moment.
    assert.match((await get('closed', 'staff/')).body, /<body>\n/);
    const page = await open('demo', '#screen=story&still=1', PHONE);
    await page.until(`${slideId} === 'welcome'`);
    await page.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    assert.deepEqual(await page.run(`[document.documentElement, document.body].map((e) => getComputedStyle(e).backgroundColor)`), ['rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
  });
});
