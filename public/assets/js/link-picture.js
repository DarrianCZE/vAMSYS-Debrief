// The picture that other apps, such as Discord, show for a link to Debrief. It is drawn in the
// console and kept on the server, because most of these apps can't show an SVG.
// After a change of this drawing, raise DRAWING in LinkPicture.php.
import { createContext } from './context.js';
import { h, s } from './dom.js';
import { startPicture } from './draw.js';
import { applyPalette } from './palette.js';
import { layOut, png } from './save.js';
import { PLANE, brand, fitLine, path } from './shapes.js';

const nameSize = (name) => (name.length > 40 ? 30 : name.length > 24 ? 36 : 44);

export function linkPicture({ va, year, language, text }) {
  const ctx = createContext({ texts: {}, language, year, va, distance: 'nm', weight: 'kg' });
  const element = h('div', { class: 'link-picture tone-primary' },
    s('svg', { viewBox: '0 0 1200 630', 'aria-hidden': 'true' },
      path('M0 522 C400 534 862 515 1200 448 L1200 630 L0 630 Z', 'fill-accent'), path('M0 504 C400 516 862 497 1200 430 L1200 448 C862 515 400 534 0 522 Z', 'fill-white'),
      path(PLANE, 'fill-white outline', { transform: 'translate(983.8 473.6) rotate(82.7) scale(4.2)' })),
    h('div', { class: 'link-name', vars: { size: nameSize(va.name) } }, brand(va, ctx.isDark('primary'))),
    h('p', { class: 'number' }, String(year)),
    h('p', { class: 'link-words', vars: { size: fitLine(text, 68, 780).toFixed(1) } }, text)); // a long translation ends before the plane
  applyPalette(element, ctx.colours);
  return element;
}

/** @returns a PNG, 2400 x 1260: twice as large as it is laid out, so that it stays sharp when an app makes it smaller */
export async function drawLinkPicture(wanted) {
  const element = linkPicture(wanted);
  const remove = await layOut(element);
  try {
    const picture = startPicture(element, 2);
    picture.draw(element);
    return await png(picture.canvas);
  } finally {
    remove();
  }
}
