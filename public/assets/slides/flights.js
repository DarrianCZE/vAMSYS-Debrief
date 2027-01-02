import { h } from '../js/dom.js';
import { comparison, curveHeight, layOutBy, shrink } from '../js/layout.js';
import { backdrop, bigNumber, fitWords, path, sized } from '../js/shapes.js';

const hours = (data) => Math.floor(data.minutes / 60);
const lines = (data, { t, number, percent, va }) => {
  const days = Math.floor(hours(data) / 24);
  return {
    flights: t('flights.flights', { count: data.flights, first_name: data.name }),
    hours: t('flights.hours', { count: hours(data) }),
    compared: data.longer && t('flights.compare', { percent: percent(data.longer), va_name: va.name }),
    days: days >= 2 ? t('flights.days', { number: number(days) }) : '',
  };
};

export default {
  tones: ['primary'],
  seconds: 7,
  render(root, data, ctx) {
    const text = lines(data, ctx);
    const time = bigNumber(ctx.number(hours(data)));
    root.append(
      backdrop(
        path('M0 560 C130 540 270 430 390 200 L390 844 L0 844 Z', 'fill-secondary'),
        path('M0 524 C130 504 262 400 390 158 L390 200 C270 430 130 540 0 560 Z', 'fill-white')),
      h('div', { class: 'body split' },
        // Keep clear of the curve, which comes down on the right.
        h('div', null, bigNumber(ctx.number(data.flights), 168, 290), sized('h1', 'lead-sized', fitWords(text.flights, 32, 250), text.flights)),
        h('div', { class: 'on-secondary right' },
          time,
          h('p', { class: 'lead' }, text.hours),
          comparison(text.compared),
          text.days && h('p', { class: 'note' }, text.days))),
    );
    if (!text.compared) return;
    // The line pushes the hours up, so they shrink until they are clear of the curve.
    const from = Number(time.style.getPropertyValue('--size'));
    layOutBy(root, ({ width, height, at, letters }) => {
      const edge = curveHeight([0, 130, 270, 390].map((x) => (x / 390) * width), [560, 540, 430, 200].map((y) => (y / 844) * height));
      shrink(time, from, 80, (size) => at(time).top - size * 0.064 > edge(Math.max(0, letters(time).left)) + 8);
    });
  },
  describe(data, ctx) {
    const text = lines(data, ctx);
    return `${ctx.number(data.flights)} ${text.flights} ${ctx.number(hours(data))} ${text.hours}. ${[text.compared, text.days].filter(Boolean).join(' ')}`;
  },
};
