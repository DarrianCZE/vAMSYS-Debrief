// Slides that depend on how long their texts are: they measure them and make room. And the line with a comparison.
import { h } from './dom.js';

/** The bar with one sentence that compares the pilot with the airline. Without a sentence, there is no bar and no empty place. */
export const comparison = (sentence) => sentence && h('p', { class: 'comparison' }, sentence);

/**
 * Lays a slide out as soon as it is on the page, and again whenever its size changes.
 * @param arrange gets the size of the slide and measures elements, everything in design pixels of so many units:
 *                at(element) is its box, letters(element) the box of its text only
 */
export function layOutBy(root, arrange) {
  const ruler = h('span', { class: 'ruler', 'aria-hidden': 'true' });
  root.append(ruler);
  root.layOut = () => {
    const own = root.getBoundingClientRect();
    const unit = ruler.getBoundingClientRect().width / 100;
    if (!unit || !own.width) return;
    // Compared with the slide itself, so the small previews and a slide that moves in give the same result.
    const box = ({ left, top, right, bottom }) => ({ left: (left - own.left) / unit, top: (top - own.top) / unit, right: (right - own.left) / unit, bottom: (bottom - own.top) / unit });
    arrange({
      width: own.width / unit,
      height: own.height / unit,
      unit,
      at: (element) => box(element.getBoundingClientRect()),
      letters: (element) => { const range = document.createRange(); range.selectNodeContents(element); return box(range.getBoundingClientRect()); },
    });
  };
  const observer = new ResizeObserver(() => (root.isConnected ? root.layOut() : observer.disconnect()));
  observer.observe(root);
  document.fonts.ready.then(() => root.layOut());
}

/** Moves a drawing down by so many design pixels, see --down in the styles. */
export const moveDown = (element, pixels) => element.style.setProperty('--down', pixels.toFixed(1));

/** Makes a text smaller in small steps until it fits, but never smaller than the least size. */
export function shrink(element, from, least, fits) {
  for (let size = from; ; size = Math.max(least, size - 2)) {
    element.style.setProperty('--size', size.toFixed(1));
    if (size <= least || fits(size)) return;
  }
}

/** The height of a curve at x. @param xs, ys its four points, like C in a path. x has to grow all the way */
export function curveHeight(xs, ys) {
  const at = ([a, b, c, d], t) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
  return (x) => {
    let [low, high] = [0, 1];
    for (let i = 0; i < 30; i++) {
      const middle = (low + high) / 2;
      if (at(xs, middle) < x) low = middle;
      else high = middle;
    }
    return at(ys, low);
  };
}
