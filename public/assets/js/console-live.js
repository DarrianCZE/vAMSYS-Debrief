// The staff console with the real server. Every action is checked there again.
import { ApiError, ask, tryAddresses } from './api.js';
import { createConsole } from './console.js';
import { pageData } from './dom.js';
import { goToLogin } from './login.js';
import { loadModules } from './slides.js';

const data = pageData();
const api = '../api/staff.php';
const app = document.getElementById('app');
data.va.logos ??= {};
const inside = Boolean(data.token);
let { token } = data;
let ends = Date.now() + (data.seconds ?? 0) * 1000;
let protectedUntil = Date.now() + (data.protectedSeconds ?? 0) * 1000;

const base64 = async (file) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
};
/** Everything with a session. Without one, the login appears, whatever was open. */
async function act(action, values = {}) {
  try {
    const answer = await ask(api, { action, token, ...values });
    if (answer.token) token = answer.token;
    return answer;
  } catch (problem) {
    if (problem instanceof ApiError && problem.reason === 'ended') {
      view.showLogin('ended');
      return new Promise(() => {}); // nothing after this matters any more
    }
    return { error: 'offline' };
  }
}
/** Asks for a real look at our private files, by the server or by this browser. */
async function privateFiles() {
  const answer = await ask(api, { action: 'private-files' }).catch(() => ({ result: 'error' }));
  if (answer.result !== 'ask') return answer.result;
  return (await ask(api, { action: 'private-files-seen', id: answer.id, text: await tryAddresses(answer.addresses) }).catch(() => ({ result: 'error' }))).result;
}
async function prepareCode() {
  if ((await privateFiles()) !== 'fine') return false;
  return Boolean((await ask(api, { action: 'prepare-code' }).catch(() => ({}))).ok);
}

const server = {
  opened: data.opened,
  sessionEnds: () => ends,
  protectedOpen: () => protectedUntil > Date.now(),
  prepareCode,
  async checkCode(code) {
    const answer = await ask(api, { action: 'code', code, token }).catch(() => ({ error: 'wrong' }));
    if (answer.error) return answer;
    token = answer.token;
    if (answer.seconds) ends = protectedUntil = Date.now() + answer.seconds * 1000;
    return answer;
  },
  async openTest() {
    const answer = await act('test-ticket');
    if (answer.ticket) location.assign(`../#test=${answer.ticket}`);
    return answer.error ?? null;
  },
  async turn(on) {
    if (on) await privateFiles();
    return act('turn', { on });
  },
  async save(section, values) {
    const answer = await act('save', { section, values });
    if (answer.texts) data.texts = answer.texts;
    return Boolean(answer.ok);
  },
  /** With a setup code, but without a login. */
  async saveStaff(staff) {
    return Boolean((await ask(api, { action: 'save-staff', token, staff }).catch(() => ({}))).ok);
  },
  async saveDates(dates) { return Boolean((await act('dates', dates)).ok); },
  async saveLook(look) {
    for (const [area, file] of Object.entries(look.files ?? {})) {
      const answer = await act('logo', { area, picture: await base64(file) });
      if (!answer.address) return answer.problem ?? false;
      look.logos = { ...look.logos, [area]: answer.address };
    }
    delete look.files;
    const { name, primary, secondary } = look;
    return Boolean((await act('look', { name: name.trim(), primary, secondary })).ok);
  },
  async securityCheck() {
    await privateFiles();
    const answer = await act('check');
    return answer.problems ? { state: answer.problems.length ? 'failed' : 'fine', problems: answer.problems, warnings: answer.warnings } : { state: 'failed', problems: ['That didn’t work. Check your connection and try again.'], warnings: [] };
  },
  async testSecret(client, secret) { return (await act('test-secret', { client: String(client), secret })).result ?? 'silent'; },
  async saveSecret(client, secret) { return (await act('secret', { client: String(client), secret })).saved ?? null; },
  async removeSecret() { await act('remove-secret'); },
  async download(onProgress) {
    for (;;) {
      const answer = await act('download');
      if (answer.airline) return answer.airline;
      if (answer.error) return { state: 'stopped' };
      if (answer.progress) onProgress(...answer.progress, answer.label);
      if (answer.wait) await new Promise((resolve) => setTimeout(resolve, answer.wait * 1000));
    }
  },
  async login() {
    const answer = await ask(api, { action: 'ticket' }).catch(() => ({ error: 'error' }));
    if (answer.error) return answer;
    await goToLogin(answer.login, { kind: 'staff', ticket: answer.ticket });
    return new Promise(() => {});
  },
  async signOut() { await act('sign-out'); },
};

if (inside) data.story.slides = await loadModules(data.story.slides, data.ownSlides, '../');
const view = createConsole(app, { server, data });
if (inside) view.showOverview({ focus: false });
else if (location.hash === '#code') view.showRecover();
else view.showLogin(null, { focus: false });
// The first look at the private files happens once the page is there, because it can take a few seconds.
if (inside && !data.checked) view.checkSecurity();
