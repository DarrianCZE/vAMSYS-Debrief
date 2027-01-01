// The "Demo" button: chooses one of the prepared states of a page, and the VA's colours.
import { h } from './dom.js';

const PAIRS = { '00594f-ffc72c': 'Green and yellow', '5b1a6e-7fe0b0': 'Violet and mint', 'a8dcf0-1b2a41': 'Light blue and navy', 'f3ead2-f1e6cc': 'Two pale colours' };

/** @param states { id: label } @param onChoose gets the chosen ID and [primary, secondary] */
export function demoPanel(states, intro, onChoose, links = []) {
  const choose = () => { location.hash = `state=${state.value}${colours.value === Object.keys(PAIRS)[0] ? '' : `&colours=${colours.value}`}`; };
  const list = (entries) => h('select', { onchange: choose }, Object.entries(entries).map(([id, label]) => h('option', { value: id }, label)));
  const state = list(states);
  const colours = list(PAIRS);
  const open = () => {
    const wanted = new URLSearchParams(location.hash.slice(1));
    state.value = wanted.get('state') in states ? wanted.get('state') : Object.keys(states)[0];
    colours.value = wanted.get('colours') in PAIRS ? wanted.get('colours') : Object.keys(PAIRS)[0];
    onChoose(state.value, colours.value.split('-').map((colour) => `#${colour}`));
  };
  const warning = h('p', { role: 'alert' });
  const dialog = h('dialog', { class: 'demo-dialog', 'aria-labelledby': 'demo-title' },
    h('h2', { id: 'demo-title' }, 'Demo'), warning, h('p', null, intro), h('label', { class: 'demo-field' }, 'Show', state), h('label', { class: 'demo-field' }, 'Colours of the VA', colours),
    h('p', { class: 'demo-links' }, links.map(([label, href]) => h('a', { href }, label))),
    h('button', { class: 'demo-close', type: 'button', onclick: () => dialog.close() }, 'Close'));
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
  document.body.append(h('button', { class: 'demo-open', type: 'button', onclick: () => dialog.showModal() }, 'Demo'), dialog);
  // Nobody should get used to entering real secrets in a demo.
  addEventListener('input', ({ target }) => {
    if (target.type !== 'password' || !/^(eyJ|[a-z0-9]{32})/i.test(target.value.trim())) return;
    target.value = '';
    warning.textContent = 'This looks like a real secret, so it was removed. Please use a made-up one.';
    dialog.showModal();
  }, true);
  dialog.addEventListener('close', () => { warning.textContent = ''; });
  addEventListener('hashchange', open);
  open();
}
