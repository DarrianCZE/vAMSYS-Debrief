// The setup page with the real server.
import { ask, tryAddresses } from './api.js';
import { pageData } from './dom.js';
import { goToLogin } from './login.js';
import { createSetup } from './setup-page.js';

const data = pageData();
const api = '../api/setup.php';
let token = data.session?.token ?? null;
const act = async (action, values = {}) => {
  try {
    const answer = await ask(api, { action, token, ...values });
    if (answer.blocked) page.showBlocked(answer.blocked);
    return answer;
  } catch (problem) {
    // After 30 minutes, or if somebody else entered the code.
    if (problem.reason === 'ended') {
      page.showCode({ reason: 'away' });
      return new Promise(() => {});
    }
    return { error: 'offline' };
  }
};
const base64 = async (file) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
};
const CHECKS = ['PHP version', 'PHP extensions', 'Secure address (HTTPS)', 'Saving files', 'Private files', 'Logos', 'Updates'];

const server = {
  opened: data.opened,
  console: '../staff/',
  checks: CHECKS,
  /** @returns https, private, write, or null. Afterwards, the code is in its file */
  async checkBlocked() {
    const answer = await ask(api, { action: 'blocked', token }).catch(() => ({ blocked: 'private' }));
    if (!answer.ask) return answer.blocked ?? null;
    return (await ask(api, { action: 'blocked-seen', token, id: answer.id, text: await tryAddresses(answer.ask) }).catch(() => ({ blocked: 'private' }))).blocked ?? null;
  },
  async checkCode(code) {
    const answer = await ask(api, { action: 'code', code }).catch(() => ({ error: 'wrong' }));
    // The file always has a code that works, but only if nobody can open it from the web.
    if (['wrong', 'expired'].includes(answer.error) && (await this.checkBlocked()) && answer.error === 'expired') return { error: 'open' };
    if (answer.error) return answer;
    token = answer.token;
    fill(answer.values);
    return { step: answer.values.step };
  },
  async checkServer() {
    await this.checkBlocked();
    return (await act('checks')).rows ?? CHECKS.map((name) => ({ name, kind: 'problem', text: 'That didn’t work. Check your connection and try again.' }));
  },
  async login({ staff }) {
    // What was typed so far must survive the way to vAMSYS and back.
    await act('save', { step: 'staff', values: { staff, stay: true } });
    const answer = await act('ticket');
    if (!answer.ticket) return { error: 'error' };
    await goToLogin(answer.login, { kind: 'setup', ticket: answer.ticket });
    return new Promise(() => {});
  },
  async testSecret(client, secret) { return (await act('test-secret', { client, secret })).result ?? 'silent'; },
  async saveSecret(client, secret) { return (await act('secret', { client, secret })).saved ?? null; },
  async removeSecret() { await act('remove-secret'); },
  async securityCheck() {
    const blocked = await this.checkBlocked();
    return blocked === null ? 'fine' : 'failed';
  },
  /** @returns whether it was saved, or a text that says why not */
  async save(step, values) {
    const { look } = values;
    if (step === 'look') {
      for (const [area, file] of Object.entries(look.files ?? {})) {
        const answer = await act('logo', { area, picture: await base64(file) });
        if (!answer.address) return answer.problem ?? false;
        look.logos = { ...look.logos, [area]: answer.address };
      }
      delete look.files;
    }
    const { redirect, privacy, client, staff } = values;
    const sent = { connect: { redirect, privacy }, client: { client }, staff: { staff }, look: { name: look.name.trim(), primary: look.primary, secondary: look.secondary, chosen: values.looked } }[step] ?? {};
    return Boolean((await act('save', { step, values: sent })).ok);
  },
  async finish() { return Boolean((await act('finish')).ok); },
};

const page = createSetup(document.getElementById('app'), { server, preview: { texts: data.texts, year: data.year }, colours: data.neutral });
function fill({ look, step, ...values }) {
  Object.assign(page.values, values, { look: { ...look, logos: look.logos ?? {} } });
}
if (data.closed) page.showClosed(data.closed, false);
else if (data.blocked) page.showBlocked(data.blocked);
else if (data.session) {
  fill(data.session.values);
  const { login, values } = data.session;
  // Back from the login at vAMSYS, or after reloading the page.
  page.showStep(values.step, { state: values.step === 4 && login ? { login } : {} });
} else {
  const blocked = await server.checkBlocked();
  if (blocked) page.showBlocked(blocked);
  else page.showCode({ focus: false });
}
