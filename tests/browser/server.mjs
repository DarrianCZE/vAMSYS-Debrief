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
/** Reads a file that the app may be swapping right now. Windows refuses that for an instant. Null if there is none. */
export function readSteady(file) {
  for (let i = 0; ; i++) {
    try { return readFileSync(file, 'utf8'); } catch (error) {
      if (error.code === 'ENOENT' && i >= 3) return null;
      if (!['EBUSY', 'EPERM', 'EACCES', 'ENOENT'].includes(error.code) || i >= 100) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
}
/** Deletes such a file, with the same patience. */
function removeSteady(file) {
  for (let i = 0; ; i++) {
    try { return rmSync(file, { force: true }); } catch (error) {
      if (!['EBUSY', 'EPERM', 'EACCES'].includes(error.code) || i >= 100) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
}
/** Starts PHP's own web server and waits until it answers. */
async function runPhp(args, env = {}, path = '', log = null) {
  const port = await freePort();
  // Errors are switched on here, so a page that would reveal something is noticed.
  const child = spawn('php', [...(GD ?? []), '-d', 'display_errors=1', '-d', 'html_errors=0', ...(log ? ['-d', 'log_errors=1', '-d', `error_log=${log}`] : []), '-S', `127.0.0.1:${port}`, ...args], { stdio: 'ignore', env: { ...process.env, ...env } });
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
  ['src/Vamsys/Address.php', "'https://vamsys.io'", `'${fake.replace(/\/$/, '')}'`], ['src/Vamsys/Address.php', 'CURLPROTO_HTTPS', 'CURLPROTO_HTTP'], ['src/Vamsys/Address.php', "'https://cdn.vamsys.xyz/'", `'${fake}pictures/'`],
  ['src/Config/Config.php', "SECURE = 'https://'", "SECURE = 'http'"], ['public/assets/js/ui.js', "value.startsWith('https://')", "value.startsWith('http')"],
];

/**
 * @param config the PHP code of custom/config.php, a function that gets the address and returns it, or null for none
 * @param fake also starts a made-up vAMSYS. "plan" then changes how it behaves
 * @param release installs this version like the owner would, by hand, and starts a made-up GitHub. "publish" adds newer ones
 * @param webRoot the folder the address points to: public, the whole folder (''), or its parent ('..')
 */
export async function serve({ config = null, webRoot = 'public', files = {}, fake = false, release = null } = {}) {
  const parent = mkdtempSync(join(tmpdir(), 'debrief-app-'));
  const app = join(parent, 'debrief');
  for (const folder of ['public', 'pages', 'src', 'slides', 'lang', 'bin', 'VERSION']) cpSync(join(ROOT, folder), join(app, folder), { recursive: true });
  for (const folder of ['custom', 'var']) mkdirSync(join(app, folder));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(join(app, name, '..'), { recursive: true });
    writeFileSync(join(app, name), content);
  }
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
  // A release has another order of folders. The files above are then only its source.
  const home = release ? join(parent, 'release') : app;
  const shop = join(parent, 'github');
  let github = null;
  const make = (version, ...install) => execFileSync('php', [join(ROOT, 'tests/fake-github.php'), 'make', shop, github.url, app, version, ...install], { stdio: ['ignore', 'pipe', 'inherit'] });
  const list = (versions) => writeFileSync(join(shop, 'list.json'), JSON.stringify(versions.map((version) => ({ tag_name: `v${version}`, draft: false, prerelease: false, body: `Notes of ${version}` }))));
  if (release) {
    mkdirSync(shop);
    github = await runPhp([join(ROOT, 'tests/fake-github.php')], { FAKE_FOLDER: shop }, 'ready');
    const said = make(release, home).toString();
    if (said) throw new Error(said);
    list([release]);
  }
  const configure = (text) => { mkdirSync(join(home, 'custom'), { recursive: true }); writeFileSync(join(home, 'custom/config.php'), text); };
  if (typeof config === 'string') configure(config);
  const errors = join(parent, 'php-errors.log');
  const php = await runPhp(['-t', join(home, webRoot)], {}, webRoot === 'public' && !release ? 'assets/icon.svg' : '', errors);
  const { url } = php;
  if (typeof config === 'function') configure(config(url));
  const requests = join(notes, 'requests.txt');
  return {
    url, app: home,
    /** Builds a newer release from the same source. "change" gets the folder first. */
    publish(version, change = () => {}) { change(app); make(version); },
    /** Which releases the made-up GitHub lists. */
    list,
    shop,
    /** What PHP wrote to its error log, like the log of a host. */
    log: () => (existsSync(errors) ? readFileSync(errors, 'utf8') : ''),
    plan: (values) => writeFileSync(join(notes, 'plan.json'), JSON.stringify(values)),
    /** What the made-up vAMSYS was asked since the last call. */
    asked() {
      const lines = existsSync(requests) ? (readSteady(requests) ?? '').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [];
      removeSteady(requests);
      return lines;
    },
    /** A file in var/, without the line of PHP. */
    stored: (name) => { const text = readSteady(join(home, `var/${name}.php`)); return text === null ? null : JSON.parse(text.split('?>').slice(1).join('?>')); },
    store: (name, values) => writeFileSync(join(home, `var/${name}.php`), `<?php exit; ?>\n${JSON.stringify(values)}`),
    forget: (...names) => names.forEach((name) => rmSync(join(home, `var/${name}.php`), { force: true })),
    async stop() {
      await Promise.all([php.stop(), vamsys?.stop(), github?.stop()]);
      rmSync(parent, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}
