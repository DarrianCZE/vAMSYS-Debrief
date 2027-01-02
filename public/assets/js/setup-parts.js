// What the setup page and the staff console both need: the setup code, the staff list, the secret
// for the airline data, and the picture of a parked plane.
import { h, s } from './dom.js';
import { PLANE } from './shapes.js';
import { button, field, isId, message, setUsable } from './ui.js';

export const PRIVATE_FILES = 'Your private files can be opened from the web. Point your domain to the folder “public” inside the Debrief folder.';
export const CODE_MESSAGES = {
  wrong: 'This code isn’t right. Copy it again from the file.',
  expired: 'This code has expired. Open the file again: it contains a new one.',
  many: 'Too many wrong codes were entered. Wait a minute, then try again.',
  open: PRIVATE_FILES,
};
const SECRET_HELP = () => ['Create a separate client in Orwell and select only ', h('strong', null, 'ops:read'), '. If you select nothing, the client gets full access. vAMSYS shows the secret only once.'];
export const TEST_MESSAGES = {
  fine: ['fine', 'It works.'],
  refused: ['problem', 'vAMSYS refused this ID and secret.'],
  silent: ['warning', 'vAMSYS didn’t answer. Try again in a minute.'],
  rights: ['problem', 'This client may do more than reading. Create one with only ops:read.'],
};
export const FULL_ADDRESS = 'https://.';
export const PRIVACY_ERROR = `Enter a full address that starts with ${FULL_ADDRESS}`;
export const NO_STAFF = 'Without staff, nobody can turn Debrief on. Add at least one person.';
export const clientError = (value) => (isId(value) ? null : value.trim() === '' ? 'The client ID is missing.' : 'The client ID is a number.');

/** Accepts the code with or without dashes and spaces, in upper or lower case. */
export const cleanCode = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * The field for the setup code and the button that checks it.
 * @param onAccepted gets the server's answer
 */
export function createCodeEntry({ label, server, entered = '', onAccepted }) {
  const control = field('Setup code', { rows: 2, value: entered, help: 'Example: K7QM-2XRD-9TLA-H4WE-P8NC-3VJS-6BYF-ZG5U', maxlength: '80', onkeydown: (event) => { if (event.key === 'Enter') { event.preventDefault(); start.click(); } } });
  control.element.classList.add('code-field');
  const start = button(label, async () => {
    show('checking');
    const result = await server.checkCode(cleanCode(control.input.value));
    setUsable(start, true);
    if (!result.error) return onAccepted(result);
    show(result.error);
    return control.input.focus();
  }, { look: 'main' });
  /** @param state checking, wrong, expired or many */
  function show(state) {
    setUsable(start, state !== 'checking');
    control.say(state === 'checking' ? 'waiting' : 'problem', state === 'checking' ? 'Checking the code ...' : CODE_MESSAGES[state]);
  }
  // In the console, the code is written only now, and only if nobody can open that folder from the web.
  const blocked = h('div', { class: 'ui-message-place' });
  server.prepareCode?.().then((fine) => { if (!fine) blocked.replaceChildren(message('problem', PRIVATE_FILES)); });
  return { control, start, show, blocked };
}

/** A list of pilot IDs and the field that adds one. "ids" is changed in place. */
export function createStaffList(ids, onChange) {
  const list = h('ul', { class: 'pilot-ids', 'aria-label': 'Pilot IDs' });
  const add = () => {
    if (!isId(other.input.value)) {
      other.say('problem', 'A pilot ID is a whole number.');
      return other.input.focus();
    }
    const id = Number(other.input.value.trim());
    if (!ids.includes(id)) ids.push(id);
    other.input.value = '';
    other.say(null);
    draw();
    return other.input.focus();
  };
  const other = field('Add another pilot ID', { numeric: true, beside: button('Add', add), oninput: () => other.say(null), onkeydown: (event) => { if (event.key === 'Enter') add(); } });
  function draw() {
    list.hidden = ids.length === 0;
    list.replaceChildren(...ids.map((id, i) => h('li', null, h('span', null, String(id)), button('Remove', () => {
      ids.splice(i, 1);
      draw();
      // The next entry, or the field if nobody is left.
      (list.children[Math.min(i, ids.length - 1)]?.querySelector('button') ?? other.input).focus();
    }, { look: 'small', 'aria-label': `Remove ${id}` }))));
    onChange();
  }
  return { list, other, draw };
}

/**
 * Client ID, secret and "Test". The secret stays in its field only. It is never kept anywhere else, so nothing can show it.
 * @param values { opsClient, secretSaved }, changed in place
 */
export function createSecretForm(values, server, typed = '') {
  const id = field('Client ID', { value: values.opsClient, width: 'is-short', numeric: true, oninput: (value) => { values.opsClient = value.trim(); id.say(null); } });
  const secret = field('Secret', { type: 'password', value: typed, help: SECRET_HELP(), oninput: () => secret.say(null) });
  const result = h('div', { class: 'ui-message-place' });
  const say = (kind, text) => result.replaceChildren(...(kind ? [message(kind, text)] : []));
  const test = button('Test', async () => {
    const wrong = check(true);
    if (wrong) return wrong.input.focus();
    show('testing');
    const answer = await server.testSecret(values.opsClient, values.secretSaved ? null : secret.input.value);
    return show(answer);
  });
  /** @param state testing, or one of the results */
  function show(state) {
    setUsable(test, state !== 'testing');
    if (state === 'testing') say('waiting', 'Testing ...');
    else say(...TEST_MESSAGES[state]);
  }
  /** Both or neither; a test needs both. */
  function check(both = false) {
    const hasSecret = values.secretSaved !== null || secret.input.value !== '';
    if ((values.opsClient !== '' || hasSecret || both) && clientError(values.opsClient)) {
      id.say('problem', clientError(values.opsClient));
      return id;
    }
    if (!hasSecret && (values.opsClient !== '' || both)) {
      secret.say('problem', 'The secret is missing.');
      return secret;
    }
    return null;
  }
  return { id, secret, test, result, show, say, check };
}

/** A parked plane with the lead-in line, seen from above. */
export const stand = (className, width, height, lines, quiet, transform, widths) =>
  s('svg', { class: className, width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' },
    s('path', { d: lines, class: 'line-secondary', 'stroke-width': widths?.[0] }), s('path', { d: quiet, class: 'line-quiet', 'stroke-width': widths?.[1] }),
    s('path', { d: PLANE, class: 'stand-plane', transform }));
/** For a full page: on the right of a wide window, or at the top of a phone. */
export const fullStands = () => [
  stand('stand-wide only-wide', 560, 900, 'M280 150 L280 900 M190 150 L370 150', 'M40 110 L40 850 M520 110 L520 850', 'translate(280 450) scale(12)', [12, 5]),
  stand('stand-phone only-phone', 390, 400, 'M195 78 L195 400 M145 78 L245 78', 'M44 96 L44 380 M346 96 L346 380', 'translate(195 222) scale(7)', [7, 3]),
];
/** For a page with the coloured area on the left. */
export const sideStand = () => h('div', { class: 'only-wide' }, stand('start-stand', 480, 420, 'M240 250 L240 420 M240 84 L240 130 M180 84 L300 84', 'M62 60 L62 420 M418 60 L418 420', 'translate(240 256) scale(8.2)'));
