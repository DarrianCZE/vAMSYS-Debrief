// The staff console: the main switch, the first page, the settings sections, and the login.
// Everything that needs the server goes through "server", so the demo can use a made-up one.
import { createAppearance } from './appearance.js';
import { matchBrowser } from './browser-bar.js';
import { SECTIONS, WHILE_ON, fileBox } from './console-sections.js';
import { h } from './dom.js';
import { applyPalette, palette } from './palette.js';
import { createPreview } from './preview.js';
import { NO_STAFF, PRIVATE_FILES, createCodeEntry, createSecretForm, createStaffList, fullStands, sideStand } from './setup-parts.js';
import { arrowIcon, ask, box, button, code, createSaved, longDate, message, planeIcon, setUsable, symbol } from './ui.js';
import { createVersion } from './version.js';

const MINUTE = 60000;
const NOT_SAVED = 'That couldn’t be saved. Nothing was changed.';
const LOGIN = {
  refused: { kind: 'problem', title: 'You’re not on the staff list.', text: (id) => ['Your pilot ID is ', h('strong', null, String(id)), '. Send it to someone who can add you.'] },
  ended: { text: () => 'You were signed out after 30 minutes. Log in again.' },
  busy: { kind: 'warning', text: () => 'Too many people tried to log in. Wait a minute, then try again.' },
  no_pilot: { kind: 'problem', title: 'You’re not on the staff list.', text: () => 'Your vAMSYS account has no pilot at this VA.' },
  banned: { kind: 'problem', title: 'You’re not on the staff list.', text: () => 'Your vAMSYS account is blocked at the moment.' },
  error: { kind: 'warning', text: () => 'The login didn’t work. Try again.' },
};
const read = (settings, path) => path.split('.').reduce((value, key) => value[key], settings);
const write = (settings, path, value) => {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((group, key) => group[key], settings)[last] = value;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * @param server what needs the server, see console-demo.js
 * @param data   everything the page shows, changed in place: va, year, today, dates, on, waiting, security,
 *               airline, secret, settings, inFile, and what the sections choose from. Without version, its row is left out
 */
export function createConsole(root, { server, data }) {
  let page = { dirty: () => false }; // what is open now
  let sessionTimer = null;
  let runCheck = () => {}; // the security check, while its row is on the page
  const stopped = new AbortController();
  const { signal } = stopped;
  const version = createVersion({ server, data, onClosed: () => focusHeading() });
  const staffName = () => `${data.va.name || 'Your VA'} Staff Section`;
  const paint = () => applyPalette(document.documentElement, palette(data.va.primary, data.va.secondary));
  const phase = () => (data.today < data.dates.opens ? 'before' : data.today > data.dates.closes ? 'after' : 'open');
  const inFile = (path) => data.inFile.some((entry) => entry === path || path.startsWith(`${entry}.`) || entry.startsWith(`${path}.`));

  function place(element, focus = true) {
    root.replaceChildren(element);
    scrollTo(0, 0);
    matchBrowser();
    if (focus) [...element.querySelectorAll('[data-heading]')].find((entry) => entry.offsetParent !== null)?.focus();
  }
  /** A withdrawn version is the first thing on every page. */
  const withBand = (element) => (data.version ? h('div', { class: 'c-page' }, version.band, element) : element);
  const heading = (tag, text, props = {}) => h(tag, { tabindex: '-1', 'data-heading': true, ...props }, text);

  /** Asks before unsaved changes get lost. */
  const mayLeave = async () => !page.dirty() || ask('Leave without saving?', 'Your changes will be lost.', 'Leave', 'Stay');
  async function go(target, options = {}) {
    if (!(await mayLeave())) return false;
    // The phone's "back" returns to the first page instead of leaving the console.
    if (target !== page.id) history.pushState({ console: target }, '');
    open(target, options);
    return true;
  }
  const open = (target, options = {}) => (target === 'overview' ? showOverview(options) : showSection(target, options));
  addEventListener('popstate', async () => {
    const target = history.state?.console ?? 'overview';
    if (!page.id || target === page.id) return;
    if (page.dirty()) {
      history.pushState({ console: page.id }, '');
      if (!(await mayLeave())) return;
    }
    open(target);
  }, { signal });
  addEventListener('beforeunload', (event) => { if (page.dirty()) event.preventDefault(); }, { signal });

  // --- The coloured side with the main switch ------------------------------------------------

  function createSide(current) {
    const status = heading(current ? 'p' : 'h1', '', { class: 'c-status', 'data-heading': !current });
    const explanation = h('p', { class: 'c-explanation' });
    const main = h('button', { class: 'c-switch', type: 'button', role: 'switch', 'aria-labelledby': 'switch-label', onclick: () => toggle() }, h('span', { class: 'c-knob' }));
    const label = h('span', { id: 'switch-label', class: 'c-switch-label' });
    const reason = h('div', { class: 'c-reason' });
    let busy = false; // from the click to the answer, so that a second click doesn't turn it back
    const toggle = async () => {
      if (busy) return;
      busy = true;
      await turn();
      busy = false;
    };
    async function turn() {
      reason.replaceChildren();
      if (data.on && data.waiting > 0 && !(await askTurnOff())) return undefined;
      // Some fields are locked while Debrief is on, so the page is built again.
      if (!(await mayLeave())) return undefined;
      if (!data.on && !(await version.mayTurnOn())) return undefined;
      // The security check comes first and can take several seconds, so show at once that something happens.
      main.setAttribute('aria-busy', 'true');
      reason.replaceChildren(message('waiting', data.on ? 'Turning Debrief off ...' : 'Checking security, then turning Debrief on ...'));
      const answer = await server.turn(!data.on);
      main.removeAttribute('aria-busy');
      // The server says why it can't be turned on, such as a failed security check.
      if (answer?.problem || answer?.error) return reason.replaceChildren(message('problem', answer.problem ?? NOT_SAVED));
      data.on = !data.on;
      if (answer?.dates) data.dates = answer.dates;
      const at = scrollY;
      open(page.id, { focus: false });
      scrollTo(0, at);
      return root.querySelector('.c-switch').focus();
    }
    status.textContent = data.on ? 'On' : 'Off';
    explanation.textContent = !data.on ? 'Pilots see the closed screen. Only staff can view their own Debrief, for testing.'
      : { before: `Pilots can open it from ${longDate(data.dates.opens)}.`, open: `Pilots can view their Debrief until ${longDate(data.dates.closes)}.`, after: `It closed at the end of ${longDate(data.dates.closes)}. Change the dates to open it again.` }[phase()];
    main.setAttribute('aria-checked', String(data.on));
    label.textContent = data.on ? 'Turn Debrief off' : 'Turn Debrief on';
    return h('header', { class: current ? 'c-side only-wide' : 'c-side' },
      h('p', { class: 'c-va' }, staffName()), h('p', { class: 'c-year' }, `The ${data.year} Debrief is`), status, explanation,
      h('div', { class: 'c-switch-row' }, main, label), reason,
      h('p', { class: 'c-hint' }, 'Off overrules the dates and takes effect at once.'),
      h('nav', { class: 'c-nav only-wide', 'aria-label': 'Staff console' }, h('ul', null, [['overview', 'Overview'], ...Object.entries(SECTIONS).map(([id, { title }]) => [id, title])].map(([id, title]) =>
        h('li', null, h('a', { href: `#${id}`, 'aria-current': id === (current ?? 'overview') ? 'page' : null, onclick: follow(id) }, title))))));
  }
  const follow = (id) => (event) => { event.preventDefault(); go(id); };
  /** Approved as built, so it looks a little different from the newer dialogs. */
  function askTurnOff() {
    return new Promise((resolve) => {
      const answer = (value) => () => { resolve(value); dialog.close(); };
      const dialog = h('dialog', { class: 'c-dialog', 'aria-labelledby': 'confirm-title', onclose: () => { dialog.remove(); resolve(false); } },
        h('h2', { id: 'confirm-title' }, 'Turn Debrief off now?'), h('p', null, `${data.waiting} pilots are waiting or loading. They will see a friendly message, and nothing of theirs is kept.`),
        h('div', { class: 'button-line' }, button('Turn off', answer(true), { look: 'main' }), button('Keep it on', answer(false))));
      document.body.append(dialog);
      dialog.showModal();
    });
  }
  function sessionLine() {
    const text = h('span');
    const update = () => {
      const left = Math.ceil((server.sessionEnds() - Date.now()) / MINUTE);
      if (left <= 0) return showLogin('ended');
      text.textContent = `You’ll be signed out in ${left} ${left === 1 ? 'minute' : 'minutes'}`;
      return undefined;
    };
    clearInterval(sessionTimer);
    sessionTimer = setInterval(update, 10000);
    update();
    return h('div', { class: 'c-top' }, text, button('Sign out', async () => { if (await mayLeave()) { await server.signOut(); showLogin(); } }));
  }

  // --- First page ------------------------------------------------------------------------------

  const row = (title, text, control, ...more) => h('section', { class: 'c-row' }, h('div', { class: 'c-line' }, h('div', { class: 'c-about' }, h('h2', null, title), h('div', { class: 'c-text' }, text)), control), more);

  /** @param dialog opens a dialog of the "Version" row, such as after an interrupted update */
  /** @param at a row that gets the focus: airline */
  function showOverview({ focus = true, adding = false, test = null, dialog = null, at = null } = {}) {
    const dates = { ...data.dates };
    const look = { ...data.va, logos: { ...data.va.logos } };
    paint();
    // A visit for staff needs a one-time ticket, which the server hands out.
    const testProblem = h('div', { class: 'ui-message-place' });
    const testButton = () => (server.testAddress ? h('a', { class: 'ui-button', href: server.testAddress }, 'View my Debrief')
      : button('View my Debrief', async () => { const error = await server.openTest(); testProblem.replaceChildren(...(error ? [message('warning', LOGIN[error === 'busy' ? 'busy' : 'error'].text())] : [])); }));
    page = { id: 'overview', dirty: () => !same(dates, data.dates) || !same(look, data.va) };
    if (data.version) version.draw();
    place(withBand(h('div', { class: 'console' }, createSide(null), h('main', { class: 'c-main' },
      sessionLine(), datesRow(dates),
      row('Test it yourself', 'View your own Debrief, even while it’s off. You’ll agree and log in like any pilot.', testButton(), testProblem),
      airlineRow({ adding, test }),
      row('Queue', 'Pilots waiting right now', h('div', { class: 'c-queue' }, String(data.on && phase() === 'open' ? data.waiting : 0))),
      securityRow(), data.version && row('Version', version.text, version.control), appearanceRow(look),
      h('section', { class: 'c-row c-settings only-phone' }, h('h2', null, 'Settings'), h('nav', { 'aria-label': 'Settings' }, h('ul', null, Object.entries(SECTIONS).map(([id, { title }]) =>
        h('li', null, h('a', { href: `#${id}`, onclick: follow(id) }, h('span', null, title), arrowIcon.right()))))))))), focus);
    dialog?.(version, data);
    if (at === 'airline') {
      const title = root.querySelector('.airline-row h2');
      title.scrollIntoView({ block: 'center' });
      title.focus({ preventScroll: true });
    }
  }

  function datesRow(dates) {
    const result = h('div', { class: 'ui-message-place' });
    const input = (key, label) => h('label', { class: 'c-date' }, label, h('input', { type: 'date', class: 'ui-input', value: dates[key], onchange: (event) => { dates[key] = event.target.value; saved.back(); } }));
    const save = button('Save dates', async () => {
      const wrong = !dates.opens || !dates.closes ? 'Choose both dates.'
        : dates.closes < dates.opens ? 'The closing date must be after the opening date.'
        : dates.opens.slice(0, 4) !== dates.closes.slice(0, 4) ? 'Both dates must be in the same year, so the year shown can’t change while Debrief is open.' : null;
      if (wrong) return result.replaceChildren(message('problem', wrong));
      if ((await server.saveDates({ ...dates })) === false) return result.replaceChildren(message('problem', NOT_SAVED));
      data.dates = { ...dates };
      const old = root.querySelector('.c-side');
      old.replaceWith(createSide(null));
      result.replaceChildren();
      return saved.show();
    });
    const saved = createSaved(save);
    return row('Dates', 'While the switch is on, Debrief opens and closes on these dates.', h('div', { class: 'c-dates' }, input('opens', 'Opens'), input('closes', 'Closes'), save, saved.live), result);
  }

  function securityRow() {
    const text = h('div', { class: 'security-results' });
    const check = async () => {
      data.security = 'running';
      draw();
      const result = await server.securityCheck();
      data.security = result.state ?? result;
      data.problems = result.problems ?? [];
      data.warnings = result.warnings ?? [];
      draw();
    };
    const again = button('Check again', check);
    runCheck = check;
    const draw = () => {
      setUsable(again, data.security !== 'running');
      text.replaceChildren(data.security === 'fine' ? 'All checks passed. Private files can’t be reached from the web.' : data.security === 'running' ? message('waiting', 'Security check is running ...') : h('div', null, (data.problems?.length ? data.problems : [PRIVATE_FILES]).map((problem) => message('problem', problem))),
        ...(data.security === 'running' ? [] : data.warnings ?? []).map((warning) => message('warning', warning)));
    };
    draw();
    return row('Security check', text, again);
  }

  function airlineRow({ adding: startAdding, test: shownTest }) {
    const host = h('div', { class: 'c-row airline-row' });
    const { airline, secret } = data;
    const inFileSecret = secret.saved === 'file';
    let adding = startAdding;
    let test = null;
    const again = (selector) => { draw(); host.querySelector(selector)?.focus(); };
    const remove = async () => {
      if (!(await ask('Remove the secret?', 'You need a new one for the next download.', 'Remove'))) return;
      await server.removeSecret();
      secret.saved = null;
      if (airline.state === 'done') airline.revoke = true;
      airline.state = null;
      test = null;
      again('.secret-add');
    };
    const download = async () => {
      airline.state = 'running';
      airline.progress = [0, 1];
      draw();
      const result = await server.download((done, all, label) => { airline.progress = [done, all]; airline.label = label; draw(); });
      Object.assign(airline, result);
      draw();
    };
    const open = () => { adding = true; draw(); host.querySelector('.c-box input').focus(); };
    const small = (label, onclick, props = {}) => button(label, onclick, { look: `small ${props.class ?? ''}`, 'aria-label': props.name });

    function secretForm() {
      // The saved secret stays until the new one is saved.
      const values = { opsClient: String(secret.client ?? ''), secretSaved: null };
      const form = createSecretForm(values, server);
      const close = () => { adding = false; again(secret.saved ? '.secret-replace' : '.secret-add'); };
      const save = button('Save', async () => {
        const wrong = form.check(true);
        if (wrong) return wrong.input.focus();
        const day = await server.saveSecret(values.opsClient, form.secret.input.value);
        if (!day) return form.say('problem', NOT_SAVED);
        secret.saved = day;
        form.secret.input.value = '';
        secret.client = values.opsClient;
        Object.assign(airline, { revoke: false, state: airline.state === 'done' ? null : airline.state });
        return close();
      }, { look: 'main' });
      if (shownTest) form.show(shownTest);
      return h('div', { class: 'c-box is-form' }, form.id.element, form.secret.element, h('div', { class: 'button-row' }, form.test, form.result), h('div', { class: 'button-line' }, button('Cancel', close), save));
    }
    function secretBox() {
      if (adding) return secretForm();
      return h('div', { class: 'c-box' }, h('span', { class: 'c-secret' }, secret.saved && symbol('locked'), h('span', null, `Secret for the download: ${inFileSecret ? 'Set in config.php' : secret.saved ? `Saved on ${longDate(secret.saved)}` : 'Not set'}`)),
        h('div', { class: 'button-line' }, secret.saved ? [
          !inFileSecret && small('Replace', open, { class: 'secret-replace', name: 'Replace the secret' }),
          small('Test', async () => { test = 'testing'; draw(); test = await server.testSecret(secret.client, null); again('.secret-test'); }, { class: 'secret-test', name: 'Test the secret' }),
          !inFileSecret && small('Remove', remove, { name: 'Remove the secret' }),
        ] : small('Add', open, { class: 'secret-add', name: 'Add a secret' })));
    }
    function draw() {
      const names = airline.downloaded && `${airline.airports} airports and ${airline.aircraft} aircraft, downloaded ${longDate(airline.downloaded)}. No pilot data.`;
      const [done, all] = airline.progress ?? [0, 1];
      const what = airline.label ?? `Aircraft: ${done} of ${all} fleets`;
      const label = { stopped: 'Continue', done: 'Remove the secret' }[airline.state] ?? 'Download now';
      const action = button(label, airline.state === 'done' ? remove : download);
      setUsable(action, airline.state === 'done' || (secret.saved !== null && airline.state !== 'running'));
      const text = {
        running: () => what,
        stopped: () => message('warning', 'The download stopped halfway.'),
        refused: () => message('problem', 'vAMSYS refused the secret.'),
        silent: () => message('warning', 'vAMSYS didn’t answer. Try again in a minute.'),
        positions: () => message('warning', 'The airport positions are missing. Download again to get the map of the year.'),
        figures: () => message('warning', `The airline’s figures for ${data.year} are missing. Download again to compare pilots with the airline’s average.`),
        done: () => message('fine', `Downloaded: ${airline.airports} airports and ${airline.aircraft} aircraft. You no longer need the secret this year.`),
      }[airline.state]?.() ?? names ?? (secret.saved ? 'No names yet. Without them, some slides are left out.' : 'Add a secret to download the names.');
      const bar = () => {
        const element = h('div', { class: 'c-progress', role: 'progressbar', 'aria-label': what, 'aria-valuemin': '0', 'aria-valuemax': String(all), 'aria-valuenow': String(done) }, h('div'));
        element.firstChild.style.width = `${(100 * done) / all}%`;
        return element;
      };
      host.replaceChildren(h('div', { class: 'c-line' }, h('div', { class: 'c-about' }, h('h2', { tabindex: '-1' }, 'Airline data'), h('div', { class: 'c-text' }, text)), action));
      if (airline.state === 'running') host.append(h('div', { class: 'c-extra' }, bar()));
      else if (!['stopped', 'done'].includes(airline.state)) host.append(h('div', { class: 'c-extra' }, airline.revoke && !secret.saved && !adding && message('note', 'Now revoke the client in Orwell, too.'), secretBox(), test && testMessage()));
    }
    const testMessage = () => {
      const values = { opsClient: String(secret.client), secretSaved: secret.saved };
      const form = createSecretForm(values, server);
      form.show(test);
      return form.result;
    };
    draw();
    return host;
  }

  function appearanceRow(look) {
    const problem = h('div', { class: 'ui-message-place' });
    const save = button('Save appearance', async () => {
      if (look.name.trim() === '') {
        form.name.say('problem', 'Enter the name of your VA. Pilots see it on the first screen.');
        return form.name.input.focus();
      }
      if (form.wrongColour()) return form.wrongColour().focus();
      const answer = await server.saveLook(look);
      if (answer === false || typeof answer === 'string') return problem.replaceChildren(message('problem', answer || NOT_SAVED));
      problem.replaceChildren();
      Object.assign(data.va, look, { logos: { ...look.logos } });
      paint();
      root.querySelector('.c-va').textContent = staffName();
      return saved.show();
    }, { look: 'main' });
    const saved = createSaved(save);
    const form = createAppearance(look, { texts: data.texts, year: data.year }, { nameLocked: data.on ? WHILE_ON : null, onChange: saved.back, actions: [h('div', null, save, saved.live), problem] });
    return h('section', { class: 'c-row' }, h('h2', null, 'Appearance'), form.element);
  }

  // --- Settings sections -------------------------------------------------------------------------

  const focusHeading = () => [...root.querySelectorAll('[data-heading]')].find((entry) => entry.offsetParent !== null)?.focus({ preventScroll: true });
  /** The bar that appears after a change and stays at the bottom of the window. */
  function createBar(onSave, onDiscard) {
    const status = h('div', { class: 'bar-status', role: 'status' });
    const discard = button('Discard', onDiscard);
    const save = button('Save', () => element.dataset.state !== 'saved' && onSave(), { look: 'main' });
    const buttons = h('div', { class: 'button-line' }, discard, save);
    const element = h('div', { class: 'save-bar', hidden: true }, status, buttons);
    let timer;
    return {
      element,
      /** @param state null, dirty, saving, saved or failed */
      show(state) {
        clearTimeout(timer);
        element.hidden = state === null;
        document.documentElement.classList.toggle('has-save-bar', state !== null);
        if (state === null) return;
        if (element.dataset.state !== state) {
          element.dataset.state = state;
          const icon = { saving: 'waiting', failed: 'problem' }[state];
          status.replaceChildren(...[icon && symbol(icon, 24), h('span', null, { dirty: 'You have unsaved changes.', saving: 'Saving ...', saved: 'Saved.', failed: 'That couldn’t be saved. Nothing was changed.' }[state])].filter(Boolean));
          // The button itself says "Saved!". The text beside it is then only for screen readers.
          save.textContent = state === 'saved' ? 'Saved!' : 'Save';
          [discard, save].forEach((one) => setUsable(one, state !== 'saving'));
        }
        if (state === 'saved') timer = setTimeout(() => {
          // The button disappears, so the focus needs another place.
          if (element.contains(document.activeElement)) focusHeading();
          element.dataset.state = '';
          this.show(null);
        }, 4000);
      },
    };
  }

  /** The bar must never cover what is in use. */
  root.addEventListener('focusin', ({ target }) => {
    const bar = root.querySelector('.save-bar:not([hidden])');
    if (!bar || bar.contains(target)) return;
    const hidden = target.getBoundingClientRect().bottom + 12 - bar.getBoundingClientRect().top;
    if (hidden > 0) scrollBy(0, hidden);
  }, { signal });

  function showSection(id, options = {}) {
    const section = SECTIONS[id];
    const closed = id === 'protected' && !server.protectedOpen();
    paint();
    const saved_ = () => Object.fromEntries(section.paths.map((path) => [path, structuredClone(read(data.settings, path))]));
    const draft = saved_();
    options.edit?.(draft);
    const merged = () => {
      const all = structuredClone(data.settings);
      for (const path of section.paths) write(all, path, structuredClone(draft[path]));
      return all;
    };
    const preview = section.preview && createPreview({ story: data.story, settings: merged, look: () => data.va, texts: data.texts, start: section.preview });
    const wholeInFile = section.lock && section.paths.some(inFile);
    const dirty = () => !closed && (options.dirty === true || !same(draft, saved_()));
    const bar = createBar(save, () => open(id, { ...options, edit: null, check: false, dirty: false, bar: null }));
    page = { id, dirty };
    const api = {
      draft, options, server, go, inFile, on: data.on, year: data.year, activityList: data.activityList ?? null, settings: data.settings, texts: data.texts, standardTitles: data.standardTitles, languages: data.languages, timezones: data.timezones,
      hasSecret: data.secret?.saved != null, apiChecked: data.apiChecked ?? null, rememberCheck(day) { data.apiChecked = day; }, today: data.today,
      locked: Boolean(wholeInFile || (section.lock && data.on)), protectedOpen: server.protectedOpen(), protectedPaths: SECTIONS.protected.paths,
      changed() { options.dirty = false; bar.show(dirty() ? 'dirty' : null); preview?.changed(); },
      show: (slide, more) => preview?.show(slide, more),
      async openProtected() { page = { id, dirty: () => false }; open('protected'); },
    };
    const built = section.build(api, options);
    async function save() {
      const wrong = built.check?.();
      if (wrong) return (wrong.input ?? wrong).focus();
      bar.show('saving');
      const fine = await server.save(id, structuredClone(draft));
      if (!fine) return bar.show('failed');
      options.dirty = false;
      for (const path of section.paths) write(data.settings, path, structuredClone(draft[path]));
      return bar.show('saved');
    }
    if (data.version) version.drawBand();
    place(withBand(h('div', { class: 'console is-section' }, createSide(id),
      h('header', { class: 'c-head only-phone' }, h('div', null, h('a', { href: '#overview', onclick: follow('overview') }, arrowIcon.left(), 'Overview'), h('span', null, `Debrief is ${data.on ? 'on' : 'off'}`)), heading('h1', section.title)),
      h('main', { class: 'c-main' }, h('div', { class: 'only-wide' }, sessionLine()),
        h('div', { class: 'c-title' }, heading('h1', section.title, { class: 'only-wide' }), section.intro && h('p', { class: 'section-text' }, section.intro)),
        preview && preview.button,
        h('div', { class: 'c-columns' }, h('div', { class: 'c-form' }, wholeInFile ? fileBox() : section.lock && data.on ? box('locked', WHILE_ON) : null, built.element), preview && preview.element),
        bar.element))), options.focus !== false);
    preview?.show(options.slide ?? section.preview, options.open && id === 'titles' ? { rule: draft.titles.find(({ rule }) => rule === options.open) } : {});
    if (options.preview) preview.open();
    if (options.bar) bar.show(options.bar);
    else if (dirty()) bar.show('dirty');
    else bar.show(null);
    if (options.check) built.check?.();
    if (options.focus !== false) built.focus?.focus();
  }

  // --- Login ---------------------------------------------------------------------------------------

  /** @param kind refused, ended, busy, or null */
  function showLogin(kind = null, { id = null, focus = true } = {}) {
    clearInterval(sessionTimer);
    version.stop();
    document.documentElement.classList.remove('has-save-bar');
    paint();
    page = { dirty: () => false };
    const { kind: icon = null, title = 'Staff console', text = null } = LOGIN[kind] ?? {};
    const login = button('Log in with vAMSYS', async () => {
      setUsable(login, false);
      const answer = await server.login();
      if (answer.error) showLogin(answer.error, answer);
      else { Object.assign(data, answer.data ?? {}); open('overview'); }
    }, { look: 'on-primary' });
    place(h('div', { class: `full-page is-login${icon === 'problem' ? ' is-refused' : ''}` }, fullStands(),
      h('div', { class: 'full-name' }, icon === 'problem' ? staffName() : data.va.name),
      h('main', null, icon && symbol(icon, 52), heading('h1', title), text && h('p', { role: icon ? 'alert' : 'status' }, text(id)), login,
        h('div', { class: 'login-help' }, h('a', { class: 'ui-link', href: '#code', onclick: (event) => { event.preventDefault(); showRecover(); } }, 'I can’t log in any more')))), focus);
  }

  /** The way in for the owner if nobody on the staff list can log in. It opens the staff list and nothing else. */
  function showRecover({ error = null, list = false, dirty: forced = false, focus = true } = {}) {
    clearInterval(sessionTimer);
    paint();
    const frame = (text, ...main) => h('div', { class: 'setup-page is-recover' },
      h('header', { class: 'start-side' }, h('div', { class: 'row' }, heading('h1', 'Staff console'), h('div', { class: 'only-phone' }, planeIcon(76, 0))), h('p', null, text), sideStand()),
      h('main', { class: 'start-main' }, h('div', { class: 'start-content' }, main)));
    if (!list) {
      page = { dirty: () => false };
      const entry = createCodeEntry({ label: 'Continue', server, onAccepted: ({ staff }) => { if (staff) data.settings = { staff }; showRecover({ list: true }); } });
      if (error) entry.show(error);
      place(frame('I can’t log in any more', h('p', { class: 'setup-text' }, 'Open your server’s files and copy the code from this file: ', code('var/setup-code.php')),
        entry.control.element, h('div', null, entry.start), entry.blocked, h('p', { class: 'fine-print' }, 'The code opens only the staff list.')), focus);
      return;
    }
    const ids = [...data.settings.staff];
    const nobody = h('div', { class: 'ui-message-place' });
    const dirty = () => forced || !same(ids, data.settings.staff);
    page = { dirty };
    const bar = createBar(async () => {
      bar.show('saving');
      if (!(await (server.saveStaff?.([...ids]) ?? server.save('staff', { staff: [...ids] })))) return bar.show('failed');
      forced = false;
      data.settings.staff = [...ids];
      return showLogin();
    }, () => { forced = false; showRecover({ list: true }); });
    const staff = createStaffList(ids, () => {
      nobody.replaceChildren(...(ids.length === 0 ? [message('warning', NO_STAFF)] : []));
      bar.show(dirty() ? 'dirty' : null);
    });
    place(frame('Only the staff list is open.', h('h2', { class: 'recover-title' }, 'Who may manage Debrief?'), staff.list, nobody, h('div', { class: 'is-narrow' }, staff.other.element), bar.element), focus);
    staff.draw();
  }

  return {
    showOverview, showSection, showLogin, showRecover,
    checkSecurity: () => runCheck(),
    beginUpdates: () => version.begin(),
    stop() { stopped.abort(); version.stop(); clearInterval(sessionTimer); document.documentElement.classList.remove('has-save-bar'); },
  };
}
