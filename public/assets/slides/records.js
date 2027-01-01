import { h } from '../js/dom.js';
import { backdrop, bigNumber, path } from '../js/shapes.js';

const lines = (data, { t, date }) => ({
  day: t('records.day', { count: data.inOneDay }),
  dayText: t('records.day_text', { date: date(data.day) }),
  run: t('records.run', { count: data.run }),
  runText: t('records.run_text'),
});

export default {
  tones: ['secondary', 'primary'],
  seconds: 7,
  render(root, data, ctx) {
    const text = lines(data, ctx);
    root.append(
      // The curve of the flights slide, the other way round.
      backdrop(
        path('M0 250 C120 440 260 520 390 540 L390 844 L0 844 Z', 'fill-accent'),
        path('M0 208 C128 410 260 484 390 504 L390 540 C260 520 120 440 0 250 Z', 'fill-white')),
      h('div', { class: 'body split' },
        h('div', { class: 'right' }, bigNumber(ctx.number(data.inOneDay)), h('h1', { class: 'lead' }, text.day), h('p', { class: 'note' }, text.dayText)),
        h('div', { class: 'on-accent' }, bigNumber(ctx.number(data.run)), h('p', { class: 'lead' }, text.run), h('p', { class: 'note narrow' }, text.runText))),
    );
  },
  describe(data, ctx) {
    const text = lines(data, ctx);
    return `${ctx.number(data.inOneDay)} ${text.day}. ${text.dayText} ${ctx.number(data.run)} ${text.run}. ${text.runText}`;
  },
};
