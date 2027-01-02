import { h, reducedMotion } from '../js/dom.js';
import { arrangeField } from '../js/field.js';
import { curveHeight, layOutBy } from '../js/layout.js';
import { drawing, fitLine, flippingNumber, path, plane } from '../js/shapes.js';

const FLIP = 1200; // milliseconds until the digits stand still. Then the aircraft appear
const landings = (data, { t, percent, va }) => data.softer && t('airline.landings', { percent: percent(data.softer), va_name: va.name });
const share = (data, { t, va }) => data.one_in && t('airline.share', { count: data.one_in, va_name: va.name });

export default {
  tones: ['white', 'primary', 'secondary'],
  seconds: 7,
  render(root, data, ctx) {
    const { around, number, percent, va, tone } = ctx;
    // The number keeps its place in the sentence, which can be another one in another language.
    const ofFlights = () => [number(data.one_in), around('airline.share', 'count', { count: data.one_in, va_name: va.name })];
    const [large, [before, after]] = data.softer ? [percent(data.softer), around('airline.landings', 'percent', { va_name: va.name })] : ofFlights();
    const size = fitLine(large, 156, 342 * 1.14);
    const first = flippingNumber('span', size, large);
    const words = h('span', { class: 'airline-words' }, after);
    const top = h('p', { class: 'airline-top' }, before.trim() && h('span', { class: 'airline-words is-wide' }, before), first, after.trim() && words);
    const both = data.softer && data.one_in;
    const second = both && flippingNumber('span', 84, number(data.one_in));
    const bottom = both && h('p', { class: 'airline-share' }, ofFlights()[1][0], second, ofFlights()[1][1]);
    const field = drawing('airline-field', '0 0 390 844');
    const page = h('div', { class: 'airline-page' }, field, h('h1', { class: 'airline-heading' }, ctx.t('airline.heading')), top, bottom);
    root.append(h('div', { class: 'body airline' }, page));

    let started = null;
    /** From left to right, the pilot's own one last. After a change of the size, it goes on where it was. */
    const appear = () => {
      if (started === null) return;
      const passed = performance.now() - started;
      const planes = [...field.querySelectorAll('[data-x]')].sort((a, b) => a.dataset.x - b.dataset.x);
      const own = field.querySelector('.fill-own');
      planes.forEach((one, i) => one.animate({ opacity: [0, 1] }, { duration: 180, delay: FLIP + (i / planes.length) * 600 - passed, fill: 'backwards' }));
      own.animate({ opacity: [0, 1] }, { duration: 250, delay: FLIP + (planes.length ? 750 : 0) - passed, fill: 'backwards' });
    };
    /** Called by the story, and never for a saved picture. */
    root.play = () => {
      if (reducedMotion()) return;
      started = performance.now();
      appear();
    };

    layOutBy(root, ({ width, height, at, letters }) => {
      const count = data.one_in ?? 0;
      const wide = width / 390;
      const zoom = Math.min(wide, 1.4); // a phone on its side is wide, but not high
      const rise = curveHeight([0, 130, 270, 390].map((x) => x * wide), [0, -6 * zoom, -32 * zoom, -90 * zoom]);
      const least = both ? 170 : 150;
      const start = count === 0 ? 520 : both ? 478 : 470;
      const end = () => (both ? at(bottom).top - 2 : at(page).bottom - at(page).top - 18);
      // The curve starts below the sentence. If the field gets too low, both numbers shrink.
      const room = (factor, full) => {
        first.style.setProperty('--size', (size * factor).toFixed(1));
        second && second.style.setProperty('--size', (84 * factor).toFixed(1));
        const text = at(top).bottom - at(page).top + 12 + 38 * zoom - rise(Math.max(after.trim() ? letters(words).right : 0, 24));
        return { text, from: Math.max((start * full) / 844, text) };
      };
      page.style.minHeight = '';
      let [full, from, layout] = [height, 0, null];
      const arrange = () => count === 0 || (layout = arrangeField(count, { width, top: (x) => from + rise(x), bottom: end() - at(page).top, zoom }));
      for (let factor = 1; factor >= 0.55; factor -= 0.05) {
        from = room(factor, full).from;
        if (count === 0 || end() - at(page).top - from >= least) break;
      }
      // In a very low window, the numbers stay large, and the slide scrolls.
      if ((height < 600 && count > 0 && end() - at(page).top - from < least) || (count === 0 && from > height - 120) || !arrange()) {
        const { text } = room(height < 600 ? 1 : 0.55, height);
        const below = count === 0 ? 0 : at(page).bottom - end();
        full = Math.max(text + least + below, (least + below) / (1 - start / 844));
        page.style.minHeight = `calc(var(--u) * ${full.toFixed(1)})`;
        from = Math.max((start * full) / 844, text);
        arrange();
      }

      const area = (down) => {
        const y = (rises) => (from + down + rises * zoom).toFixed(1);
        return `M0 ${y(0)} C${130 * wide} ${y(-6)} ${270 * wide} ${y(-32)} ${width} ${y(-90)} L${width} ${full} L0 ${full} Z`;
      };
      const along = (x) => 90 + (Math.atan2(rise(x + 1) - rise(x - 1), 2) * 180) / Math.PI;
      const flying = ([x, y], scale, name) => plane(name, `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${along(x).toFixed(1)}) scale(${scale.toFixed(3)})`);
      field.setAttribute('viewBox', `0 0 ${width} ${full}`);
      field.replaceChildren(
        ...(tone === 'white' ? [path(area(-38), 'fill-secondary'), path(area(-10), 'fill-white')] : [path(area(-30), 'fill-white')]),
        path(area(0), 'fill-accent'),
        ...(layout?.others ?? []).map((place) => { const one = flying(place, layout.scale, 'fill-field'); one.dataset.x = Math.round(place[0]); return one; }),
        // Only the landings: one large aircraft, because a number of them would mean nothing.
        layout ? flying(layout.own, layout.ownScale, 'fill-own') : flying([width / 2, (from + rise(width / 2) + full) / 2 + 6], 5 * zoom, 'fill-own'),
      );
      appear();
    });
  },
  describe: (data, ctx) => [`${ctx.t('airline.heading')}.`, landings(data, ctx), share(data, ctx)].filter(Boolean).join(' '),
};
