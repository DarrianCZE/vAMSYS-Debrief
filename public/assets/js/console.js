// The staff console. In phase 2 it only shows its look: every action stays on this page.
import { brand } from './shapes.js';
import { h, pageData, s } from './dom.js';
import { applyPalette, palette, parseColour } from './palette.js';

const data = pageData();
const state = { on: false, opens: data.opens, closes: data.closes, name: data.va.name, primary: data.va.primary, secondary: data.va.secondary, logos: {} };
const date = (day) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
const waiting = () => (state.on && phase() === 'open' ? data.queue : 0);
const phase = () => (data.today < state.opens ? 'before' : data.today > state.closes ? 'after' : 'open');

const button = (label, onclick, className = '') => h('button', { class: `c-button ${className}`, type: 'button', onclick }, label);
const message = h('p', { class: 'c-message', role: 'status' });
let messageTimer;
function say(text) {
  message.textContent = text;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { message.textContent = ''; }, 6000);
}
const demoOnly = (what) => () => say(`${what} This is a demo, so nothing was saved.`);

// Status and main switch
const title = h('h1', { class: 'c-status' });
const explanation = h('p', { class: 'c-explanation' });
const switchButton = h('button', { class: 'c-switch', type: 'button', role: 'switch', 'aria-labelledby': 'switch-label', onclick: toggle }, h('span', { class: 'c-knob' }));
const switchLabel = h('span', { id: 'switch-label', class: 'c-switch-label' });
const queue = h('div', { class: 'c-queue' });
const confirmText = h('p');
const confirm = h('dialog', { class: 'c-dialog', 'aria-labelledby': 'confirm-title' },
  h('h2', { id: 'confirm-title' }, 'Turn Debrief off now?'), confirmText,
  h('div', { class: 'c-row' },
    button('Turn off', () => { confirm.close(); set(false); }, 'is-main'),
    button('Keep it on', () => confirm.close())));

function toggle() {
  if (state.on && waiting() > 0) {
    confirmText.textContent = `${waiting()} pilots are waiting or loading. They will see a friendly message, and nothing of theirs is kept.`;
    confirm.showModal();
  } else set(!state.on);
}
function set(on) {
  if (on && !state.name.trim()) return say('Enter the VA name first. The consent text needs it.');
  state.on = on;
  update();
}
function update() {
  title.textContent = state.on ? 'On' : 'Off';
  explanation.textContent = !state.on
    ? 'Pilots see the closed screen. Only staff can view their own Debrief, for testing.'
    : { before: `Pilots can open it from ${date(state.opens)}.`, open: `Pilots can open it until the end of ${date(state.closes)}.`, after: `It closed at the end of ${date(state.closes)}. Change the dates to open it again.` }[phase()];
  switchButton.setAttribute('aria-checked', String(state.on));
  switchLabel.textContent = state.on ? 'Turn Debrief off' : 'Turn Debrief on';
  queue.textContent = String(waiting());
}

// Dates
const dateError = h('p', { class: 'c-error', role: 'alert' });
const dateField = (key, label) => h('label', { class: 'c-field' }, label, h('input', { type: 'date', class: 'c-input', value: state[key], onchange: (event) => { draft[key] = event.target.value; } }));
const draft = { opens: state.opens, closes: state.closes };
function saveDates() {
  const wrong = !draft.opens || !draft.closes ? 'Choose both dates.'
    : draft.closes < draft.opens ? 'The closing date must be after the opening date.'
    : draft.opens.slice(0, 4) !== draft.closes.slice(0, 4) ? 'Both dates must be in the same year, so the year shown can’t change while Debrief is open.' : '';
  dateError.textContent = wrong;
  if (wrong) return;
  Object.assign(state, draft);
  update();
  demoOnly('The dates look right.')();
}

