import { h, s } from '../js/dom.js';
import { bigNumber, drawing } from '../js/shapes.js';

export default {
  tones: ['secondary', 'primary', 'white'],
  seconds: 6,
  render(root, data, { t, number }) {
    const windows = [];
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 7; column++) {
        windows.push(s('rect', { x: column * 60 - 12, y: row * 104, width: 42, height: 66, rx: 20, class: (row * 7 + column) % 5 === 2 ? 'fill-white' : 'fill-accent' }));
      }
    }
    root.append(
      drawing('windows', '0 0 390 276', ...windows),
      h('div', { class: 'body' },
        h('h1', { class: 'heading' }, t('passengers.heading')),
        h('div', { class: 'wide-gap' }, bigNumber(number(data.passengers), 130)),
        h('p', { class: 'lead' }, t('passengers.label', { count: data.passengers }))),
    );
  },
  describe: (data, { t, number }) => `${t('passengers.heading')} ${number(data.passengers)} ${t('passengers.label', { count: data.passengers })}.`,
};
