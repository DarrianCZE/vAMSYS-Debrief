import { h } from '../js/dom.js';
import { backdrop, bigNumber, fitWords, path, sized } from '../js/shapes.js';

const hours = (data) => Math.floor(data.minutes / 60);
const lines = (data, { t, number }) => {
  const days = Math.floor(hours(data) / 24);
  return {
    flights: t('flights.flights', { count: data.flights, first_name: data.name }),
    hours: t('flights.hours', { count: hours(data) }),
    days: days >= 2 ? t('flights.days', { number: number(days) }) : '',
  };
};

export default {
  tones: ['primary'],
  seconds: 7,
  render(root, data, ctx) {
    const text = lines(data, ctx);
    root.append(
      backdrop(
        path('M0 560 C130 540 270 430 390 200 L390 844 L0 844 Z', 'fill-secondary'),
        path('M0 524 C130 504 262 400 390 158 L390 200 C270 430 130 540 0 560 Z', 'fill-white')),
      h('div', { class: 'body split' },
        // Keep clear of the curve, which comes down on the right.
        h('div', null, bigNumber(ctx.number(data.flights), 168, 290), sized('h1', 'lead-sized', fitWords(text.flights, 32, 250), text.flights)),
        h('div', { class: 'on-secondary right' },
          bigNumber(ctx.number(hours(data))),
          h('p', { class: 'lead' }, text.hours),
          text.days && h('p', { class: 'note' }, text.days))),
    );
  },
  describe(data, ctx) {
    const text = lines(data, ctx);
    return `${ctx.number(data.flights)} ${text.flights} ${ctx.number(hours(data))} ${text.hours}. ${text.days}`;
  },
};
