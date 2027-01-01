// The setup page: the setup code, seven steps, and the pages around them. Everything that needs
// the server goes through "server", so the demo can use a made-up one.
import { createAppearance } from './appearance.js';
import { h, s, reducedMotion } from './dom.js';
import { applyPalette, palette } from './palette.js';
import { PLANE } from './shapes.js';
import { box, button, code, field, isId, isUrl, longDate, message, planeIcon, setUsable, symbol } from './ui.js';

const STEPS = ['Server check', 'Address and privacy policy', 'Pilot API client', 'Staff', 'Airport and aircraft names', 'Look', 'Summary'];
const SCOPES = ['identity:basic', 'flights:read', 'activities:read', 'pilot:read'];
const FULL_ADDRESS = 'https://.';
const CODE_MESSAGES = {
  wrong: 'This code isn’t right. Copy it again from the file.',
  expired: 'This code has expired. Open the file again: it contains a new one.',
  many: 'Too many wrong codes were entered. Wait a minute, then try again.',
};
const RETURN_MESSAGES = {
  away: 'You were away for a while. Enter the code again to continue where you stopped.',
  elsewhere: 'The setup was continued somewhere else. Enter the code again to continue here.',
};
const BLOCKED = {
  https: ['This address isn’t secure yet.', () => 'Debrief needs HTTPS. Switch it on in your host’s settings, then open the address with https://.'],
  private: ['Your private files can be opened from the web.', () => ['Point your domain to the folder ', code('public'), ' inside the Debrief folder. If your host doesn’t allow that, ask whether .htaccess files work on your server.']],
  write: ['Debrief can’t save files.', () => ['Allow the web server to write to the folder ', code('var'), ' inside the Debrief folder. Your host can help you with that.']],
};
const LOGIN_MESSAGES = {
  client: ['problem', 'vAMSYS doesn’t know this client. Check the client ID, and ask the VA Owner whether it is activated.'],
  no_pilot: ['problem', 'Your vAMSYS account has no pilot at this VA.'],
  refused: ['note', 'You didn’t give access in vAMSYS, so nothing was added.'],
};
export const SECRET_HELP = () => ['Create a separate client in Orwell and select only ', h('strong', null, 'ops:read'), '. If you select nothing, the client gets full access. vAMSYS shows the secret only once.'];
export const TEST_MESSAGES = {
  fine: ['fine', 'It works.'],
  refused: ['problem', 'vAMSYS refused this ID and secret.'],
  silent: ['warning', 'vAMSYS didn’t answer. Try again in a minute.'],
  rights: ['problem', 'This client may do more than reading. Create one with only ops:read.'],
};
const DONE = 'It’s still off. Open the staff console, download the airport and aircraft names, and try it with your own flights.';

/** Accepts the code with or without dashes and spaces, in upper or lower case. */
export const cleanCode = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');

