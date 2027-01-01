// The rounded bars that run off the right edge, used by several slides.
import { h } from './dom.js';
import { fitTwoLines, sized } from './shapes.js';

const SIZES = [
  { space: 200, name: 28, number: 52 },
  { space: 150, name: 22, number: 40 },
  { space: 120, name: 20, number: 32 },
  { space: 120, name: 20, number: 32 },
];

/**
 * @param rows list of [name, number, details] with the largest first. With details, the name is
 *             a short code, and the details are a longer text below it.
 */
export const bars = (rows, { firstIsLarge = true } = {}) =>
  h('ol', { class: rows.some(([, , details]) => details) ? 'pills is-detailed' : 'pills' }, rows.map(([name, number, details], i) => {
    const size = SIZES[firstIsLarge ? i : i + 1] ?? SIZES[3];
    return h('li', { class: `pill pill-${firstIsLarge ? i + 1 : i + 2}` },
      details
        ? h('span', { class: 'pill-name' }, h('strong', { class: 'pill-code' }, name), h('span', { class: 'pill-details' }, details))
        : sized('span', 'pill-name', Math.max(14, fitTwoLines(name, size.name, size.space)), name),
      sized('span', 'pill-number', size.number, number));
  }));
