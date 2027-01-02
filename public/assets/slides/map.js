import { h } from '../js/dom.js';
import { createGlobe } from '../js/globe.js';
import { LAND } from '../js/globe-land.js';
import { backdrop, bigNumber, path } from '../js/shapes.js';

const CURVE = 652 / 844; // where the globe ends, as a part of the slide

/** The most flown route, or the only one. */
const lines = (data, { t, number }) => {
  const [from, to, flights] = data.routes[0];
  const route = `${data.airports[from].code}–${data.airports[to].code}`;
  return {
    routes: t('map.routes', { count: data.number }),
    best: data.number === 1 ? route : t('map.best', { route }),
    flights: t('count.flights', { count: flights, number: number(flights) }),
  };
};

export default {
  tones: ['primary'],
  seconds: 8,
  interactive: true,
  render(root, data, ctx) {
    const { t, number, colours, still } = ctx;
    const text = lines(data, ctx);
    const base = data.airports[0].code;
    const canvas = h('canvas', { class: 'globe-canvas', tabindex: still ? null : '0', role: still ? 'img' : 'application', 'aria-label': t('map.globe', { base }) });
    const ruler = h('span', { class: 'globe-ruler', 'aria-hidden': 'true' });
    const hint = h('p', { class: 'map-hint' });
    const reset = h('button', { class: 'map-reset', type: 'button', hidden: true, onclick: () => {
      const keyboard = reset.matches(':focus-visible');
      globe.reset();
      if (keyboard) canvas.focus(); // the button disappears
    } }, t('map.reset'));
    root.classList.add('map-slide');
    root.append(
      canvas, ruler,
      backdrop(
        path('M0 652 C130 656 280 630 390 566 L390 844 L0 844 Z', 'fill-white'),
        path('M0 674 C130 678 284 656 390 594 L390 844 L0 844 Z', 'fill-secondary')),
      h('div', { class: 'body map-body' },
        h('h1', { class: 'map-heading' }, t('map.heading')),
        h('div', { class: 'map-facts on-secondary' },
          bigNumber(number(data.number), 104, 190),
          h('div', null, h('p', { class: 'map-routes' }, text.routes), h('p', { class: 'map-best' }, text.best), h('p', { class: 'map-best' }, text.flights)))),
      hint);
    if (!still) root.append(reset);

    const globe = createGlobe(canvas, {
      land: LAND, airports: data.airports, routes: data.routes, still,
      colours: { sea: colours.primary, land: colours['map-land'], route: colours['map-route'], text: colours['on-primary'] },
      onTurn: () => ctx.pause?.(),
      onChange({ hidden, moved }) {
        hint.hidden = moved || (still && hidden === 0);
        reset.hidden = !moved;
        const words = still ? t('map.beyond', { count: hidden }) : hidden ? t('map.more', { count: hidden }) : t('map.look');
        if (hint.textContent !== words) hint.textContent = words;
      },
    });
    // Called by the story or the saved pages once the slide is part of the page.
    root.layOut = () => {
      if (still) return globe.layOut(390, 652, 1);
      const { width, height } = root.getBoundingClientRect();
      if (width > 0) globe.layOut(root.clientWidth, root.clientHeight * CURVE, ruler.getBoundingClientRect().width / 100);
      return undefined;
    };
    if (still) return () => globe.destroy();

    const observer = new ResizeObserver(() => root.layOut());
    observer.observe(root);
    document.fonts.load('800 16px Archivo').then(() => canvas.isConnected && globe.paint(), () => {});
    requestAnimationFrame(() => canvas.isConnected && globe.start());

    canvas.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !globe.key(event.key)) return;
      event.preventDefault();
      event.stopPropagation(); // otherwise the story would change the slide
    });
    // A mouse must not focus the globe: afterwards, the arrow keys should still change the slide.
    canvas.addEventListener('mousedown', (event) => event.preventDefault());
    root.addEventListener('pointerdown', (event) => { if (!event.target.closest('button')) globe.press(event); });
    const move = (event) => { if (globe.move(event) === 'started') ctx.takeOver?.(); };
    const release = () => globe.release();
    addEventListener('pointermove', move);
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
    return () => {
      observer.disconnect();
      globe.destroy();
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', release);
      removeEventListener('pointercancel', release);
    };
  },
  describe(data, ctx) {
    const text = lines(data, ctx);
    return `${ctx.t('map.heading')} ${ctx.number(data.number)} ${text.routes}. ${text.best}, ${text.flights}. ${ctx.t('airports.base')}: ${data.airports[0].code}.`;
  },
};