const stand = (className, width, height, lines, quiet, transform, widths) =>
  s('svg', { class: className, width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' },
    s('path', { d: lines, class: 'line-secondary', 'stroke-width': widths?.[0] }), s('path', { d: quiet, class: 'line-quiet', 'stroke-width': widths?.[1] }),
    s('path', { d: PLANE, class: 'stand-plane', transform }));

/**
 * @param server  what needs the server, see setup-demo.js
 * @param preview { texts, year } for the live preview
 * @param colours the neutral pair, used until the setup is done
 */
export function createSetup(root, { server, preview, colours }) {
  const values = { redirect: server.opened, privacy: '', client: '', staff: [], me: null, opsClient: '', secretSaved: null, look: { name: '', primary: '#00594f', secondary: '#ffc72c', logos: {} }, looked: false };
  let step = 1;
  const useNeutral = () => applyPalette(document.documentElement, palette(...colours));

  /** Shows a page and moves the focus to its heading, the one that is visible. */
  function show(page, focus = true) {
    root.replaceChildren(page);
    scrollTo(0, 0);
    if (!focus) return;
    const heading = [...page.querySelectorAll('[data-heading]')].find((element) => element.offsetParent !== null);
    heading?.focus();
  }
  const heading = (tag, text, props = {}) => h(tag, { tabindex: '-1', 'data-heading': true, ...props }, text);

  // --- Setup code ---------------------------------------------------------------------------

  const startPage = (intro, ...main) => h('div', { class: 'setup-page' },
    h('header', { class: 'start-side' },
      h('div', { class: 'row' }, heading('h1', 'Set up Debrief'), h('div', { class: 'only-phone' }, planeIcon(76, 0))),
      intro && h('p', null, 'Only someone with access to your server’s files can set up Debrief. That’s why we ask for a code that only you can find.'),
      h('div', { class: 'only-wide' }, stand('start-stand', 480, 420, 'M240 250 L240 420 M240 84 L240 130 M180 84 L300 84', 'M62 60 L62 420 M418 60 L418 420', 'translate(240 256) scale(8.2)'))),
    h('main', { class: 'start-main' }, h('div', { class: 'start-content' }, main)));

  /** @param reason away or elsewhere, when someone comes back */
  function showCode({ reason = null, entered = '', error = null, focus = true } = {}) {
    useNeutral();
    const control = field('Setup code', { rows: 2, value: entered, help: 'Example: K7QM-2XRD-9TLA-H4WE-P8NC-3VJS-6BYF-ZG5U', maxlength: '80', onkeydown: (event) => { if (event.key === 'Enter') { event.preventDefault(); start.click(); } } });
    control.element.classList.add('code-field');
    const start = button('Start setup', async () => {
      setUsable(start, false);
      control.say('waiting', 'Checking the code ...');
      const result = await server.checkCode(cleanCode(control.input.value));
      setUsable(start, true);
      if (!result.error) return showStep(result.step ?? step);
      control.say('problem', CODE_MESSAGES[result.error]);
      return control.input.focus();
    }, { look: 'main' });
    if (error) control.say(error === 'checking' ? 'waiting' : 'problem', error === 'checking' ? 'Checking the code ...' : CODE_MESSAGES[error]);
    if (error === 'checking') setUsable(start, false);
    const numbered = [['Open your server’s files through FTP or your host’s file manager.'], ['In the Debrief folder, open this file: ', code('var/setup-code.php')], ['Copy the code and enter it here.']];
    show(startPage(true,
      reason && box('note', RETURN_MESSAGES[reason]),
      h('ol', { class: 'numbered' }, numbered.map((text, i) => h('li', null, h('span', { 'aria-hidden': 'true' }, String(i + 1)), h('span', null, text)))),
      control.element,
      h('div', { class: 'start-actions' }, start, h('a', { class: 'ui-link', href: '../?demo' }, 'Look at the demo')),
      h('p', { class: 'fine-print' }, 'The code works for 24 hours. After that, the file contains a new one.')), focus);
  }

  function showBlocked(reason) {
    useNeutral();
    const [title, text] = BLOCKED[reason];
    const again = button('Check again', async () => {
      setUsable(again, false);
      const blocked = await server.checkBlocked();
      if (blocked) setUsable(again, true);
      else showCode();
    }, { look: 'main' });
    show(startPage(false, h('div', { class: 'blocked', role: 'alert' }, symbol('problem', 64), h('h2', null, title), h('p', { class: 'setup-text' }, text())), h('div', { class: 'start-actions' }, again)), false);
  }

  // --- The frame of every step --------------------------------------------------------------

  const stop = (number, wide) => {
    if (number < step) return h('span', { class: 'stop' }, symbol('finished', 28));
    if (number > step) return h('span', { class: 'stop' }, h('span', { class: 'stop-open' }));
    const icon = planeIcon(42, wide ? 180 : 90);
    return h('span', { class: 'stop' }, wide ? h('span', { class: 'stop-plane' }, icon) : icon);
  };
  const className = (number) => (number < step ? 'is-done' : null);
  const current = (number) => (number === step ? 'step' : null);

  /** The plane rolls from the last step to this one. */
  function roll(page, from) {
    if (reducedMotion() || from === step) return;
    for (const list of page.querySelectorAll('.track, .list')) {
      const [before, now] = [list.children[from - 1], list.children[step - 1]].map((item) => item.querySelector('.stop').getBoundingClientRect());
      if (before.width === 0) continue;
      const plane = list.children[step - 1].querySelector('.stop-plane, .plane-icon');
      plane.animate([{ transform: `translate(${before.left - now.left}px, ${before.top - now.top}px)` }, { transform: 'none' }], { duration: 600, easing: 'ease-in-out' });
    }
  }

  /**
   * @param check returns the first wrong control, or null. "Continue" stops there.
   * @param skip  label of the button that leaves a step out
   */
  function stepPage(title, body, { next = 'Continue', onNext, skip = null, onSkip, check = () => null }) {
    const go = button(next, async () => {
      const wrong = check();
      if (wrong) return (wrong.input ?? wrong).focus();
      await onNext();
      return undefined;
    }, { look: 'main is-next' });
    const back = button('Back', () => (step === 1 ? showCode() : showStep(step - 1)));
    const page = h('div', { class: 'setup-page' },
      h('header', { class: 'steps-side' },
        s('svg', { class: 'steps-curve', viewBox: '0 0 360 220', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
          s('path', { class: 'fill-secondary', d: 'M0 150 C120 142 250 104 360 20 L360 220 L0 220 Z' }), s('path', { class: 'fill-white', d: 'M0 130 C120 122 242 86 360 -4 L360 20 C250 104 120 142 0 150 Z' })),
        h('div', null,
          h('div', { class: 'steps-top' }, h('span', null, 'Debrief setup'), h('span', { class: 'only-phone' }, `Step ${step} of 7`)),
          h('ol', { class: 'track only-phone' }, STEPS.map((name, i) =>
            h('li', { class: className(i + 1), 'aria-current': current(i + 1), 'aria-label': `${name}: ${i + 1 < step ? 'finished' : i + 1 === step ? 'current step' : 'open'}` }, stop(i + 1, false)))),
          heading('h1', title, { class: 'only-phone' }),
          h('p', { class: 'only-wide', 'aria-label': `Step ${step} of 7` }, h('span', { class: 'step-number', 'aria-hidden': 'true' }, h('span', null, 'Step'), h('strong', null, String(step)), h('span', null, 'of 7'))))),
      h('main', { class: 'step-main' }, h('div', { class: 'step-width' },
        heading('h1', title, { class: 'only-wide' }),
        h('div', { class: 'step-body' }, body),
        h('footer', { class: 'step-footer' },
          h('div', { class: skip ? 'step-buttons has-skip' : 'step-buttons' }, back, skip && button(skip, onSkip), go),
          h('p', { class: 'fine-print' }, 'Your progress is saved. To come back later, enter the setup code again.')))));
    // The list of steps comes last in the tab order: after the step itself.
    page.append(h('nav', { class: 'only-wide list-place', 'aria-label': 'Steps' }, h('ol', { class: 'list' }, STEPS.map((name, i) =>
      h('li', { class: className(i + 1), 'aria-current': current(i + 1) }, stop(i + 1, true), i + 1 < step ? h('button', { type: 'button', onclick: () => showStep(i + 1) }, name) : h('span', null, name))))));
    return { page, go };
  }

  function showStep(number, { focus = true, state = {} } = {}) {
    const from = step;
    step = number;
    useNeutral();
    const { page, started } = [serverStep, connectStep, clientStep, staffStep, namesStep, lookStep, summaryStep][number - 1](state);
    show(page, focus);
    roll(page, from);
    started?.();
  }
  const save = async (part) => {
    await server.save(part);
    showStep(step + 1);
  };

  // --- Steps --------------------------------------------------------------------------------

  function serverStep({ rows = null } = {}) {
    const list = h('ul', { class: 'check-rows' });
    const again = button('Check again', () => run());
    const { page, go } = stepPage('Is your server ready?', [list, h('div', null, again)], { onNext: () => save('server') });
    const draw = (results) => {
      list.replaceChildren(...results.map(({ name, kind, text }) => h('li', { class: kind === 'problem' || kind === 'warning' ? 'needs-care' : null }, symbol(kind, 28), h('div', null, h('strong', null, name), h('span', null, text)))));
      setUsable(go, !results.some(({ kind }) => kind === 'problem' || kind === 'waiting'));
      setUsable(again, !results.some(({ kind }) => kind === 'waiting'));
    };
    const run = async () => {
      draw(server.checks.map((name) => ({ name, kind: 'waiting', text: 'Checking ...' })));
      draw(await server.checkServer());
    };
    return { page, started: rows ? () => draw(rows) : run };
  }

  function connectStep({ copied = false, check: show = false } = {}) {
    const copy = button(copied ? 'Copied' : 'Copy', async () => {
      await navigator.clipboard?.writeText(redirect.input.value).catch(() => {});
      copy.textContent = 'Copied';
      copy.removeAttribute('aria-label');
    }, { 'aria-label': copied ? null : 'Copy the redirect URI' });
    const redirect = field('Redirect URI', { value: values.redirect, help: 'This is the address you opened. Is it the final one?', hideHelp: true, required: true, beside: copy, oninput: (value) => {
      values.redirect = value.trim();
      copy.textContent = 'Copy';
      if (isUrl(values.redirect)) checkRedirect();
    } });
    redirect.element.classList.add('is-address');
    const privacy = field('Privacy policy link', { value: values.privacy, help: 'Your public privacy policy. It must already mention Debrief.', required: true, oninput: (value) => { values.privacy = value.trim(); if (isUrl(values.privacy)) privacy.say(null); } });
    const checkRedirect = () => {
      if (!isUrl(values.redirect)) redirect.say('problem', `This must be a full address that starts with ${FULL_ADDRESS}`);
      else if (values.redirect !== server.opened) redirect.say('warning', 'This isn’t the address you opened. Logins will fail if it’s wrong.');
      else redirect.say(null);
      return isUrl(values.redirect);
    };
    const checkPrivacy = () => {
      privacy.say(isUrl(values.privacy) ? null : 'problem', isUrl(values.privacy) ? null : `Enter a full address that starts with ${FULL_ADDRESS}`);
      return isUrl(values.privacy);
    };
    const check = () => [[redirect, checkRedirect()], [privacy, checkPrivacy()]].find(([, fine]) => !fine)?.[0] ?? null;
    const { page } = stepPage('Connect Debrief to vAMSYS', [
      h('p', { class: 'setup-text' }, 'In Orwell, open ', h('strong', null, 'Settings > API'), ' and create a Pilot API client. vAMSYS asks for these things:'),
      redirect.element, privacy.element,
      h('div', null, h('div', { class: 'ui-label' }, 'Scopes to tick in Orwell'), h('ul', { class: 'scopes' }, SCOPES.map((scope) => h('li', null, symbol('fine', 22), scope))),
        h('p', { class: 'fine-print' }, 'Leave everything else empty, especially scopes that end in ', h('strong', null, ':write'), '.')),
      box('note', 'The VA Owner must then select “Attest & Activate” in Orwell. Nobody else can do that.'),
    ], { check, onNext: () => save('connect') });
    return { page, started: () => (show ? check() : checkRedirect()) };
  }

  function clientStep({ check: show = false } = {}) {
    const id = field('Client ID', { value: values.client, width: 'is-short', numeric: true, required: true, help: 'You find it in Orwell. This client has no secret.', oninput: (value) => { values.client = value.trim(); if (isId(values.client)) id.say(null); } });
    const check = () => {
      if (isId(values.client)) return null;
      id.say('problem', values.client === '' ? 'The client ID is missing.' : 'The client ID is a number.');
      return id;
    };
    const { page } = stepPage('Enter the client ID', id.element, { check, onNext: () => save('client') });
    return { page, started: () => show && check() };
  }

  function staffStep({ login: shown = null, wrong = null } = {}) {
    const result = h('div', { class: 'ui-message-place' });
    const say = (kind, text) => result.replaceChildren(...(kind ? [message(kind, text)] : []));
    const list = h('ul', { class: 'pilot-ids', 'aria-label': 'Pilot IDs' });
    const login = button('Log in with vAMSYS to add yourself', async () => {
      waiting();
      const answer = await server.login();
      setUsable(login, true);
      if (answer.error) return say(...LOGIN_MESSAGES[answer.error]);
      values.me = answer.id;
      if (!values.staff.includes(answer.id)) values.staff.push(answer.id);
      return draw();
    });
    const waiting = () => {
      setUsable(login, false);
      say('waiting', 'Waiting for the login ...');
    };
    const add = () => {
      if (!isId(other.input.value)) {
        other.say('problem', 'A pilot ID is a whole number.');
        return other.input.focus();
      }
      const id = Number(other.input.value.trim());
      if (!values.staff.includes(id)) values.staff.push(id);
      other.input.value = '';
      other.say(null);
      draw();
      return other.input.focus();
    };
    const other = field('Add another pilot ID', { value: wrong ?? '', numeric: true, beside: button('Add', add), oninput: () => other.say(null), onkeydown: (event) => { if (event.key === 'Enter') add(); } });
    function draw() {
      list.hidden = values.staff.length === 0;
      list.replaceChildren(...values.staff.map((id, i) => h('li', null, h('span', null, String(id)), button('Remove', () => {
        values.staff.splice(i, 1);
        if (id === values.me) values.me = null;
        draw();
        // The next entry, or the field if nobody is left.
        (list.children[Math.min(i, values.staff.length - 1)]?.querySelector('button') ?? other.input).focus();
      }, { look: 'small', 'aria-label': `Remove ${id}` }))));
      if (values.staff.length === 0) say('warning', 'Without staff, nobody can turn Debrief on. Add at least one person.');
      else say(values.me ? 'fine' : null, `You’re on the list. Your pilot ID is ${values.me}.`);
    }
    login.classList.add('full-on-phone');
    const { page } = stepPage('Who may manage Debrief?', [
      h('p', { class: 'setup-text' }, 'Staff turn Debrief on and off and change its look. They can’t see other pilots’ data.'),
      login, result, list, h('div', { class: 'is-narrow' }, other.element),
    ], { onNext: () => save('staff') });
    return { page, started() {
      draw();
      if (shown === 'waiting') waiting();
      else if (shown) say(...LOGIN_MESSAGES[shown]);
      if (wrong) other.say('problem', 'A pilot ID is a whole number.');
    } };
  }

  function namesStep({ test: shown = null, secret: typed = '' } = {}) {
    const id = field('Client ID', { value: values.opsClient, width: 'is-short', numeric: true, oninput: (value) => { values.opsClient = value.trim(); id.say(null); } });
    // The secret stays in this field only. It is never kept in "values", so no other step can show it.
    const secret = field('Secret', { type: 'password', value: typed, help: SECRET_HELP(), oninput: () => secret.say(null) });
    const place = h('div');
    const result = h('div', { class: 'ui-message-place' });
    const say = (kind, text) => result.replaceChildren(...(kind ? [message(kind, text)] : []));
    const test = button('Test', async () => {
      const wrong = check(true);
      if (wrong) return wrong.input.focus();
      testing();
      const answer = await server.testSecret(values.opsClient, values.secretSaved ? null : secret.input.value);
      setUsable(test, true);
      return say(...TEST_MESSAGES[answer]);
    });
    const testing = () => {
      setUsable(test, false);
      say('waiting', 'Testing ...');
    };
    function draw() {
      place.replaceChildren(values.secretSaved
        ? h('div', { class: 'saved-secret' }, h('div', { class: 'ui-label' }, 'Secret'), h('div', null, h('span', null, symbol('locked'), `Saved on ${longDate(values.secretSaved)}`), h('div', { class: 'button-row' },
          button('Replace', () => { values.secretSaved = null; draw(); secret.input.focus(); }, { look: 'small', 'aria-label': 'Replace the secret' }),
          button('Remove', async () => { await server.removeSecret(); values.secretSaved = null; values.opsClient = ''; id.input.value = ''; draw(); id.input.focus(); }, { look: 'small', 'aria-label': 'Remove the secret' }))))
        : secret.element);
    }
    /** Both or neither; a test needs both. */
    const check = (both = false) => {
      const hasSecret = values.secretSaved !== null || secret.input.value !== '';
      if (values.opsClient !== '' && !isId(values.opsClient)) { id.say('problem', 'The client ID is a number.'); return id; }
      if (values.opsClient === '' && (hasSecret || both)) { id.say('problem', 'The client ID is missing.'); return id; }
      if (!hasSecret && (values.opsClient !== '' || both)) { secret.say('problem', 'The secret is missing.'); return secret; }
      return null;
    };
    draw();
    const { page } = stepPage('Add airport and aircraft names', [
      h('p', { class: 'setup-text' }, 'vAMSYS gives pilots only numbers for airports and aircraft. With an Operations API client, Debrief downloads their names and positions once. Without it, some slides, such as the map, are left out.'),
      id.element, place, h('div', { class: 'button-row' }, test, result),
    ], {
      check,
      skip: values.secretSaved ? null : 'Skip this step',
      onSkip: () => { values.opsClient = ''; secret.input.value = ''; showStep(step + 1); },
      onNext: async () => {
        if (secret.input.value !== '') {
          values.secretSaved = await server.saveSecret(secret.input.value);
          secret.input.value = '';
        }
        await save('names');
      },
    });
    return { page, started() {
      if (shown === 'testing') testing();
      else if (shown) say(...TEST_MESSAGES[shown]);
    } };
  }

  function lookStep({ check: show = false } = {}) {
    const look = createAppearance(values.look, preview);
    const check = () => {
      if (values.look.name.trim() === '') {
        look.name.say('problem', 'Enter the name of your VA. Pilots see it on the first screen.');
        return look.name;
      }
      return look.wrongColour() ?? null;
    };
    const { page } = stepPage('Make it yours', look.element, {
      check,
      skip: 'Skip colours and logos',
      onSkip: () => {
        // The name is needed in any case.
        const wrong = check();
        if (wrong === look.name) return look.name.input.focus();
        Object.assign(values.look, { primary: colours[0], secondary: colours[1], logos: {} });
        values.looked = false;
        return save('look');
      },
      onNext: () => { values.looked = true; return save('look'); },
    });
    return { page, started: () => show && check() };
  }

  function summaryStep({ check: shown = null } = {}) {
    const { look } = values;
    const logos = [look.logos.light && 'light', look.logos.dark && 'dark'].filter(Boolean).join(' and ');
    const colour = (value) => h('span', { class: 'colour', vars: { colour: value } }, value.toUpperCase());
    const rows = [
      ['Redirect URI', values.redirect, 2], ['Privacy policy link', values.privacy, 2], ['Pilot API client ID', values.client, 3], ['Staff', values.staff.join(', ') || 'Nobody yet', 4],
      ['Operations API client ID', values.opsClient || 'Not set', 5], ['Operations API secret', values.secretSaved ? `Saved on ${longDate(values.secretSaved)}` : 'Not set', 5],
      ['VA name', look.name, 6], ['Colours', values.looked ? [colour(look.primary), ' ', colour(look.secondary)] : 'Not set', 6], ['Logos', logos ? logos[0].toUpperCase() + logos.slice(1) : 'Not set', 6],
    ];
    const place = h('div');
    const { page, go } = stepPage('Ready?', [
      h('dl', { class: 'entered' }, rows.map(([name, value, target]) => h('div', null, h('div', null, h('dt', null, name), h('dd', null, value)), button('Change', () => showStep(target), { look: 'small', 'aria-label': `Change: ${name}` })))),
      place,
      h('p', { class: 'setup-text' }, 'Debrief stays off. You can test it first and turn it on when you’re ready.'),
    ], { next: 'Finish setup', onNext: async () => { await server.finish(); showDone(); } });
    const draw = (result) => {
      place.replaceChildren(result === 'running' ? box('waiting', 'Security check is running ...') : result === 'fine' ? box('fine', 'All checks passed.')
        : box('problem', 'Your private files can be opened from the web. Point your domain to the folder “public” inside the Debrief folder.', button('Check again', run)));
      setUsable(go, result === 'fine');
    };
    const run = async () => {
      draw('running');
      draw(await server.securityCheck());
    };
    return { page, started: shown ? () => draw(shown) : run };
  }

  // --- Full pages -----------------------------------------------------------------------------

  const openConsole = () => button('Open the staff console', () => { location.href = server.console; }, { look: 'on-primary' });
  /** The only page of the setup in the VA's own colours. */
  function showDone(focus = true) {
    applyPalette(document.documentElement, palette(values.look.primary, values.look.secondary));
    const curve = (className, box, area, line) => s('svg', { class: `curve ${className}`, viewBox: box, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path', { class: 'fill-secondary', d: area }), s('path', { class: 'fill-white', d: line }));
    const plane = planeIcon(150, 48);
    plane.classList.add('done-plane');
    show(h('div', { class: 'full-page is-done-page' },
      curve('only-wide', '0 0 1280 900', 'M560 900 C820 830 1100 560 1280 150 L1280 900 Z', 'M500 900 C780 820 1080 520 1280 60 L1280 150 C1100 560 820 830 560 900 Z'),
      curve('only-phone', '0 0 390 844', 'M0 330 C130 314 270 230 390 60 L390 0 L0 0 Z', 'M0 330 C130 314 270 230 390 60 L390 98 C270 270 130 354 0 370 Z'),
      plane, h('div', { class: 'full-name' }, values.look.name),
      h('main', null, heading('h1', 'Debrief is set up.'), h('p', null, DONE), openConsole())), focus);
  }
  function showClosed(kind, focus = true) {
    useNeutral();
    const damaged = kind === 'damaged';
    show(h('div', { class: 'full-page' },
      stand('stand-wide only-wide', 560, 900, 'M280 150 L280 900 M190 150 L370 150', 'M40 110 L40 850 M520 110 L520 850', 'translate(280 450) scale(12)', [12, 5]),
      stand('stand-phone only-phone', 390, 400, 'M195 78 L195 400 M145 78 L245 78', 'M44 96 L44 380 M346 96 L346 380', 'translate(195 222) scale(7)', [7, 3]),
      h('div', { class: 'full-name' }, 'Debrief'),
      h('main', null, damaged && symbol('problem', 52), heading('h1', damaged ? 'The settings can’t be read.' : 'The setup is finished.'),
        h('p', null, damaged ? 'Pilots see the closed screen. Restore the folder “var” from your host’s latest backup, then reload this page.' : 'Change settings in the staff console.'),
        !damaged && openConsole())), focus);
  }

  return { values, showCode, showBlocked, showStep, showDone, showClosed };
}
