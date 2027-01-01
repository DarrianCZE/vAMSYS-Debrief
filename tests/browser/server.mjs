// Runs a copy of Debrief on PHP's own web server, so the tests never touch custom/ or var/.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

/**
 * @param config the PHP code of custom/config.php, or null for none
 * @param webRoot the folder the address points to: public, the whole folder (''), or its parent ('..')
 */
export async function serve({ config = null, webRoot = 'public', files = {} } = {}) {
  const parent = mkdtempSync(join(tmpdir(), 'debrief-app-'));
  const app = join(parent, 'debrief');
  for (const folder of ['public', 'src', 'slides', 'lang']) cpSync(join(ROOT, folder), join(app, folder), { recursive: true });
  for (const folder of ['custom', 'var']) mkdirSync(join(app, folder));
  if (config !== null) writeFileSync(join(app, 'custom/config.php'), config);
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(join(app, name, '..'), { recursive: true });
    writeFileSync(join(app, name), content);
  }
  const port = await freePort();
  // Errors are switched on here, so a page that would reveal something is noticed.
  const child = spawn('php', ['-d', 'display_errors=1', '-d', 'html_errors=0', '-S', `127.0.0.1:${port}`, '-t', join(app, webRoot)], { stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 100; i++) {
    try { await fetch(url); break; } catch { await new Promise((resolve) => setTimeout(resolve, 50)); }
  }
  return {
    url, app,
    async stop() {
      const gone = new Promise((resolve) => child.on('exit', resolve));
      child.kill();
      await gone;
      rmSync(parent, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}
