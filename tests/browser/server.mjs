// Runs a copy of Debrief on PHP's own web server, so the tests never touch custom/ or var/.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const freePort = () => new Promise((resolve) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

/** PHP's extension for pictures is often installed, but not switched on. */
export const GD = [[], ['-d', 'extension=gd']].find((args) => {
  try { return execFileSync('php', [...args, '-r', 'echo function_exists("imagepng") ? "yes" : "no";'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString() === 'yes'; } catch { return false; }
}) ?? null;
/** Starts PHP's own web server and waits until it answers. */
async function runPhp(args, env = {}, path = '') {
  const port = await freePort();
  // Errors are switched on here, so a page that would reveal something is noticed.
  const child = spawn('php', [...(GD ?? []), '-d', 'display_errors=1', '-d', 'html_errors=0', '-S', `127.0.0.1:${port}`, ...args], { stdio: 'ignore', env: { ...process.env, ...env } });
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 100; i++) {
    try { await fetch(url + path, { redirect: 'manual' }); break; } catch { await new Promise((resolve) => setTimeout(resolve, 50)); }
  }
  return { url, stop: () => new Promise((resolve) => { child.on('exit', resolve); child.kill(); }) };
}
/**
 * The address of vAMSYS is fixed in the code and is no setting. So the tests change it in their own
 * copy, together with the rule that addresses start with https://.
 */
const CHANGES = (fake) => [
  ['src/Vamsys/Address.php', "'https://vamsys.io'", `'${fake.replace(/\/$/, '')}'`], ['src/Vamsys/Address.php', 'CURLPROTO_HTTPS', 'CURLPROTO_HTTP'],
  ['src/Config/Config.php', "SECURE = 'https://'", "SECURE = 'http'"], ['public/assets/js/ui.js', "value.startsWith('https://')", "value.startsWith('http')"],
];

/**
 * @param config the PHP code of custom/config.php, a function that gets the address and returns it, or null for none
 * @param fake also starts a made-up vAMSYS. "plan" then changes how it behaves
 * @param webRoot the folder the address points to: public, the whole folder (''), or its parent ('..')
 */
export async function serve({ config = null, webRoot = 'public', files = {}, fake = false } = {}) {
  const parent = mkdtempSync(join(tmpdir(), 'debrief-app-'));
  const app = join(parent, 'debrief');
  for (const folder of ['public', 'src', 'slides', 'lang', 'bin']) cpSync(join(ROOT, folder), join(app, folder), { recursive: true });
  for (const folder of ['custom', 'var']) mkdirSync(join(app, folder));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(join(app, name, '..'), { recursive: true });
    writeFileSync(join(app, name), content);
  }
  if (typeof config === 'string') writeFileSync(join(app, 'custom/config.php'), config);
  const notes = join(parent, 'fake');
  mkdirSync(notes);
  const vamsys = fake ? await runPhp([join(ROOT, 'tests/fake-vamsys.php')], { FAKE_FOLDER: notes }, 'ready') : null;
  if (vamsys) {
    for (const [file, from, to] of CHANGES(vamsys.url)) {
      const text = readFileSync(join(app, file), 'utf8');
      if (text.split(from).length !== 2) throw new Error(`${file} no longer contains ${from} exactly once`);
      writeFileSync(join(app, file), text.replace(from, () => to));
    }
  }
  const php = await runPhp(['-t', join(app, webRoot)], {}, webRoot === 'public' ? 'assets/icon.svg' : '');
  const { url } = php;
  if (typeof config === 'function') writeFileSync(join(app, 'custom/config.php'), config(url));
  const requests = join(notes, 'requests.txt');
  return {
    url, app,
    plan: (values) => writeFileSync(join(notes, 'plan.json'), JSON.stringify(values)),
    /** What the made-up vAMSYS was asked since the last call. */
    asked() {
      const lines = existsSync(requests) ? readFileSync(requests, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [];
      rmSync(requests, { force: true });
      return lines;
    },
    /** A file in var/, without the line of PHP. */
    stored: (name) => { const file = join(app, `var/${name}.php`); return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8').split('?>').slice(1).join('?>')) : null; },
    store: (name, values) => writeFileSync(join(app, `var/${name}.php`), `<?php exit; ?>\n${JSON.stringify(values)}`),
    forget: (...names) => names.forEach((name) => rmSync(join(app, `var/${name}.php`), { force: true })),
    async stop() {
      await Promise.all([php.stop(), vamsys?.stop()]);
      rmSync(parent, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}
