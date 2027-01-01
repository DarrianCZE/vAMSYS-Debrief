// A list whose rows can be dragged by their handle, moved with the arrow keys, or opened to move them with buttons.
import { h, s, reducedMotion } from './dom.js';
import { button, setUsable, symbol } from './ui.js';

const lines = () => s('svg', { viewBox: '0 0 24 24', width: 24, height: 24, 'aria-hidden': 'true' }, s('path', { d: 'M4 7 L20 7 M4 12 L20 12 M4 17 L20 17' }));
const EDGE = 80; // pixels from the edge of the window where it starts to scroll

/**
 * @param items    the list, changed in place. Every entry needs to be unique
 * @param fixed    how many rows at the end always stay there
 * @param handle   (item) => what the handle moves, for screen readers
 * @param name     (item) => what is announced after a move
 * @param row      (item, index, isOpen) => { number, off, text, control, detail }
 * @param locked   nothing can be moved or opened
 * @param onChange after a move, before the rows are drawn again; onOpen after a row was opened or got the focus
 */
export function createRows(items, { fixed = 0, handle, name, row, locked = false, onChange, onOpen = () => {} }) {
  const list = h('ol', { class: 'rows' });
  const live = h('div', { class: 'sr-only', role: 'status' });
  let open = null;
  let skipClick = false;
  const places = new Map(); // item => its row
  const movable = () => items.length - fixed;
  const tops = () => new Map([...places].map(([item, element]) => [item, element.getBoundingClientRect().top]));

  /** The other rows make room. */
  function glide(before) {
    if (reducedMotion()) return;
    for (const [item, element] of places) {
      const shift = (before.get(item) ?? element.getBoundingClientRect().top) - element.getBoundingClientRect().top;
      if (Math.abs(shift) > 1) element.animate([{ transform: `translateY(${shift}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
    }
  }
  function move(from, to, focus = '.row-handle') {
    if (locked || to < 0 || to >= movable() || from === to) return;
    const before = tops();
    const [item] = items.splice(from, 1);
    items.splice(to, 0, item);
    onChange();
    draw();
    places.get(item).querySelector(focus).focus();
    glide(before);
    live.textContent = `${name(item)}, place ${to + 1} of ${items.length}`;
  }

  function startDrag(event, item) {
    skipClick = false;
    if (locked || event.button !== 0) return;
    const grip = event.currentTarget;
    places.forEach((element) => element.getAnimations().forEach((animation) => animation.finish()));
    const from = items.indexOf(item);
    const boxes = [...list.children].map((element) => { const r = element.getBoundingClientRect(); return { element, middle: r.top + scrollY + r.height / 2, height: r.height }; });
    const start = event.clientY + scrollY;
    let pointer = event.clientY;
    let to = from;
    let dragging = false;
    let frame = 0;
    const follow = () => {
      const shift = pointer + scrollY - start;
      if (!dragging && Math.abs(shift) < 5) return;
      if (!dragging) {
        dragging = true;
        list.classList.add('is-sorting');
        boxes[from].element.classList.add('is-dragged');
        frame = requestAnimationFrame(scrollAtEdge);
      }
      const middle = boxes[from].middle + shift;
      to = boxes.filter((box, i) => i !== from && i < movable() && box.middle < middle).length;
      boxes.forEach(({ element }, i) => {
        const step = i === from ? shift : i > from && i <= to ? -boxes[from].height : i < from && i >= to ? boxes[from].height : 0;
        element.style.transform = step ? `translateY(${step}px)` : '';
      });
    };
    const scrollAtEdge = () => {
      const step = pointer < EDGE ? -10 : pointer > innerHeight - EDGE ? 10 : 0;
      if (step) { scrollBy(0, step); follow(); }
      frame = requestAnimationFrame(scrollAtEdge);
    };
    const end = (keep) => {
      grip.removeEventListener('pointermove', onMove);
      grip.removeEventListener('pointerup', onUp);
      grip.removeEventListener('pointercancel', onCancel);
      removeEventListener('keydown', onKey, true);
      cancelAnimationFrame(frame);
      if (!dragging) return;
      skipClick = true;
      const before = tops();
      list.classList.remove('is-sorting');
      boxes.forEach(({ element }) => { element.style.transform = ''; element.classList.remove('is-dragged'); });
      if (keep && to !== from) {
        // Glide from where the rows are now, not from where they started.
        move(from, to);
        glide(before);
      } else glide(before);
    };
    const onMove = (next) => { pointer = next.clientY; follow(); };
    const onUp = () => end(true);
    const onCancel = () => end(false);
    const onKey = (key) => { if (key.key === 'Escape' && dragging) { key.preventDefault(); end(false); } };
    grip.setPointerCapture(event.pointerId);
    grip.addEventListener('pointermove', onMove);
    grip.addEventListener('pointerup', onUp);
    grip.addEventListener('pointercancel', onCancel);
    addEventListener('keydown', onKey, true);
  }

  /** Opens a row, or closes it if it is open. */
  function toggleRow(item, focus) {
    open = open === item ? null : item;
    draw();
    places.get(item)?.querySelector(focus)?.focus();
    if (open) onOpen(item);
  }
  const moveButtons = (item) => {
    const at = items.indexOf(item);
    const up = button('Move up', () => move(items.indexOf(item), items.indexOf(item) - 1, '.row-up'), { look: 'small row-up' });
    const down = button('Move down', () => move(items.indexOf(item), items.indexOf(item) + 1, '.row-down'), { look: 'small row-down' });
    setUsable(up, at > 0);
    setUsable(down, at < movable() - 1);
    return [up, down];
  };

  function draw() {
    places.clear();
    list.replaceChildren(...items.map((item, i) => {
      const stays = i >= movable();
      const { number, off = false, text, control, detail } = row(item, i, open === item);
      const isOpen = open === item;
      const grip = stays ? h('span', { class: 'row-lock' }, symbol('locked', 20)) : h('button', {
        class: 'row-handle', type: 'button', 'aria-label': `Move ${handle(item)}`, 'aria-expanded': String(isOpen), 'aria-disabled': locked ? 'true' : null,
        onfocus: () => onOpen(item),
        // The click at the end of a drag is none. Keys have no "detail".
        onclick: (event) => { if (!locked && !(skipClick && event.detail > 0)) toggleRow(item, '.row-handle'); },
        onpointerdown: (event) => startDrag(event, item),
        onkeydown: (event) => {
          const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
          if (!step) return;
          event.preventDefault();
          move(items.indexOf(item), items.indexOf(item) + step);
        },
      }, lines());
      const element = h('li', { class: isOpen ? 'is-open' : null },
        h('div', { class: 'row-line' }, grip, h('span', { class: off ? 'row-number is-off' : 'row-number', 'aria-hidden': 'true' }, number), h('div', { class: off ? 'row-text is-off' : 'row-text' }, text), control),
        isOpen && h('div', { class: 'row-detail' }, detail?.(stays ? [] : moveButtons(item)) ?? h('div', { class: 'row-buttons' }, moveButtons(item))));
      places.set(item, element);
      return element;
    }));
  }
  draw();
  return { element: h('div', null, list, live), draw, toggleRow, setOpen: (item) => { open = item; draw(); }, find: (item) => places.get(item) };
}
