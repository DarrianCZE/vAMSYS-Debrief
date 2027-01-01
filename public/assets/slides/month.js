import { h } from '../js/dom.js';
import { fitLine, sized } from '../js/shapes.js';

export default {
  tones: ['primary', 'secondary', 'white'],
  seconds: 6,
  render(root, data, { t, number, month, monthLetter }) {
    const name = month(data.month);
    const most = Math.max(...data.months);
    root.append(h('div', { class: 'body' },
      h('p', { class: 'lead' }, t('month.heading')),
      sized('h1', 'huge', fitLine(name, 110), name),
      h('p', { class: 'lead gap' }, t('count.flights', { count: data.count, number: number(data.count) })),
      h('div', { class: 'months' }, data.months.map((count, i) =>
        h('div', { class: i + 1 === data.month ? 'month is-best' : 'month', vars: { share: (count / most).toFixed(3) } },
          h('span', { class: 'month-bar' }), h('span', { class: 'month-letter' }, monthLetter(i + 1)))))));
  },
  describe: (data, { t, number, month }) => `${t('month.heading')}: ${month(data.month)}, ${t('count.flights', { count: data.count, number: number(data.count) })}.`,
};
