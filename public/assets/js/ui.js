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

/** @param look main, line (default), or small */
export const button = (label, onclick, { look = 'line', ...props } = {}) =>
  h('button', {
    class: `ui-button is-${look}`, type: 'button', ...props,
    // Buttons that can't be used stay focusable. The text nearby says why.
    onclick: (event) => { if (event.currentTarget.getAttribute('aria-disabled') !== 'true') onclick(event); },
  }, label);
export const setUsable = (element, usable) => (usable ? element.removeAttribute('aria-disabled') : element.setAttribute('aria-disabled', 'true'));

export const code = (text) => h('code', { class: 'ui-code' }, text);

let count = 0;
/**
 * A text field with its label, help and message.
 *
 * @param hideHelp hides the help while a message is shown, because it could contradict it
 * @param beside   an element next to the input, such as a button
 */
export function field(label, { value = '', help = null, hideHelp = false, type = 'text', numeric = false, rows = 0, width = '', required = false, beside = null, oninput = () => {}, ...props } = {}) {
  const id = `u${++count}`;
  const input = h(rows ? 'textarea' : 'input', {
    id, class: `ui-input ${width}`, type: rows ? null : type, rows: rows || null, inputmode: numeric ? 'numeric' : null, value,
    autocomplete: type === 'password' ? 'new-password' : 'off', spellcheck: 'false', 'aria-required': required ? 'true' : null, oninput: () => oninput(input.value), ...props,
  });
  const helpText = help && h('div', { class: 'ui-help', id: `${id}-help` }, help);
  const place = h('div', { class: 'ui-message-place' });
  const describe = (ids) => (ids.length ? input.setAttribute('aria-describedby', ids.join(' ')) : input.removeAttribute('aria-describedby'));
  const element = h('div', { class: 'ui-field' }, h('label', { for: id }, label), beside ? h('div', { class: 'ui-beside' }, h('div', { class: 'ui-grow' }, input), beside) : input, helpText, place);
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
      describe([showHelp && `${id}-help`, kind && `${id}-message`].filter(Boolean));
    },
  };
  describe(helpText ? [`${id}-help`] : []);
  return control;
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
