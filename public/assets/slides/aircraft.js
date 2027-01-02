import { h, s } from '../js/dom.js';
import { bars } from '../js/bars.js';
import { drawing, fitLine, fitWords, path, sized } from '../js/shapes.js';

const PARKED = 'M-50.5 -16 C-50.5 -21 -39.5 -21 -39.5 -16 L-41 6 L-49 6 Z M39.5 -16 C39.5 -21 50.5 -21 50.5 -16 L49 6 L41 6 Z M0 -100 C7 -100 11 -86 11 -70 L11 -30 L96 26 C99 28 100 31 100 36 L100 42 L11 18 L9 66 L36 86 L36 95 L0 87 L-36 95 L-36 86 L-9 66 L-11 18 L-100 42 L-100 36 C-100 31 -99 28 -96 26 L-11 -30 L-11 -70 C-11 -86 -7 -100 0 -100 Z';
/** An aircraft on its stand, seen from above, with its nose at the end of the lead-in line. */
const parked = () => drawing('parked', '-104 -152 208 262',
  s('rect', { x: -3, y: -146, width: 6, height: 44, class: 'fill-on-accent' }), s('rect', { x: -34, y: -146, width: 68, height: 6, class: 'fill-on-accent' }), path(PARKED, 'fill-on-accent'));
const flights = (a, { t, number }) => t('count.flights', { count: a.count, number: number(a.count) });

export default {
  tones: ['secondary', 'white', 'primary'],
  seconds: 7,
  render(root, data, ctx) {
    const { t, number } = ctx;
    const heading = t('aircraft.heading', { aircraft: data.types[0].name });
    const codes = data.tails.some((a) => a.code);
    root.append(h('div', { class: 'body has-scene' },
      h('div', { class: 'scene-text' },
        sized('h1', 'heading-sized', fitWords(heading, heading.length > 60 ? 27 : heading.length > 40 ? 32 : 40), heading),
        bars(data.types.map((type) => [type.name, number(type.count)]))),
      h('div', { class: 'apron' },
        s('svg', { class: 'apron-edge', viewBox: '0 0 390 76', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
          path('M0 76 L0 76 C130 72 270 58 390 24 L390 80 L0 80 Z', 'fill-accent'), path('M0 52 C130 48 270 34 390 0 L390 25 C270 59 130 73 0 76.5 Z', 'fill-white')),
        h('div', { class: 'apron-ground on-accent' }, data.tails.length === 0 ? parked() : [
          h('h2', { class: 'sub' }, t('aircraft.tails')),
          h('ul', { class: 'stands' }, data.tails.map((a) => h('li', null,
            parked(),
            sized('strong', '', fitLine(a.registration, 20, 106), a.registration),
            a.code && h('span', { class: 'stand-code' }, a.code),
            h('span', null, flights(a, ctx)),
            // An empty line keeps all aircraft level.
            codes && !a.code && h('span', { 'aria-hidden': 'true' }, '\u00a0')))),
        ]))));
  },
  describe: (data, ctx) => [
    ctx.t('aircraft.heading', { aircraft: data.types[0].name }),
    data.types.map((type) => `${type.name}: ${flights(type, ctx)}`).join('. '),
    data.tails.length > 0 && `${ctx.t('aircraft.tails')}: ${data.tails.map((a) => [a.registration, a.code, flights(a, ctx)].filter(Boolean).join(', ')).join('; ')}`,
  ].filter(Boolean).join('. '),
};
