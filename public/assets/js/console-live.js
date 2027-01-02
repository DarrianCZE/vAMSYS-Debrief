// The staff console with the real server. Every action is checked there again.
import { ApiError, ask, tryAddresses } from './api.js';
import { createConsole } from './console.js';
import { pageData } from './dom.js';
import { drawLinkPicture } from './link-picture.js';
import { forget, goToLogin, recall } from './login.js';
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
async function act(action, values = {}, address = api) {
  try {
    const answer = await ask(address, { action, token, ...values });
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
  // With the token, the answer counts for the security check. Without a login, only for the setup code.
  const answer = await ask(api, { action: 'private-files', token }).catch(() => ({ result: 'error' }));
  if (answer.result !== 'ask') return answer.result;
  return (await ask(api, { action: 'private-files-seen', token, id: answer.id, text: await tryAddresses(answer.addresses) }).catch(() => ({ result: 'error' }))).result;
}
async function prepareCode() {
  if ((await privateFiles()) !== 'fine') return false;
  return Boolean((await ask(api, { action: 'prepare-code', token }).catch(() => ({}))).ok);
}

/** Draws the picture for links again if the look, its text or the year has changed. Nobody has to wait for it, and without it there is only the text. */
async function refreshLink() {
  const { wanted } = await act('link');
  if (!wanted) return;
  const picture = await drawLinkPicture(wanted).catch(() => null);
  if (picture) await act('link-picture', { key: wanted.key, picture: await base64(picture) });
}

const pause = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
/** Asks again if the connection drops or somebody else's step is still running. Every step of an update can be repeated. */
async function patiently(action, values, switched) {
  for (let i = 0; i < 40; i++) {
    // Once the new version is switched on, the one before it finishes or undoes the update.
    const answer = await act(action, values, switched ? `${api}?previous` : api);
    if (!answer.busy && answer.error !== 'offline') return answer;
    await pause(3);
  }
  return {};
}
/** Opens the new version like a visitor, because many hosts don't let the server ask itself. */
async function newVersionWorks(version) {
  const load = (address) => fetch(address, { cache: 'no-store', credentials: 'same-origin' });
  for (let i = 0; i < 3; i++) {
    try {
      const health = await (await load('../api/health.php')).json();
      const pages = await Promise.all(['../', './', `../assets/${version}/js/console-live.js`, `../assets/${version}/css/console.css`].map(load));
      if (health.version === version && health.works === true && pages.every(({ ok }) => ok)) return true;
    } catch { /* try again */ }
    await pause(2);
  }
  return false;
}

const server = {
  async checkVersion() { return (await act('check-version')).version ?? { state: 'failed' }; },
  async install(version, onStep, interrupted) {
    await privateFiles(); // so that the security check has a fresh result
    if (!interrupted) {
      const answer = await act('update', { version, confirmed: true });
      if (!answer.ok) return { result: 'undone', reason: answer.error === 'on' ? 'Turn Debrief off first.' : 'Something changed in the meantime. Try again.' };
    }
    let { step = 0, switched = false } = interrupted ?? {};
    for (;;) {
      onStep(step);
      const works = step === 4 ? await newVersionWorks(version) : null;
      if (step === 4) await privateFiles();
      const answer = await patiently('update-step', { works }, switched);
      if (answer.result) return answer;
      if (answer.error === 'on') return { result: 'interrupted', step, switched };
      if (!Number.isInteger(answer.step)) return { result: 'interrupted', step, switched };
      ({ step } = answer);
      switched = step === 4;
    }
  },
  async undoInstall(interrupted) {
    const answer = await patiently('update-undo', {}, interrupted.switched);
    return answer.result ? answer : { result: 'interrupted', ...interrupted };
  },
  downloadZip(address) { location.assign(address); },
  /** The page still comes from the version before. */
  afterInstall() { location.reload(); },
  opened: data.opened,
  sessionEnds: () => ends,
  protectedOpen: () => protectedUntil > Date.now(),
  prepareCode,
  async checkCode(code) {
    const answer = await ask(api, { action: 'code', code, token }).catch(() => ({ error: 'wrong' }));
    // The file always has a code that works, but only if nobody can open it from the web.
    if (answer.error === 'expired' && !(await prepareCode())) return { error: 'open' };
    if (answer.error === 'wrong') await prepareCode();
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
    const answer = await act('turn', { on });
    refreshLink(); // the year may be a new one
    return answer;
  },
  async save(section, values) {
    const answer = await act('save', { section, values });
    if (answer.texts) data.texts = answer.texts;
    if (answer.ok) refreshLink();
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
    const { ok } = await act('look', { name: name.trim(), primary, secondary });
    if (ok) refreshLink();
    return Boolean(ok);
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
      // The list to choose activities from is new, too.
      if (answer.activityList !== undefined) data.activityList = answer.activityList;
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
  async checkAirline() { return act('check-airline'); },
  /** Leaves for the login. What was found out about the airline data waits in this browser until the way back. */
  async loginForCheck(airline) {
    const answer = await act('check-ticket');
    if (answer.login) {
      await goToLogin(answer.login, { kind: 'check', ticket: answer.ticket, airline });
      return new Promise(() => {});
    }
    return { state: answer.error === 'on' ? 'on' : 'silent' };
  },
  async checkOwn({ code, verifier, ticket }) { return act('check-own', { code, verifier, ticket }); },

  async signOut() { await act('sign-out'); },
};

if (inside) data.story.slides = await loadModules(data.story.slides, data.ownSlides, '../');
const view = createConsole(app, { server, data });
// Back from the login for the check of the vAMSYS API. What it left in the browser's memory is deleted before anything else.
const back = recall()?.kind === 'check' ? recall() : null;
if (back) forget();
if (inside && back && !back.state) {
  history.pushState({ console: 'debug' }, '');
  view.showSection('debug', { back });
} else if (inside) view.showOverview({ focus: false });
else if (location.hash === '#code') view.showRecover();
else view.showLogin(null, { focus: false });
// The first look at the private files happens once the page is there, because it can take a few seconds.
if (inside && !data.checked) view.checkSecurity();
if (inside) view.beginUpdates();
if (inside) refreshLink();
