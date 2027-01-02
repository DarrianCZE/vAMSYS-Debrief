import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, servers, slideId, start } from './helpers.mjs';

start('demo', 'long', 'closed', 'everything');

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
  // Nobody may have to find out by scrolling that they can say no.
  for (const [width, height] of [[390, 844], [390, 660], [360, 640], [320, 568], [320, 460], [844, 390], [667, 331], [1280, 800], [1280, 600]]) {
    test(`both answers to the consent are always seen, ${width} x ${height}`, async () => {
      for (const server of ['demo', 'everything', 'long']) {
        const page = await open(server, '#screen=consent', { width, height });
        await page.until(`document.querySelector('[data-screen=consent] .button') !== null`);
        await page.run('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
        const seen = await page.run(`(() => {
          const stage = document.querySelector('.stage').getBoundingClientRect(), text = document.querySelector('.consent'), area = text.getBoundingClientRect();
          const buttons = [...document.querySelectorAll('.actions .button')].map((b) => b.getBoundingClientRect());
          const scrolls = text.scrollHeight > text.clientHeight + 1;
          text.scrollTop = 1e6;
          const last = text.lastElementChild.getBoundingClientRect();
          return { buttons: buttons.length, hidden: buttons.filter((r) => r.top < stage.top || r.bottom > stage.bottom - 4 || r.height < 47).length, room: area.height, covered: area.bottom > Math.min(...buttons.map((r) => r.top)) + 1,
            end: last.bottom <= area.bottom + 1, scrolls, focusable: text.tabIndex === 0, name: text.getAttribute('aria-label') };
        })()`);
        assert.deepEqual([seen.buttons, seen.hidden, seen.covered, seen.end], [2, 0, false, true], `${server} ${JSON.stringify(seen)}`);
        assert.ok(seen.room >= 90, `${server}: only ${seen.room} px for the text`);
        // Who uses a keyboard can scroll the text, and hears what it is.
        assert.equal(seen.focusable, seen.scrolls, server);
        if (seen.scrolls) assert.ok(seen.name, server);
        if (width === 390 && height === 844 && server !== 'long') assert.equal(seen.scrolls, false, `${server}: on a normal phone, the whole text is seen at once`);
        clean(page);
      }
    });
  }
  test('big numbers fit, whichever digits they have', async () => {
    const page = await open('demo', '#screen=story&still=1', { width: 390, height: 844 });
    await page.until(`${slideId} === 'welcome'`);
    const wide = await page.run(`(async () => {
      const { bigNumber } = await import('/assets/js/shapes.js');
      const host = document.querySelector('.slide .body');
      const out = [];
      for (const [max, space] of [[168, 342], [168, 290], [130, 342], [112, 342], [104, 342], [104, 190], [220, 342]]) {
        for (const text of ['1', '11', '77', '111', '148', '888', '\u2212111', '\u2212104', '\u2212444', '1,111', '4,444', '11,214', '11,111', '65,432', '88,888', '111,111', '444,444', '1,111,111', '4,444,444']) {
          const element = bigNumber(text, max, space);
          host.replaceChildren(element);
          const range = document.createRange(); range.selectNodeContents(element);
          const width = range.getBoundingClientRect().width;
          if (width > space + 1) out.push(text + ' is ' + Math.round(width) + ' wide, with room for ' + space);
        }
      }
      return out;
    })()`);
    assert.deepEqual(wide, []);
  });
  test('headings that get the focus for screen readers show no frame, and controls still do', async () => {
    const frame = `(() => { const s = getComputedStyle(document.activeElement); return [document.activeElement.tagName, s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0, s.boxShadow !== 'none']; })()`;
    for (const [server, path] of [['closed', ''], ['demo', 'staff/#state=login'], ['demo', 'staff/#state=titles'], ['demo', 'setup/#state=code'], ['demo', '#screen=panel']]) {
      const page = await open(server, path, { width: 390, height: 844 });
      const headings = `[...document.querySelectorAll('[tabindex="-1"]')].filter((e) => e.offsetParent && e.matches('h1, h2, p'))`;
      await page.until(`${headings}.length > 0`);
      // Like Safari, which shows the frame although nobody used a key: here, one key first.
      await page.key('Shift');
      await page.run(`${headings}.at(-1).focus()`);
      assert.deepEqual(await page.run(frame), [await page.run('document.activeElement.tagName'), false, false], path);
      assert.match(await page.run('document.activeElement.tagName'), /^(H1|H2|P)$/);
    }
    const page = await open('demo', '#screen=consent', { width: 390, height: 844 });
    await page.until(`document.querySelector('[data-screen=consent]') !== null`);
    await page.key('Tab');
    assert.deepEqual((await page.run(frame)).slice(1), [true, true]);
  });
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