// Appearance with live preview
const preview = h('div', { class: 'stage c-preview', role: 'img', 'aria-label': 'Preview of a slide in your colours' });
function drawPreview() {
  const colours = palette(state.primary, state.secondary);
  applyPalette(document.documentElement, colours);
  const dark = colours['on-primary'] === '#ffffff';
  preview.replaceChildren(h('div', { class: 'canvas' }, h('div', { class: 'slide tone-primary' },
    s('svg', { class: 'backdrop', viewBox: '0 0 390 844', preserveAspectRatio: 'none' },
      s('path', { d: 'M0 560 C130 540 270 430 390 200 L390 844 L0 844 Z', class: 'fill-secondary' }),
      s('path', { d: 'M0 524 C130 504 262 400 390 158 L390 200 C270 430 130 540 0 560 Z', class: 'fill-white' })),
    h('div', { class: 'body split c-preview-body' },
      h('div', null, h('div', { class: 'header' }, brand({ name: state.name || 'Your VA', logos: state.logos }, dark)), h('div', { class: 'number c-preview-number' }, '148'), h('p', { class: 'lead' }, 'flights, Alex.')),
      h('div', { class: 'right on-secondary' }, h('div', { class: 'number c-preview-number' }, '312'), h('p', { class: 'lead' }, 'hours in the air'))))));
}
function colourField(key, label) {
  const error = h('p', { class: 'c-error', id: `${key}-error`, role: 'alert' });
  const picker = h('input', { type: 'color', class: 'c-swatch', value: state[key], 'aria-label': `${label}: colour picker`, oninput: () => { text.value = picker.value; apply(picker.value); } });
  const text = h('input', { type: 'text', class: 'c-input c-colour', value: state[key], spellcheck: 'false', autocomplete: 'off', 'aria-describedby': `${key}-error`, oninput: () => apply(text.value) });
  function apply(value) {
    const colour = parseColour(value);
    text.setAttribute('aria-invalid', String(!colour));
    error.textContent = colour ? '' : 'Write it as #00594F or 0, 89, 79.';
    if (!colour) return;
    picker.value = colour;
    state[key] = colour;
    drawPreview();
  }
  return h('div', { class: 'c-field' }, h('label', { for: `field-${key}` }, label), h('div', { class: 'c-row' }, picker, Object.assign(text, { id: `field-${key}` })), error);
}
function logoField(key, label) {
  const frame = h('div', { class: `c-logo is-${key}` }, 'Your logo');
  const error = h('p', { class: 'c-error', role: 'alert' });
  const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr-only', id: `logo-${key}`, onchange: async () => {
    const file = input.files[0];
    if (!file) return;
    error.textContent = '';
    try {
      if (file.size > 1024 * 1024) throw new Error('The file is larger than 1 MB.');
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Please use PNG, JPEG or WebP.');
      const image = await createImageBitmap(file).catch(() => { throw new Error('This file isn’t a picture we can read.'); });
      if (image.width > 2000 || image.height > 2000) throw new Error('The picture is larger than 2000 × 2000 pixels.');
      state.logos[key] = URL.createObjectURL(file);
      frame.replaceChildren(h('img', { src: state.logos[key], alt: `Chosen logo for ${key} areas` }));
      drawPreview();
    } catch (problem) { error.textContent = problem.message; }
  } });
  return h('div', { class: 'c-field' }, h('span', null, label), h('div', { class: 'c-row' }, frame, input, h('label', { class: 'c-button is-small', for: `logo-${key}` }, 'Choose', h('span', { class: 'sr-only' }, ` a ${label.toLowerCase()}`))), error);
}

const section = (heading, text, ...controls) => h('section', { class: 'c-section' }, h('div', { class: 'c-about' }, h('h2', null, heading), h('p', null, text)), controls);

document.getElementById('app').append(h('div', { class: 'console' },
  h('div', { class: 'c-side' },
    h('p', { class: 'c-va' }, `${state.name} staff`),
    h('p', { class: 'c-year' }, `The ${data.year} Debrief is`), title, explanation,
    h('div', { class: 'c-row c-switch-row' }, switchButton, switchLabel),
    h('p', { class: 'c-hint' }, 'Off overrules the dates and takes effect at once.')),
  h('main', { class: 'c-main' },
    h('div', { class: 'c-top' }, h('span', null, 'You’ll be signed out in 28 minutes'), button('Sign out', demoOnly('You would be signed out now.'))),
    message,
    section('Dates', 'While the switch is on, Debrief opens and closes on these dates.', h('div', { class: 'c-row is-end' }, dateField('opens', 'Opens'), dateField('closes', 'Closes'), button('Save dates', saveDates)), dateError),
    section('Test it yourself', 'View your own Debrief, even while it’s off. You’ll agree and log in like any pilot.', h('a', { class: 'c-button', href: '../?demo#screen=flow' }, 'View my Debrief')),
    section('Airline data', `${data.airline.airports} airports and ${data.airline.aircraft} aircraft, downloaded ${date(data.airline.downloaded)}. No pilot data.`, button('Download now', demoOnly('The download would start now.'))),
    section('Queue', 'Pilots waiting right now', queue),
    section('Security check', 'All checks passed. Private files can’t be reached from the web.', button('Check again', demoOnly('The checks would run now.'))),
    h('section', { class: 'c-appearance' },
      h('h2', null, 'Appearance'),
      h('div', { class: 'c-columns' },
        h('div', { class: 'c-form' },
          h('label', { class: 'c-field' }, 'VA name', h('input', { type: 'text', class: 'c-input c-name', value: state.name, maxlength: '60', oninput: (event) => { state.name = event.target.value; drawPreview(); } })),
          h('div', { class: 'c-row is-top' }, colourField('primary', 'Primary colour'), colourField('secondary', 'Secondary colour')),
          h('p', { class: 'c-note' }, 'Hex or RGB, like #00594F or 0, 89, 79. Text colours adjust by themselves.'),
          h('div', { class: 'c-row is-top' }, logoField('light', 'Logo on light areas'), logoField('dark', 'Logo on dark areas')),
          h('p', { class: 'c-note' }, 'PNG, JPEG or WebP, up to 1 MB. One logo is enough.'),
          h('div', null, button('Save appearance', demoOnly('That would be your new look.'), 'is-main'))),
        h('div', { class: 'c-preview-column' }, h('p', { class: 'c-label' }, 'Live preview'), preview)))),
  confirm));
update();
drawPreview();
