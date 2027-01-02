// The recurring shapes of the Livery look.
import { h, s, reducedMotion } from './dom.js';

export const PLANE = 'M0 -17 C2 -17 3 -13 3 -9 L3 -4 L17 5 L17 9 L3 5 L2.4 11 L7 15 L7 18 L0 16 L-7 18 L-7 15 L-2.4 11 L-3 5 L-17 9 L-17 5 L-3 -4 L-3 -9 C-3 -13 -2 -17 0 -17 Z';
const TAIL = 'M6 96 C26 84 40 50 52 4 L90 4 C88 40 90 70 100 96 Z';
const TAIL_STRIPE = 'M24 78 C48 72 72 54 89 26 L89 46 C74 68 52 82 14 91 Z';

/** A drawing that covers the whole slide and stretches with it. */
export const backdrop = (...shapes) =>
  s('svg', { class: 'backdrop', viewBox: '0 0 390 844', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ...shapes);

/** A stripe along the bottom, for slides that would otherwise end empty. */
export const stripe = () => backdrop(path('M0 770 C130 764 270 742 390 690 L390 720 C270 772 130 794 0 800 Z', 'fill-accent'));

/** A drawing that keeps its proportions. */
export const drawing = (className, viewBox, ...shapes) => s('svg', { class: className, viewBox, 'aria-hidden': 'true' }, ...shapes);

export const path = (d, className, props) => s('path', { d, class: className, ...props });

export const plane = (className, transform) => path(PLANE, className, { transform });

export const tail = (className, mirrored = false) =>
  drawing(className, '6 4 94 92', s('g', { transform: mirrored ? 'translate(106 0) scale(-1 1)' : null }, path(TAIL, 'fill-accent'), path(TAIL_STRIPE, 'fill-on-accent')));

// Rough letter widths of Archivo Black, good enough to choose a size that fits. All digits are equally wide, also the 1.
const width = (text) => [...text].reduce((sum, c) => sum + (/[il.,:'’!| \-\u2011]/.test(c) ? 0.34 : /[MWmw@%]/.test(c) ? 0.95 : /[A-Z0-9]/.test(c) ? 0.69 : 0.62), 0);

/** The largest font size, up to max, that fits text into the space (both in design pixels). */
export const fitLine = (text, max, space = 342) => Math.min(max, space / Math.max(width(text), 0.1));
/** The same for a name that may use up to two lines. */
export const fitTwoLines = (text, max, space = 342) => Math.min(fitWords(text, max, space), (space * 1.7) / Math.max(width(text), 0.1));
/** The same for text that may wrap between words. */
export const fitWords = (text, max, space = 342) => Math.min(max, ...text.split(/[\s]+/).map((w) => fitLine(w, max, space)));

export const sized = (tag, className, size, ...children) => h(tag, { class: `sized ${className}`, vars: { size: size.toFixed(1) } }, ...children);

/** A big number. The digits flip into place once, like on an old departure board. */
export function bigNumber(text, max = 168, space = 342) {
  const cells = [...text].map((c) => h('span', { class: /\d/.test(c) ? 'digit' : 'mark' }, c));
  const element = sized('div', 'number', fitLine(text, max, space * 1.14), ...cells);
  element.flip = () => {
    if (reducedMotion()) return;
    cells.filter((c) => c.className === 'digit').forEach((cell, i, all) => {
      const final = cell.textContent;
      const turns = 4 + Math.round((i / Math.max(all.length - 1, 1)) * 6);
      let turn = 0;
      const step = () => {
        turn++;
        cell.textContent = turn === turns ? final : String((Number(final) + turns - turn) % 10);
        const animation = cell.animate([{ transform: 'rotateX(-80deg)' }, { transform: 'none' }], { duration: turn === turns ? 220 : 110, easing: 'ease-out' });
        if (turn < turns) animation.onfinish = step;
      };
      step();
    });
  };
  return element;
}

/** VA logo for a light or dark area, or the VA's name. */
export function brand(va, onDark) {
  const logos = va.logos ?? {};
  const fitting = onDark ? logos.dark : logos.light;
  const other = onDark ? logos.light : logos.dark;
  if (!fitting && !other) return h('span', { class: 'brand' }, va.name);
  return h('img', { class: fitting ? 'brand-logo' : `brand-logo on-${onDark ? 'white' : 'plate'}`, src: fitting ?? other, alt: va.name });
}
