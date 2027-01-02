import { h, reducedMotion, s } from '../js/dom.js';
import { createGlobe } from '../js/globe.js';
import { LAND } from '../js/globe-land.js';
import { backdrop, bigNumber, path } from '../js/shapes.js';

const CURVE = 652 / 844; // where the globe ends, as a part of the slide
const SIGN = { from: 800, sway: 1200, times: 2, hand: 10, globe: 26 }; // milliseconds and design pixels
/** Where the zoom buttons are on a phone of 390 x 844. Saved files have none, but show the same view. */
const BUTTONS = { left: 322, top: 472 };

const hand = () => h('span', { class: 'map-hand' }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
  path('M8.9 8.1 a1.75 1.75 0 0 1 3.5 0 V13 l4.9 .95 c1.45 .3 2.4 1.6 2.2 3.05 l-.55 3.5 a3 3 0 0 1 -3 2.5 h-4.1 a3.2 3.2 0 0 1 -2.5 -1.2 l-4.1 -5.1 a1.5 1.5 0 0 1 2.1 -2.1 l1.55 1.15 Z', 'hand-shape'),
  path('M5.6 2.2 L2.8 5 L5.6 7.8 M15.7 2.2 L18.5 5 L15.7 7.8 M2.8 5 L7.4 5 M13.9 5 L18.5 5', 'hand-arrows')));
const zoomButton = (label, d, onclick) => h('button', { type: 'button', 'aria-label': label, onclick: ({ currentTarget }) => { if (currentTarget.getAttribute('aria-disabled') !== 'true') onclick(); } },
  s('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' }, path(d)));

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
    const pointer = still ? null : hand();
    const sign = h('div', { class: 'map-sign' }, pointer, hint);
    const zoomIn = zoomButton(t('map.zoom_in'), 'M10 3 L10 17 M3 10 L17 10', () => globe.zoomIn());
    const zoomOut = zoomButton(t('map.zoom_out'), 'M3 10 L17 10', () => globe.zoomOut());
    const zoom = h('div', { class: 'map-zoom' }, zoomIn, zoomOut);
    const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
    let touched = still;
    let swaying = 0;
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
      sign);
    if (!still) root.append(reset, zoom);

    /** The sign has done its work with the first touch, and doesn't come back. */
    function endSign() {
      touched = true;
      cancelAnimationFrame(swaying);
      pointer.hidden = true;
    }
    /** The hand moves to both sides, and the globe with it. That isn't turning, so the story goes on. */
    function sway() {
      const began = performance.now();
      const unit = ruler.getBoundingClientRect().width / 100;
      const move = (now) => {
        const turns = (now - began - SIGN.from) / SIGN.sway;
        // Slows down at both ends, and stops where it began.
        const way = turns > 0 && turns < SIGN.times ? Math.sin(2 * Math.PI * turns) : 0;
        pointer.style.transform = way === 0 ? '' : `translateX(${way * SIGN.hand * unit}px)`;
        if (turns > 0) globe.rock(way * SIGN.globe);
        if (turns < SIGN.times) swaying = requestAnimationFrame(move);
      };
      swaying = requestAnimationFrame(move);
    }

    const globe = createGlobe(canvas, {
      land: LAND, airports: data.airports, routes: data.routes, still,
      colours: { sea: colours.primary, land: colours['map-land'], route: colours['map-route'], text: colours['on-primary'] },
      onTurn() {
        endSign();
        ctx.pause?.();
      },
      onChange({ hidden, moved, canZoomIn, canZoomOut }) {
        // After the first touch, only the airports on the far side are worth a text.
        sign.hidden = moved || (touched && hidden === 0);
        reset.hidden = !moved;
        zoomIn.setAttribute('aria-disabled', String(!canZoomIn));
        zoomOut.setAttribute('aria-disabled', String(!canZoomOut));
        const words = still ? t('map.beyond', { count: hidden }) : hidden ? t('map.more', { count: hidden }) : t(mouse ? 'map.look.scroll' : 'map.look.pinch');
        if (hint.textContent !== words) hint.textContent = words;
      },
    });
    // Called by the story or the saved pages once the slide is part of the page.
    root.layOut = () => {
      if (still) return globe.layOut(390, 652, 1, { buttons: BUTTONS });
      const area = root.getBoundingClientRect();
      if (area.width === 0) return undefined;
      const unit = ruler.getBoundingClientRect().width / 100;
      const edges = (element) => {
        const { left, right, top } = element.getBoundingClientRect();
        return { left: (left - area.left) / unit, right: (right - area.left) / unit, top: (top - area.top) / unit };
      };
      const { hidden } = reset;
      reset.hidden = false; // to measure it
      const taken = { buttons: edges(zoom), corner: edges(reset) };
      reset.hidden = hidden;
      return globe.layOut(root.clientWidth, root.clientHeight * CURVE, unit, taken);
    };
    if (still) return () => globe.destroy();

    const observer = new ResizeObserver(() => root.layOut());
    observer.observe(root);
    document.fonts.load('800 16px Archivo').then(() => {
      if (!canvas.isConnected) return;
      root.layOut(); // "Reset view" can have another width now
      globe.fontReady();
    }, () => {});
    requestAnimationFrame(() => {
      if (!canvas.isConnected || touched) return;
      globe.start();
      if (!reducedMotion()) sway();
    });

    canvas.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !globe.key(event.key)) return;
      event.preventDefault();
      event.stopPropagation(); // otherwise the story would change the slide
    });
    // A mouse must not focus the globe: afterwards, the arrow keys should still change the slide.
    canvas.addEventListener('mousedown', (event) => event.preventDefault());
    root.addEventListener('pointerdown', (event) => {
      if (event.target.closest('button') || !globe.press(event)) return;
      event.stopPropagation(); // the story would take the second finger for a tap or swipe
      ctx.takeOver?.();
    });
    root.addEventListener('wheel', (event) => { if (globe.wheel(event)) event.preventDefault(); }, { passive: false });
    const move = (event) => { if (globe.move(event) === 'started') ctx.takeOver?.(); };
    const release = (event) => globe.release(event);
    addEventListener('pointermove', move);
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
    return () => {
      cancelAnimationFrame(swaying);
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
