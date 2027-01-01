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
    for (let i = 0; i < 4; i++) await page.key('ArrowRight');
    assert.equal(await page.run(slideId), 'guess');
    await page.run(`document.querySelector('.choice').focus()`);
    await page.key('Enter');
    await page.until(`${text('.answer')}.includes('A320neo')`);
    await page.until(`${slideId} === 'aircraft'`);
    for (let i = 0; i < 20; i++) await page.key('ArrowRight');
    assert.equal(await page.run(slideId), 'summary', 'nothing after the last slide');
    clean(page);
  });
  test('all controls can be reached with the Tab key', async () => {
    const page = await open('demo', '#screen=story&slide=14&still=1');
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
  test('the picture to share is drawn in the browser', async () => {
    const page = await open('demo', '#screen=story&slide=14&still=1');
    await page.until(`${slideId} === 'summary'`);
    await page.run(`window.made = []; URL.createObjectURL = (blob) => { made.push([blob.type, blob.size]); return 'blob:none'; }; HTMLAnchorElement.prototype.click = function () { made.push(this.download); };`);
    await page.run(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Save and share').click()`);
    await page.until(`${text('.share-status')}.includes('saved')`);
    const [[type, size], name] = await page.run('made');
    assert.equal(type, 'image/png');
    assert.ok(size > 20000, `only ${size} bytes`);
    assert.match(name, /^debrief-\d{4}\.png$/);
  });
});
