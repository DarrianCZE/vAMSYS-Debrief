import { h, s } from '../js/dom.js';
import { bigNumber, path, stripe } from '../js/shapes.js';

export default {
  tones: ['primary', 'white', 'secondary'],
  seconds: 6,
  render(root, data, { t, number }) {
    root.append(stripe(), h('div', { class: 'body' },
      bigNumber(number(data.count), 150),
      h('h1', { class: 'lead' }, t('badges.heading', { count: data.count })),
      h('ul', { class: 'badges' }, data.names.map((name) => h('li', null,
        s('svg', { viewBox: '-22 -22 44 44', class: 'badge' }, s('circle', { r: 22, class: 'fill-accent' }), path('M0 -13 L3.8 -4.5 13 -4 5.800 2 8.200 11 0 6 -8.200 11 -5.800 2 -13 -4 -3.800 -4.500 Z', 'fill-on-accent')),
        h('span', null, name))))));
  },
  describe: (data, { t, number }) => `${number(data.count)} ${t('badges.heading', { count: data.count })}: ${data.names.join(', ')}.`,
};
