// The rounded bars that run off the right edge, used by several slides.
import { h } from './dom.js';
import { fitLine, sized } from './shapes.js';

const SIZES = [
  { space: 200, name: 28, number: 52 },
  { space: 150, name: 22, number: 40 },
  { space: 120, name: 20, number: 32 },
  { space: 120, name: 20, number: 32 },
];

/** @param rows list of [name, number] with the largest first */
export const bars = (rows, { firstIsLarge = true } = {}) =>
  h('ol', { class: 'pills' }, rows.map(([name, number], i) => {
    const size = SIZES[firstIsLarge ? i : i + 1] ?? SIZES[3];
    return h('li', { class: `pill pill-${firstIsLarge ? i + 1 : i + 2}` },
      sized('span', 'pill-name', Math.max(13, fitLine(name, size.name, size.space)), name),
      sized('span', 'pill-number', size.number, number));
  }));
