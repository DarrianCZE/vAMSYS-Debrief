// Parts shared by the setup page and the staff console: symbols, messages, buttons and fields.
import { h, s } from './dom.js';
import { PLANE } from './shapes.js';

const TICK = 'M6.8 12.4 L10.6 16 L17.4 8.6';
const OCTAGON = 'M7.4 1 L16.6 1 L23 7.4 L23 16.6 L16.6 23 L7.4 23 L1 16.6 L1 7.4 Z';
const SHAPES = {
  fine: ['Fine', () => [s('circle', { cx: 12, cy: 12, r: 11, class: 'sym-fill' }), s('path', { d: TICK, class: 'sym-cut' })]],
  finished: ['Finished', () => [s('circle', { cx: 12, cy: 12, r: 11, class: 'sym-fill' }), s('path', { d: TICK, class: 'sym-cut' })]],
  problem: ['Problem', () => [s('path', { d: OCTAGON, class: 'sym-fill' }), s('path', { d: 'M8 8 L16 16 M16 8 L8 16', class: 'sym-cut' })]],
  warning: ['Warning', () => [s('path', { d: 'M12 2.6 L22.4 21 L1.6 21 Z', class: 'sym-line sym-area' }), s('path', { d: 'M12 9 L12 14', class: 'sym-line' }), s('circle', { cx: 12, cy: 17.6, r: 1.5, class: 'sym-fill' })]],
  waiting: ['Checking', () => [s('circle', { cx: 12, cy: 12, r: 10.4, class: 'sym-ring sym-dashed' }), ...[7.4, 12, 16.6].map((cx) => s('circle', { cx, cy: 12, r: 1.5, class: 'sym-fill' }))]],
  note: ['Note', () => [s('circle', { cx: 12, cy: 12, r: 10.4, class: 'sym-ring' }), s('circle', { cx: 12, cy: 7.4, r: 1.6, class: 'sym-fill' }), s('path', { d: 'M12 11.2 L12 17', class: 'sym-line' })]],
  locked: ['Locked', () => [s('path', { d: 'M7 11 L7 7.6 A5 5 0 0 1 17 7.6 L17 11', class: 'sym-line sym-open' }), s('rect', { x: 3.6, y: 10.4, width: 16.8, height: 12, rx: 3, class: 'sym-fill' }), s('path', { d: 'M12 14.6 L12 18', class: 'sym-cut' })]],
};

/** A state as a shape, never only as a colour. */
export function symbol(name, size = 22, label = SHAPES[name][0]) {
  return s('svg', { class: `symbol is-${name}`, viewBox: '0 0 24 24', width: size, height: size, role: 'img', 'aria-label': label }, SHAPES[name][1]());
}
export const planeIcon = (size, turn) =>
  s('svg', { class: 'plane-icon', viewBox: '-19 -19 38 38', width: size, height: size, 'aria-hidden': 'true' }, s('path', { d: PLANE, transform: `rotate(${turn})` }));

/** Problems interrupt a screen reader, everything else waits its turn. */
const role = (kind) => (kind === 'problem' ? 'alert' : 'status');

/** A symbol and a text, such as the message below a field. */
export const message = (kind, text, props = {}) => h('div', { class: 'message-line', role: role(kind), ...props }, symbol(kind), h('span', null, text));

/** Filled for a problem, outlined for a warning, pale for everything else. */
export const box = (kind, text, ...more) =>
  h('div', { class: `ui-box ${{ problem: 'is-filled', warning: 'is-outlined' }[kind] ?? 'is-pale'}`, role: role(kind) },
    h('div', { class: 'ui-box-main' }, symbol(kind, 28), h('div', { class: 'ui-box-text' }, text)), more);

/** @param look main, line (default), small, on-primary */
export const button = (label, onclick, { look = 'line', ...props } = {}) =>
  h('button', {
    class: `ui-button is-${look}`, type: 'button', ...props,
    // Buttons that can't be used stay focusable. The text nearby says why.
    onclick: (event) => { if (event.currentTarget.getAttribute('aria-disabled') !== 'true') onclick(event); },
  }, label);
export const setUsable = (element, usable) => (usable ? element.removeAttribute('aria-disabled') : element.setAttribute('aria-disabled', 'true'));

/**
 * Shows "Saved!" on a button for a moment, or another word.
 * "back" brings the old label back at once, for example after the next change. "live" belongs somewhere near the button.
 */
export function createSaved(element, done = 'Saved!', said = 'Saved.') {
  const label = element.textContent;
  const live = h('span', { class: 'sr-only', role: 'status' });
  let timer;
  const back = () => {
    clearTimeout(timer);
    element.textContent = label;
    element.style.minWidth = '';
    live.textContent = '';
  };
  return {
    live,
    back,
    show() {
      back();
      element.style.minWidth = `${element.offsetWidth}px`; // so that nothing beside it moves
      element.textContent = done;
      live.textContent = said;
      timer = setTimeout(back, 4000);
    },
  };
}

export const code = (text) => h('code', { class: 'ui-code' }, text);

let count = 0;
const newId = () => `u${++count}`;
const lockLine = (text, id = null) => h('div', { class: 'ui-locked', id }, symbol('locked', 18), h('span', null, text));
const arrow = (turn) => s('svg', { class: 'ui-arrow', viewBox: '0 0 20 20', width: 20, height: 20, 'aria-hidden': 'true' }, s('path', { d: 'M10 16 L10 4 M4.6 9.2 L10 3.8 L15.4 9.2', transform: `rotate(${turn} 10 10)` }));
export const arrowIcon = { left: () => arrow(-90), right: () => arrow(90) };

