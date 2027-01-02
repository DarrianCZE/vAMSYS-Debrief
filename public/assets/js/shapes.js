// The recurring shapes of the Livery look.
import { h, s, reducedMotion } from './dom.js';

export const PLANE = 'M0 -17 C2 -17 3 -13 3 -9 L3 -4 L17 5 L17 9 L3 5 L2.4 11 L7 15 L7 18 L0 16 L-7 18 L-7 15 L-2.4 11 L-3 5 L-17 9 L-17 5 L-3 -4 L-3 -9 C-3 -13 -2 -17 0 -17 Z';

/** A drawing that covers the whole slide and stretches with it. */
export const backdrop = (...shapes) =>
  s('svg', { class: 'backdrop', viewBox: '0 0 390 844', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ...shapes);

/** A stripe along the bottom, for slides that would otherwise end empty. */
export const stripe = () => backdrop(path('M0 770 C130 764 270 742 390 690 L390 720 C270 772 130 794 0 800 Z', 'fill-accent'));

/** A drawing that keeps its proportions. */
export const drawing = (className, viewBox, ...shapes) => s('svg', { class: className, viewBox, 'aria-hidden': 'true' }, ...shapes);

export const path = (d, className, props) => s('path', { d, class: className, ...props });

export const plane = (className, transform) => path(PLANE, className, { transform });

// Curves have four points [x, y], like C in a path: start, two handles and end.
const between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** The part of a curve from a to b, which are between 0 and 1. */
function part(curve, a, b) {
  const cut = ([p, q, r, s], t) => {
    const [pq, qr, rs] = [between(p, q, t), between(q, r, t), between(r, s, t)];
    const [left, right] = [between(pq, qr, t), between(qr, rs, t)];
    const middle = between(left, right, t);
    return [[p, pq, left, middle], [middle, right, rs, s]];
  };
  return cut(cut(curve, b)[0], a / b)[1];
}
const draw = ([p, q, r, s]) => `M${p} C${q} ${r} ${s}`;
/** Two places on a curve, before and after a point, with this distance between them. */
function around(curve, at, distance) {
  let [near, far] = [0, Math.min(at, 1 - at)];
  const ends = (d) => { const [a, , , b] = part(curve, at - d, at + d); return [a, b]; };
  for (let i = 0; i < 30; i++) {
    const middle = (near + far) / 2;
    const [a, b] = ends(middle);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < distance) near = middle;
    else far = middle;
  }
  return { a: at - near, b: at + near, ends: ends(near) };
}

/**
 * A plane that flies along a thin line, with its nose and tail exactly on it. The line has a gap there.
 * @param at where on the curve, from 0 to 1, in the direction of flight
 */
export function planeOnLine(curve, at, scale, lineClass, planeClass) {
  const { ends: [back, front] } = around(curve, at, 33 * scale);
  const gap = around(curve, at, 33 * scale + 12);
  const angle = (Math.atan2(front[1] - back[1], front[0] - back[0]) * 180) / Math.PI + 90;
  const [x, y] = between(back, front, 0.5).map((v) => v.toFixed(2));
  return [
    path(draw(part(curve, 1e-6, gap.a)), lineClass, { 'data-line': 'behind' }), path(draw(part(curve, gap.b, 1)), lineClass, { 'data-line': 'ahead' }),
    // The plane is drawn from -17 (nose) to 16 (tail).
    plane(planeClass, `translate(${x} ${y}) rotate(${angle.toFixed(2)}) scale(${scale}) translate(0 0.5)`),
  ];
}

/**
 * A plane that flies along a band of a backdrop. The backdrop stretches with the screen, so the place
 * and the angle are worked out by the browser, see .band-plane.
 * @param curve the middle of the band, in the 390 x 844 pixels of the backdrop, in the direction of flight
 * @param size  how wide the drawing is, in design pixels
 */
export function planeOnBand(curve, at, size, planeClass, className = '') {
  const [, , before, [x, y]] = part(curve, 1e-6, at);
  const [dx, dy] = [x - before[0], y - before[1]];
  const drawn = drawing(`band-plane ${className}`, '-20 -20 40 40', plane(planeClass, `rotate(${((Math.atan2(dy, dx) * 180) / Math.PI + 90).toFixed(2)})`));
  for (const [name, value] of Object.entries({ x: x / 3.9, y: y / 8.44, dx: dx / 3.9, dy: dy / 8.44, size })) drawn.style.setProperty(`--${name}`, value.toFixed(4));
  return drawn;
}

/**
 * A drawing that stands on the bottom edge and gets the room that the text above leaves free.
 * @param fit  what happens with less room, see preserveAspectRatio
 * @param most the largest height, in design pixels
 */
export const scene = (viewBox, fit, most, ...shapes) =>
  h('div', { class: 'scene', vars: { most } }, s('svg', { viewBox, preserveAspectRatio: fit, 'aria-hidden': 'true' }, ...shapes));

// Rough letter widths of Archivo Black, good enough to choose a size that fits. All digits are equally wide, also the 1.
const width = (text) => [...text].reduce((sum, c) => sum + (/[il.,:'’!| \-\u2011]/.test(c) ? 0.34 : /[MWmw@%]/.test(c) ? 0.95 : /[A-Z0-9]/.test(c) ? 0.69 : 0.62), 0);

/** The largest font size, up to max, that fits text into the space (both in design pixels). */
export const fitLine = (text, max, space = 342) => Math.min(max, space / Math.max(width(text), 0.1));
/** The same for a name that may use up to two lines. */
export const fitTwoLines = (text, max, space = 342) => Math.min(fitWords(text, max, space), (space * 1.7) / Math.max(width(text), 0.1));
/** The same for text that may wrap between words. */
export const fitWords = (text, max, space = 342) => Math.min(max, ...text.split(/[\s]+/).map((w) => fitLine(w, max, space)));

export const sized = (tag, className, size, ...children) => h(tag, { class: `sized ${className}`, vars: { size: size.toFixed(1) } }, ...children);

/** A big number that fits into the space. */
export const bigNumber = (text, max = 168, space = 342) => flippingNumber('div', fitLine(text, max, space * 1.14), text);

/** A number whose digits flip into place once, like on an old departure board. */
export function flippingNumber(tag, size, text) {
  const cells = [...text].map((c) => h('span', { class: /\d/.test(c) ? 'digit' : 'mark' }, c));
  const element = sized(tag, 'number', size, ...cells);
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
