import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clean, open, servers, slideId, start, text } from './helpers.mjs';

start('demo', 'evil');

describe('demo', () => {
  test('from the consent screen to the slides, without storing anything', async () => {
    const page = await open('demo', '');
    await page.until(`${text('main')}.includes('Agree and continue')`);
    assert.match(await page.run(text('main')), /only reads your data and can’t change anything/);
    await page.run(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Agree and continue').click()`);
    await page.until(`document.querySelector('[data-screen=waiting]') !== null`);
    const ahead = [];
    for (let i = 0; i < 6; i++) { ahead.push(await page.run(`parseInt(${text('.queue-count')}, 10)`)); await new Promise((r) => setTimeout(r, 500)); }
    assert.deepEqual(ahead, [...ahead].sort((a, b) => b - a), 'the number never goes up');
    await page.until(`document.querySelector('[data-screen=turn]') !== null`, 16000);
    assert.equal(await page.run('document.title'), 'Your turn');
    await page.run(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Log in with vAMSYS').click()`);
    await page.until(`${slideId} === 'welcome'`);
    assert.notEqual(await page.run('document.title'), 'Your turn');
    assert.deepEqual(await page.run('(async () => [localStorage.length, sessionStorage.length, document.cookie, (await indexedDB.databases()).length])()'), [0, 0, '', 0]);
    clean(page);
  });
  test('"No thanks" loads nothing', async () => {
    const page = await open('demo', '');
    await page.until(`${text('main')}.includes('No thanks')`);
    await page.run(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'No thanks').click()`);
    await page.until(`document.querySelector('[data-screen=message-refused]') !== null`);
    assert.ok(!page.requests.some((url) => url.includes('api/')));
  });
  test('keys: next, back, pause, and the guess', async () => {
    const page = await open('demo', '#screen=story&still=1');
    await page.until(`${slideId} === 'welcome'`);
    await page.key('ArrowRight');
    assert.equal(await page.run(slideId), 'flights');
    await page.key('ArrowLeft');
    assert.equal(await page.run(slideId), 'welcome');
    await page.key('ArrowLeft');
    assert.equal(await page.run(slideId), 'welcome', 'nothing before the first slide');
    const label = `document.querySelector('.pause').getAttribute('aria-label')`;
    assert.equal(await page.run(label), 'Play');
    await page.key(' ');
    assert.equal(await page.run(label), 'Pause');
    await page.key(' ');
    for (let i = 0; i < 5; i++) await page.key('ArrowRight');
    assert.equal(await page.run(slideId), 'guess');
    await page.run(`document.querySelector('.choice').focus()`);
    await page.key('Enter');
    await page.until(`${text('.answer')}.includes('A20N')`);
    await page.until(`${slideId} === 'aircraft'`);
    for (let i = 0; i < 20; i++) await page.key('ArrowRight');
    assert.equal(await page.run(slideId), 'summary', 'nothing after the last slide');
    clean(page);
  });
  test('a wrong guess turns red, but not in an airline with a similar colour', async () => {
    for (const [colours, red] of [[0, true], [3, true], [6, false]]) {
      const page = await open('demo', `#screen=story&slide=6&still=1&colours=${colours}`);
      await page.until(`${slideId} === 'guess'`);
      await page.run(`[...document.querySelectorAll('.choice')].find((b) => b.textContent !== 'A20N').click()`);
      const look = await page.run(`(() => { const all = [...document.querySelectorAll('.choice')], s = (b) => getComputedStyle(b), wrong = s(document.querySelector('.choice.is-chosen')); return [wrong.backgroundColor, wrong.color, wrong.borderTopColor === s(document.querySelector('.slide')).color, all.filter((b) => s(b).backgroundColor === 'rgb(198, 40, 40)').length, all.filter((b) => b.classList.contains('is-right')).length]; })()`);
      if (red) assert.deepEqual(look, ['rgb(198, 40, 40)', 'rgb(255, 255, 255)', true, 1, 1], `colours ${colours}`);
      else assert.deepEqual([look[0], look[2], look[3]], ['rgba(0, 0, 0, 0)', true, 0], `colours ${colours}`);
      clean(page);
    }
  });
  test('all controls can be reached with the Tab key', async () => {
    const page = await open('demo', '#screen=story&slide=15&still=1');
    await page.until(`${slideId} === 'summary'`);
    const seen = new Set();
    for (let i = 0; i < 10; i++) { await page.key('Tab'); seen.add(await page.run(`document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent`)); }
    for (const name of ['Previous slide', 'Play', 'Save and share', 'Join our Discord']) assert.ok(seen.has(name), `${name} is missing: ${[...seen]}`);
  });
  test('tapping, holding and swiping', async () => {
    const page = await open('demo', '#screen=story');
    await page.until(`${slideId} === 'welcome'`);
    const tap = async (x, toX = x, wait = 0) => { await page.mouse('mousePressed', x, 400); if (toX !== x) await page.mouse('mouseMoved', toX, 400); await new Promise((r) => setTimeout(r, wait)); await page.mouse('mouseReleased', toX, 400); };
    await tap(300); assert.equal(await page.run(slideId), 'flights');
    await tap(40); assert.equal(await page.run(slideId), 'welcome');
    await tap(300, 100); assert.equal(await page.run(slideId), 'flights', 'swipe');
    await tap(300, 300, 600); assert.equal(await page.run(slideId), 'flights', 'holding only pauses');
  });
  test('slides move on by themselves, and digits flip only without reduced motion', async () => {
    const page = await open('demo', '#screen=story', { reducedMotion: false });
    await page.until(`${slideId} === 'flights'`, 9000);
    await page.until(`${text('.number')} === '148'`, 2500);
    const still = await open('demo', '#screen=waiting', { reducedMotion: true });
    await still.until(`document.querySelector('[data-screen=waiting]') !== null`);
    assert.equal(await still.run(`document.querySelectorAll('animateMotion').length`), 0);
  });
  test('HTML in the settings is shown as text', async () => {
    const page = await open('evil', '#screen=gallery');
    await page.until(`document.querySelectorAll('.gallery-item').length > 10`);
    assert.match(await page.run(text('.gallery')), /<img src=x onerror=window\.pwned=1>/);
    await page.goto(`${servers.evil.url}#screen=consent`);
    assert.deepEqual(await page.run('[typeof window.pwned, document.querySelectorAll("img").length]'), ['undefined', 0]);
    assert.deepEqual(page.problems, []);
  });
});
