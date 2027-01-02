import { h, s } from '../js/dom.js';
import { comparison, layOutBy, moveDown } from '../js/layout.js';
import { bigNumber, drawing } from '../js/shapes.js';

const compared = (data, { t, percent, va }) => data.more && t('passengers.compare', { percent: percent(data.more), va_name: va.name });

export default {
  tones: ['secondary', 'primary', 'white'],
  seconds: 6,
  render(root, data, ctx) {
    const { t, number, tone } = ctx;
    // White windows can't be seen on white.
    const other = tone === 'white' ? 'fill-track' : 'fill-white';
    const windows = [];
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 7; column++) {
        windows.push(s('rect', { x: column * 60 - 12, y: row * 104, width: 42, height: 66, rx: 20, class: (row * 7 + column) % 5 === 2 ? other : 'fill-accent' }));
      }
    }
    const drawn = drawing('windows', '0 0 390 276', ...windows);
    const line = comparison(compared(data, ctx));
    root.append(
      drawn,
      h('div', { class: 'body' },
        h('h1', { class: 'heading' }, t('passengers.heading')),
        h('div', { class: 'wide-gap' }, bigNumber(number(data.passengers), 130)),
        h('p', { class: 'lead' }, t('passengers.label', { count: data.passengers })), line),
    );
    if (!line) return;
    layOutBy(root, ({ at }) => {
      moveDown(drawn, 0);
      moveDown(drawn, Math.max(0, at(line).bottom + 20 - at(drawn).top));
    });
  },
  describe: (data, ctx) => [`${ctx.t('passengers.heading')} ${ctx.number(data.passengers)} ${ctx.t('passengers.label', { count: data.passengers })}.`, compared(data, ctx)].filter(Boolean).join(' '),
};
