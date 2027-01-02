// The "Version" row of the staff console, the band for a withdrawn version, and the dialogs for
// installing a version and going back. What really happens is up to "server", see console-demo.js.
import { matchBrowser } from './browser-bar.js';
import { h, reducedMotion } from './dom.js';
import { ask, box, button, longDate, message, planeIcon, setUsable, symbol } from './ui.js';

const STEPS = ['Checking', 'Downloading', 'Saving a copy of your settings', 'Switching', 'Testing'];

/**
 * Release notes are plain text from GitHub. Only headings and lists are recognised. Everything
 * else, such as links or HTML, stays visible as the text it is.
 * @returns {Array<{ type: 'heading' | 'text', text: string } | { type: 'list', items: string[] }>}
 */
export function readNotes(notes) {
  const parts = [];
  let open = false; // whether the next line can continue the last part
  for (const line of String(notes ?? '').split(/\r\n|\r|\n/)) {
    const text = line.trim();
    const last = parts.at(-1);
    const heading = text.match(/^#{1,6}\s+(.+?)(?:\s+#+)?$/);
    const item = text.match(/^[-*+]\s+(.+)$/);
    if (text === '') {
      open = false;
    } else if (heading) {
      parts.push({ type: 'heading', text: heading[1] });
      open = false;
    } else if (item) {
      if (last?.type === 'list') last.items.push(item[1]);
      else parts.push({ type: 'list', items: [item[1]] });
      open = true;
    } else if (open && last.type === 'list') {
      last.items[last.items.length - 1] += ` ${text}`;
    } else if (open) {
      last.text += ` ${text}`;
    } else {
      parts.push({ type: 'text', text });
      open = true;
    }
  }
  return parts;
}

const scrollBox = (label, className, ...content) => h('div', { class: `scroll-box ${className}`, role: 'region', 'aria-label': label, tabindex: '0' }, content);
function notesBox(notes) {
  const parts = readNotes(notes);
  return parts.length > 0 && scrollBox('Release notes', 'is-notes', parts.map(({ type, text, items }) =>
    (type === 'heading' ? h('h3', null, text) : type === 'text' ? h('p', null, text) : h('ul', null, items.map((item) => h('li', null, item))))));
}
const filesBox = (files) => scrollBox('File names', 'is-files', h('ul', null, files.map((file) => h('li', null, file))));

/** The steps of an installation, with the plane at the current one. */
function createSteps(start) {
  const list = h('ol', { class: 'install-steps' });
  const live = h('div', { class: 'sr-only', role: 'status' });
  let current = start;
  const stop = (i) => (i < current ? symbol('finished', 28) : h('span', { class: i === current ? 'install-plane' : 'install-open' }, i === current && planeIcon(42, 180)));
  function draw() {
    list.replaceChildren(...STEPS.map((name, i) => h('li', { class: i < current ? 'is-done' : null, 'aria-current': i === current ? 'step' : null }, h('span', { class: 'install-stop' }, stop(i)), h('span', null, name))));
  }
  draw();
  return {
    element: [list, live],
    /** Screen readers hear each step when it starts. */
    go(step) {
      const from = current;
      current = step;
      live.textContent = STEPS[step];
      if (step === from) return;
      draw();
      if (reducedMotion()) return;
      const [before, now] = [from, step].map((i) => list.children[i].getBoundingClientRect().top);
      list.querySelector('.install-plane').animate([{ transform: `translateY(${before - now}px)` }, { transform: 'none' }], { duration: 600, easing: 'ease-in-out' });
    },
  };
}

/**
 * @param data     the data of the console. data.version has: installed, state (current, checking, new, withdrawn, failed, off
 *                 or dev), checked { day, time }, latest and back (a release or null), due if nobody has looked today,
 *                 and interrupted { version, step, switched } or null.
 *                 A release has: version, notes, zip, security, privacy, manual, and php { needs, has } if PHP is too old.
 * @param onClosed gets called after a dialog if nothing has the focus any more
 */
export function createVersion({ server, data, onClosed }) {
  const text = h('div');
  const control = h('div', { class: 'button-line' });
  const bandPlace = h('div');
  const again = button('Check now', check);
  let asking = false;
  let dialog = null;
  let isNew = false; // another version is installed than the one this page comes from

  // --- The row and the band ---------------------------------------------------------------------

  const withdrawn = ({ installed, latest, back }) => (latest ? `Version ${installed} was withdrawn. Please install version ${latest.version}.`
    : back ? `Version ${installed} was withdrawn. Please go back to version ${back.version}.`
    : `Version ${installed} was withdrawn, and no earlier version is safe. Keep Debrief off until a new version appears.`);
  const checkedAt = ({ day, time }) => `${day === data.today ? 'today' : longDate(day)} at ${time}`;
  /** What to do about a new or a withdrawn version. A fixed newer one is better than going back. */
  const wayOut = (look) => {
    const { latest, back } = data.version;
    return latest ? button('See what’s new', () => askFirst(latest), { look }) : back && button(`Go back to ${back.version}`, () => askFirst(back, true), { look });
  };
  // The place around them already announces changes, and the band announces a withdrawn version.
  const line = (kind, words) => message(kind, words, { role: null });

  function draw() {
    const { version } = data;
    const { installed, latest } = version;
    const checking = asking || version.state === 'checking';
    const isWithdrawn = version.state === 'withdrawn';
    setUsable(again, !checking && !['off', 'dev'].includes(version.state));
    text.setAttribute('aria-live', isWithdrawn && !checking ? 'off' : 'polite');
    text.replaceChildren(checking ? line('waiting', 'Checking for a new version ...') : {
      current: () => `Version ${installed}. Up to date, checked ${checkedAt(version.checked)}.`,
      new: () => (latest.security ? line('warning', `Version ${latest.version} fixes a security problem. Please install it soon.`) : h('span', { class: 'c-news' }, `Version ${latest.version} is available. You have ${installed}.`)),
      withdrawn: () => line('problem', withdrawn(version)),
      failed: () => `Version ${installed}. Couldn’t check for updates. That can happen on shared hosting. Try again later.`,
      off: () => `Version ${installed}. Updates are switched off in the protected settings.`,
      dev: () => 'This is a development copy. It can’t be updated here.',
    }[version.state]());
    // "Check now" stays in the page, so that it keeps the focus.
    if (!again.isConnected) control.replaceChildren(again);
    while (again.nextSibling) again.nextSibling.remove();
    const next = !checking && (isWithdrawn || version.state === 'new') ? wayOut('main') : null;
    if (next) control.append(next);
    drawBand();
  }
  function drawBand() {
    const { version } = data;
    if (version.state !== 'withdrawn') return bandPlace.replaceChildren();
    const words = withdrawn(version);
    // The same band moves from page to page, and is announced only the first time.
    if (bandPlace.querySelector('p')?.textContent === words) return bandPlace.firstChild.removeAttribute('role');
    return bandPlace.replaceChildren(h('div', { class: 'c-band', role: 'alert' }, h('div', null, symbol('problem', 48), h('p', null, words)), wayOut('band')));
  }
  async function check() {
    asking = true;
    draw();
    const found = await server.checkVersion();
    asking = false;
    Object.assign(data.version, found);
    draw();
    matchBrowser(); // a band can be new at the top
  }

  // --- Dialogs ------------------------------------------------------------------------------------

  /** Shows something in the dialog, which stays the same from the question to the result. */
  function show({ icon = null, title, body = [], buttons = [], locked = false }) {
    if (!dialog) {
      const mine = h('dialog', { class: 'ui-dialog', 'aria-labelledby': 'version-title', oncancel: (event) => { if (mine.dataset.locked) event.preventDefault(); }, onclose: () => {
        if (mine !== dialog) return;
        // Some browsers close it at the second try, whatever the page says.
        if (mine.dataset.locked) { mine.showModal(); mine.querySelector('h2').focus(); return; }
        stop();
        if (isNew && server.afterInstall) { server.afterInstall(); return; }
        if (document.activeElement === document.body) (again.isConnected ? again.focus() : onClosed());
      } });
      dialog = mine;
      document.body.append(dialog);
    }
    if (locked) dialog.dataset.locked = 'true';
    else delete dialog.dataset.locked;
    dialog.setAttribute('closedby', locked ? 'none' : 'closerequest');
    dialog.replaceChildren(...[icon && h('div', { class: 'dialog-symbol' }, symbol(icon, 48)), h('h2', { id: 'version-title', tabindex: '-1' }, title),
      h('div', { class: 'dialog-body' }, body, buttons.length > 0 && h('div', { class: 'button-line' }, buttons))].filter(Boolean));
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector('h2').focus();
  }
  const close = () => dialog?.close();
  const closeButton = (look = 'main') => button('Close', close, { look });
  const calm = (words) => h('p', { class: 'is-calm' }, words);

  /** The question before installing or going back. */
  function askFirst(release, back = false) {
    const warning = (title, more) => more && box('warning', [title, h('span', { class: 'box-more' }, more)]);
    const blocked = release.php ? `Needs PHP ${release.php.needs}. Your server has ${release.php.has}, so this version can’t be installed yet.` : data.on ? 'Turn Debrief off first.' : null;
    const go = button(back ? 'Go back' : 'Install', () => install(release), { look: 'main' });
    setUsable(go, blocked === null);
    show({
      title: back ? `Go back to version ${release.version}?` : `Install version ${release.version}?`,
      body: [
        notesBox(release.notes), warning('Your privacy policy needs a change first:', release.privacy), warning('After installing, you need to do something:', release.manual),
        back && calm('Your settings stay as they are.'), blocked ? box('problem', blocked) : calm('Debrief stays off afterwards, so you can test it first.'),
      ],
      buttons: [button('Cancel', close), go],
    });
  }

  /** @param interrupted where it continues after an interruption, or null */
  async function install(release, interrupted = null) {
    const step = interrupted?.step ?? 0;
    const steps = createSteps(step);
    show({ title: `Installing version ${release.version}`, body: [steps.element, h('p', { class: 'is-strong' }, 'Keep this page open.')], locked: true });
    const mine = dialog;
    steps.go(step);
    const answer = await server.install(release.version, (now) => { if (mine === dialog) steps.go(now); }, interrupted);
    if (mine === dialog) finish(answer, release);
  }
  async function undo(release, interrupted) {
    const mine = dialog;
    dialog.querySelectorAll('button').forEach((one) => setUsable(one, false));
    const answer = await server.undoInstall(interrupted);
    if (mine === dialog) finish(answer, release);
  }
  /** @param answer result: one of RESULTS; version: what changed in data.version; reason and files for some results */
  function finish({ version = {}, ...answer }, release) {
    Object.assign(data.version, version);
    isNew = ['installed', 'files'].includes(answer.result);
    draw();
    showResult(answer, release);
  }

  const RESULTS = {
    installed: (answer, { version }) => ({ icon: 'fine', title: `Version ${version} is installed.`, body: [h('p', null, 'Debrief is off. Test it with “View my Debrief”, then turn it on.')], buttons: [closeButton()] }),
    files: ({ files }) => ({ icon: 'note', title: 'Installed, but these files were changed or are unknown, so they were left alone:', body: [filesBox(files)], buttons: [closeButton()] }),
    undone: ({ reason = '' }) => ({ icon: 'warning', title: `That didn’t work, so version ${data.version.installed} is back.`, body: [h('p', null, `Your settings are unchanged. ${reason}`.trim())], buttons: [closeButton()] }),
    fake: () => ({ icon: 'problem', title: 'This download isn’t genuine, so nothing was installed.', body: [h('p', null, 'Don’t install it by hand either. Please report it.')], buttons: [closeButton()] }),
    readonly: (answer, release) => ({ icon: 'note', title: 'Your server doesn’t let Debrief change its own files.', body: [h('p', null, 'Install the new version by hand.')], buttons: [closeButton('line'), button('Show me how', () => showResult({ result: 'hand' }, release), { look: 'main' })] }),
    hand: (answer, { version, zip }) => ({
      title: `Install version ${version} by hand`,
      body: [h('ol', { class: 'hand-steps' }, [
        `Download the ZIP of version ${version} from GitHub.`, 'Unpack it on your computer.',
        'Upload its contents over the Debrief folder. Never delete the folders “custom” and “var”: they hold your settings.', 'Open the staff console and run the security check.',
      ].map((step, i) => h('li', null, h('span', { 'aria-hidden': 'true' }, String(i + 1)), h('span', null, step))))],
      buttons: [closeButton('line'), button('Download the ZIP', () => server.downloadZip(zip), { look: 'main' })],
    }),
    // It has to be finished one way or the other, so this can't be closed.
    interrupted: (state, release) => ({ icon: 'warning', title: 'The last update was interrupted.', locked: true, buttons: [button('Undo', () => undo(release, state)), button('Continue', () => install(release, state), { look: 'main' })] }),
  };
  const showResult = (answer, release) => show(RESULTS[answer.result](answer, release));

  /** When the console opens: an interrupted update comes first. Otherwise it looks for a new version, at most once a day. */
  function begin() {
    const { interrupted, due } = data.version;
    data.version.due = false;
    if (interrupted) showResult({ result: 'interrupted', ...interrupted }, { version: interrupted.version });
    else if (due) check();
  }
  /** Asks before Debrief is turned on with a withdrawn version. */
  const mayTurnOn = async () => data.version?.state !== 'withdrawn' || ask('Turn Debrief on anyway?', withdrawn(data.version), 'Turn on');

  function stop() {
    const old = dialog;
    dialog = null;
    old?.remove();
  }

  return { text, control, band: bandPlace, draw, drawBand, begin, mayTurnOn, askFirst, install, showResult, stop };
}