/**
 * A text field with its label, help and message.
 *
 * @param hideHelp hides the help while a message is shown, because it could contradict it
 * @param beside   an element next to the input, such as a button
 * @param unit     a text after a number
 * @param options  [[value, label], ...] makes it a list to choose from
 * @param locked   why it can't be changed, or null
 */
export function field(label, { value = '', help = null, hideHelp = false, type = 'text', numeric = false, rows = 0, width = '', required = false, beside = null, unit = null, options = null, locked = null, oninput = () => {}, ...props } = {}) {
  const id = newId();
  const shared = { id, class: `ui-input ${width}${locked ? ' is-locked' : ''}`, value, oninput: () => oninput(input.value), ...props };
  const input = options ? h('select', { ...shared, disabled: locked !== null }, options.map(([key, text]) => h('option', { value: key }, text))) : h(rows ? 'textarea' : 'input', {
    type: rows ? null : type, rows: rows || null, inputmode: numeric ? 'numeric' : null, readonly: locked !== null,
    autocomplete: type === 'password' ? 'new-password' : 'off', spellcheck: 'false', 'aria-required': required ? 'true' : null, ...shared,
  });
  const body = options ? h('span', { class: 'ui-select' }, input, s('svg', { viewBox: '0 0 20 20', width: 20, height: 20, 'aria-hidden': 'true' }, s('path', { d: 'M4 7 L10 13 L16 7' })))
    : unit ? h('div', { class: 'ui-unit' }, input, h('span', null, unit)) : beside ? h('div', { class: 'ui-beside' }, h('div', { class: 'ui-grow' }, input), beside) : input;
  const helpText = help && h('div', { class: 'ui-help', id: `${id}-help` }, help);
  const place = h('div', { class: 'ui-message-place' });
  const describe = (ids) => (ids.length ? input.setAttribute('aria-describedby', ids.join(' ')) : input.removeAttribute('aria-describedby'));
  const element = h('div', { class: 'ui-field' }, h('label', { for: id }, label), body, helpText, locked && lockLine(locked, `${id}-locked`), place);
  const control = {
    element,
    input,
    /** @param kind problem, warning, waiting, fine or null for none */
    say(kind, text) {
      if (place.dataset.text === (text ?? '') && place.dataset.kind === (kind ?? '')) return; // announce it only once
      place.dataset.text = text ?? '';
      place.dataset.kind = kind ?? '';
      place.replaceChildren(...(kind ? [message(kind, text, { id: `${id}-message` })] : []));
      const showHelp = helpText && !(hideHelp && kind);
      if (helpText) helpText.hidden = !showHelp;
      input.toggleAttribute('aria-invalid', false);
      if (kind === 'problem') input.setAttribute('aria-invalid', 'true');
      describe([showHelp && `${id}-help`, locked && `${id}-locked`, kind && `${id}-message`].filter(Boolean));
    },
  };
  describe([helpText && `${id}-help`, locked && `${id}-locked`].filter(Boolean));
  return control;
}

/** One of a few, as round buttons. */
export function choice(label, options, { value, locked = null, onchange = () => {} }) {
  const name = newId();
  return h('fieldset', { class: 'ui-choice' }, h('legend', null, label), h('div', null, options.map(([key, text]) =>
    h('label', null, h('input', { type: 'radio', name, value: key, checked: key === value, disabled: locked !== null, onchange: () => onchange(key) }), text))), locked && lockLine(locked));
}

/** A switch. Locked ones stay focusable, and the text nearby says why. */
export function toggle(label, checked, onchange, { locked = false } = {}) {
  const element = h('button', { class: 'ui-toggle', type: 'button', role: 'switch', 'aria-checked': String(checked), 'aria-label': label, 'aria-disabled': locked ? 'true' : null, onclick: () => {
    if (locked) return;
    const on = element.getAttribute('aria-checked') !== 'true';
    element.setAttribute('aria-checked', String(on));
    onchange(on);
  } }, h('span', { 'aria-hidden': 'true' }), h('span', { 'aria-hidden': 'true' }, s('svg', { viewBox: '0 0 24 24', width: 24, height: 24 }, s('path', { d: 'M7 12.4 L10.6 16 L17 8.6' }))));
  return element;
}

/** Asks before something that can't be undone. Escape means "cancel". */
export function ask(title, text, ok, cancel = 'Cancel') {
  return new Promise((resolve) => {
    let answer = false;
    const close = (value) => () => { answer = value; dialog.close(); };
    const id = newId();
    const dialog = h('dialog', { class: 'ui-dialog', 'aria-labelledby': id, onclose: () => { dialog.remove(); resolve(answer); } },
      h('h2', { id, tabindex: '-1', autofocus: true }, title), h('p', null, text), h('div', { class: 'ui-dialog-buttons' }, button(cancel, close(false)), button(ok, close(true), { look: 'main' })));
    document.body.append(dialog);
    dialog.showModal();
  });
}

export const isUrl = (value) => {
  try {
    return value.startsWith('https://') && new URL(value).hostname.includes('.') && !/\s/.test(value);
  } catch {
    return false;
  }
};
export const isId = (value) => /^[1-9]\d{0,14}$/.test(value.trim());
export const longDate = (day) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
