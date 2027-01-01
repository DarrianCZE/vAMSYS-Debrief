import { h } from '../js/dom.js';
import { bars } from '../js/bars.js';
import { bigNumber, fitLine, sized } from '../js/shapes.js';

export default {
  tones: ['secondary', 'primary', 'white'],
  seconds: 7,
  render(root, data, { t, number }) {
    const label = t('airports.label', { count: data.visited });
    root.append(h('div', { class: data.base ? 'body' : 'body middle' },
      bigNumber(number(data.visited), data.base ? 104 : 220),
      h('h1', { class: 'lead' }, label),
      data.base && h('div', { class: 'sign' },
        h('p', { class: 'sign-label' }, t('airports.base')),
        sized('p', 'sign-code', fitLine(data.base.code, 84, 280), data.base.code),
        h('p', { class: 'sign-name' }, data.base.name)),
      data.top.length > 0 && [
        h('h2', { class: 'sub section' }, t('airports.top')),
        bars(data.top.map((a) => [a.code, number(a.count), a.name]), { firstIsLarge: false }),
      ]));
  },
  describe: (data, { t, number }) => [
    `${number(data.visited)} ${t('airports.label', { count: data.visited })}.`,
    data.base && `${t('airports.base')}: ${data.base.name}.`,
    data.top.length > 0 && `${t('airports.top')}: ${data.top.map((a) => `${a.name}, ${number(a.count)}`).join('; ')}.`,
  ].filter(Boolean).join(' '),
};
