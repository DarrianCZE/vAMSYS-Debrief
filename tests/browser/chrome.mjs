// Drives an installed Chrome or Edge over the DevTools protocol, so no packages are needed.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  process.env.DEBRIEF_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
];
/**
 * The check whether private files can be opened tries exactly this address, and "not found" is the good answer.
 * The web server inside PHP 8.3 says so. The one in newer versions answers with index.php, and the browser notes nothing.
 */
const isPrivate = ({ text, url = '' }) => /status of 40[34] /.test(text) && /\/var\/probe-(visitor-)?[0-9a-f]{16}\.txt$/.test(url);
export const findBrowser = () => CANDIDATES.find((file) => file && existsSync(file));

export async function launch() {
  const profile = mkdtempSync(join(tmpdir(), 'debrief-test-'));
  const child = spawn(findBrowser(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--hide-scrollbars', 'about:blank']);
  const address = await new Promise((resolve, reject) => {
    let output = '';
    child.stderr.on('data', (chunk) => {
      output += chunk;
      const match = output.match(/ws:\/\/\S+/);
      if (match) resolve(match[0]);
    });
    child.on('exit', () => reject(new Error('The browser did not start.')));
  });
  const socket = new WebSocket(address);
  await new Promise((resolve) => { socket.onopen = resolve; });
  let id = 0;
  const waiting = new Map();
  const listeners = new Set();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = waiting.get(message.id);
      waiting.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
    } else listeners.forEach((listener) => listener(message));
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });

  return {
    async page({ width = 390, height = 844, reducedMotion = true, scale = 1, mobile = false } = {}) {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const cdp = (method, params) => send(method, params, sessionId);
      const problems = [];
      const requests = [];
      listeners.add((message) => {
        if (message.sessionId !== sessionId) return;
        const { method, params } = message;
        if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
        if (method === 'Log.entryAdded' && params.entry.level === 'error' && !isPrivate(params.entry)) problems.push(`${params.entry.text} ${params.entry.url ?? ''}`);
        if (method === 'Network.requestWillBeSent') requests.push(params.request.url);
      });
      await Promise.all(['Page', 'Runtime', 'Log', 'Network'].map((domain) => cdp(`${domain}.enable`)));
      const resize = (w, hgt) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: hgt, deviceScaleFactor: scale, mobile });
      await resize(width, height);
      await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }] });
      const run = async (expression) => {
        const { result, exceptionDetails } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
      };
      const until = async (expression, timeout = 8000) => {
        const end = Date.now() + timeout;
        while (Date.now() < end) {
          // While a login moves on to the next page, there is nobody to answer. Ask the new page, until the time is up.
          if (await run(expression).catch((error) => { if (!/Inspected target navigated/.test(error.message)) throw error; })) return;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        throw new Error(`Timed out: ${expression}`);
      };
      return {
        cdp, run, until, resize, problems, requests,
        async goto(url) {
          // A change after the # alone would not load the page again.
          await cdp('Page.navigate', { url: 'about:blank' });
          await until('location.href === "about:blank"');
          await cdp('Page.navigate', { url });
          await until('location.href !== "about:blank" && document.readyState === "complete"');
          await run('document.fonts.ready.then(() => true)');
        },
        async key(key) {
          const code = { ' ': 32, Tab: 9, Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key];
          const text = { ' ': ' ', Enter: '\r' }[key];
          await cdp('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: code, text });
          await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: code });
        },
        async mouse(type, x, y) {
          await cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
        },
        async screenshot(full = false) {
          const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
          return Buffer.from(data, 'base64');
        },
      };
    },
    async close() {
      const gone = new Promise((resolve) => child.on('exit', resolve));
      await send('Browser.close').catch(() => child.kill());
      await gone;
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system cleans its own temporary folder */ }
    },
  };
}
