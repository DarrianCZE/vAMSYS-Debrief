import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, servers, slideId, start } from './helpers.mjs';

start('demo', 'long');

describe('layout', () => {
  // Text that leaves the screen on the left or right, or is cut off at the bottom without a way to scroll.
  const PROBLEMS = `[...document.querySelectorAll('.stage')].flatMap((stage) => {
    const box = stage.getBoundingClientRect();
    return [...stage.querySelectorAll('h1, h2, p, strong, dd, dt, button:not(.nav), a, .number, .pill-name, .pill-number, .brand, .month-letter')].filter((e) => {
      const r = e.getBoundingClientRect();
      const range = document.createRange(); range.selectNodeContents(e);
      const t = range.getBoundingClientRect();
      return r.width && e.textContent.trim() && !e.closest('.sr-only') && (Math.min(r.left, t.left) < box.left - 1 || Math.max(r.right, t.right) > box.right + 1 || (t.bottom > box.bottom + 1 && !e.closest('.body')));
    }).map((e) => (stage.dataset.slide ?? stage.dataset.screen) + ': ' + e.className + ' ' + e.textContent);
  })`;
  // A single word that continues on the next line, such as "A320ne-o".
  const BROKEN = `[...document.querySelectorAll('.stage :is(h1, h2, dd, strong, .pill-name, .pill-code, .choice, .sign-code)')].filter((e) => {
    if (!e.offsetWidth || /[\\s\\u2010-\\u2015-]/.test(e.textContent.trim())) return false;
    const range = document.createRange(); range.selectNodeContents(e);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1;
  }).map((e) => e.textContent)`;
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1280, 800]]) {
    test(`every slide and screen fits ${width} x ${height}, with long names and texts`, async () => {
      for (const [server, pilot] of [['demo', 'alex'], ['long', 'max'], ['long', 'alex']]) {
        const page = await open(server, `#screen=story&pilot=${pilot}&optional=1&still=1`, { width, height });
        await page.until(`${slideId} === 'welcome'`);
        for (let i = 0; i < 19; i++) {
          assert.deepEqual(await page.run(PROBLEMS), [], `${server} ${pilot}`);
          assert.deepEqual(await page.run(BROKEN), [], `broken words, ${server} ${pilot}`);
          await page.key('ArrowRight');
        }
        for (const screen of ['consent', 'waiting', 'turn', 'loading', 'closed-before', 'message-too_many', 'message-no_flights']) {
          await page.goto(`${servers[server].url}#screen=${screen}`);
          await page.until(`document.querySelector('[data-screen]') !== null`);
          assert.deepEqual(await page.run(PROBLEMS), [], `${server} ${screen}`);
        }
        clean(page);
      }
    });
  }
  test('everything to click has a name, and pictures a description', async () => {
    for (const path of ['#screen=story', '#screen=screens', 'staff/', 'setup/']) {
      const page = await open('demo', path);
      await page.until(`document.querySelectorAll('button').length > 1`);
      assert.deepEqual(await page.run(`[...document.querySelectorAll('button, a, input, select, textarea')].filter((e) => !e.matches('[aria-hidden=true]') && !(e.getAttribute('aria-label') ?? e.textContent).trim() && !e.labels?.length && !e.getAttribute('aria-labelledby')).map((e) => e.outerHTML)`), [], path);
      assert.equal(await page.run(`document.querySelectorAll('img:not([alt])').length`), 0);
      clean(page);
    }
  });
});
