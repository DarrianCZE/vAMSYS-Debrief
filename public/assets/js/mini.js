// The live preview: the flights slide in the VA's colours, in small.
import flights from '../slides/flights.js';
import { createContext } from './context.js';
import { h } from './dom.js';
import { applyPalette } from './palette.js';
import { stillPage } from './save.js';

/** @returns a preview that can be updated with { name, primary, secondary, logos } */
export function createMini({ texts, year }) {
  const element = h('div', { class: 'mini is-plain', 'aria-hidden': 'true', inert: true });
  return {
    element,
    update(va) {
      const ctx = createContext({ texts, language: 'en', year, va: { ...va, name: va.name || 'Your VA' }, distance: 'nm', weight: 'kg' });
      applyPalette(element, ctx.colours);
      const stage = stillPage({ data: { name: 'Alex', flights: 148, minutes: 312 * 60 }, module: flights }, 'primary', ctx);
      stage.querySelector('.bars').append(h('span', { class: 'mini-bar' }));
      element.replaceChildren(stage);
    },
  };
}
