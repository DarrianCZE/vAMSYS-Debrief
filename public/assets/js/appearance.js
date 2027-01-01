// The fields for the VA's name, colours and logos. Used by the setup and the staff console.
import { h } from './dom.js';
import { createMini } from './mini.js';
import { palette, parseColour } from './palette.js';
import { button, field, message } from './ui.js';

const COLOUR_ERROR = 'Write it as #00594F or 0, 89, 79.';

async function readLogo(file) {
  if (file.size > 1024 * 1024) throw new Error('The file is larger than 1 MB.');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Please use PNG, JPEG or WebP.');
  const image = await createImageBitmap(file).catch(() => { throw new Error('This file isn’t a picture we can read.'); });
  if (image.width > 2000 || image.height > 2000) throw new Error('The picture is larger than 2000 × 2000 pixels.');
  return URL.createObjectURL(file);
}

/**
 * @param look { name, primary, secondary, logos }, changed in place while typing
 * @param nameLocked why the name can't be changed, or null
 */
export function createAppearance(look, preview, { nameLocked = null, onChange = () => {}, actions = null } = {}) {
  const mini = createMini(preview);
  const root = h('div', { class: 'look' });
  const name = field('VA name', { value: look.name, required: true, maxlength: '60', locked: nameLocked, oninput: (value) => { look.name = value; name.say(null); draw(); } });
  const colours = {};

  const colour = (key, label) => {
    const error = h('div', { class: 'ui-message-place' });
    const text = h('input', { type: 'text', class: 'ui-input is-colour', value: look[key].toUpperCase(), 'aria-label': label, autocomplete: 'off', spellcheck: 'false', oninput: () => apply(text.value) });
    const picker = h('input', { type: 'color', class: 'swatch', value: look[key], 'aria-label': `${label}: colour picker`, oninput: () => { text.value = picker.value.toUpperCase(); apply(picker.value); } });
    function apply(value) {
      const parsed = parseColour(value);
      error.replaceChildren(...(parsed ? [] : [message('problem', COLOUR_ERROR)]));
      parsed ? text.removeAttribute('aria-invalid') : text.setAttribute('aria-invalid', 'true');
      if (!parsed) return;
      picker.value = parsed;
      look[key] = parsed;
      draw();
    }
    colours[key] = text;
    return h('div', { class: 'look-field' }, h('span', { 'aria-hidden': 'true' }, label), h('span', { class: 'look-pair' }, picker, text), error);
  };
  const logo = (key, label) => {
    const frame = h('div', { class: `logo-frame is-${key}` });
    const show = () => frame.replaceChildren(look.logos[key] ? h('img', { src: look.logos[key], alt: `Your ${label.toLowerCase()}` }) : 'Your logo');
    const error = h('div', { class: 'ui-message-place' });
    const file = h('input', { type: 'file', class: 'sr-only', tabindex: '-1', accept: 'image/png,image/jpeg,image/webp', 'aria-hidden': 'true', onchange: async () => {
      error.replaceChildren();
      if (!file.files[0]) return;
      try {
        look.logos = { ...look.logos, [key]: await readLogo(file.files[0]) };
        (look.files ??= {})[key] = file.files[0]; // what the server gets when it is saved
        show();
        draw();
      } catch (problem) {
        error.replaceChildren(message('problem', problem.message));
      }
      file.value = '';
    } });
    show();
    return h('div', { class: 'look-field' }, h('span', null, label), h('div', { class: 'logo-row' }, frame, file, button('Choose', () => file.click(), { look: 'small', 'aria-label': `Choose a logo: ${label}` })), error);
  };

  function draw() {
    root.style.setProperty('--va-ink', palette(look.primary, look.secondary).ink);
    mini.update(look);
    onChange();
  }
  root.append(
    h('div', { class: 'look-form' },
      h('div', { class: 'is-narrow' }, name.element),
      h('div', { class: 'look-row' }, colour('primary', 'Primary colour'), colour('secondary', 'Secondary colour')),
      h('p', { class: 'look-hint' }, 'Hex or RGB, like #00594F or 0, 89, 79. Text colours adjust by themselves.'),
      h('div', { class: 'look-row' }, logo('light', 'Logo on light areas'), logo('dark', 'Logo on dark areas')), actions),
    h('div', null, h('div', { class: 'ui-label' }, 'Live preview'), mini.element));
  draw();
  return { element: root, name, wrongColour: () => Object.values(colours).find((input) => input.getAttribute('aria-invalid') === 'true') };
}
