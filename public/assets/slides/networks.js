import { h } from '../js/dom.js';
import { bars } from '../js/bars.js';
import { stripe } from '../js/shapes.js';

export default {
  tones: ['white', 'primary', 'secondary'],
  seconds: 6,
  render(root, data, { t, number }) {
    root.append(stripe(), h('div', { class: 'body' }, h('h1', { class: 'heading' }, t('networks.heading')), bars(data.networks.map((n) => [n.name, number(n.count)]))));
  },
  describe: (data, { t, number }) =>
    `${t('networks.heading')} ${data.networks.map((n) => `${n.name}: ${t('count.flights', { count: n.count, number: number(n.count) })}`).join('. ')}.`,
};
