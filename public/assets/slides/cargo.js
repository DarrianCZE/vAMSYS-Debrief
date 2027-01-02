import { h, s } from '../js/dom.js';
import { comparison, layOutBy, moveDown } from '../js/layout.js';
import { bigNumber, drawing } from '../js/shapes.js';

const compared = (data, { t, percent, va }) => data.more && t('cargo.compare', { percent: percent(data.more), va_name: va.name });

const box = (x, y, width, name) => s('g', null,
  s('rect', { x, y, width, height: 84, rx: 10, class: `fill-${name}` }),
  s('path', { d: `M${x + width / 3} ${y + 14}v56M${x + (width * 2) / 3} ${y + 14}v56`, class: name === 'white' ? 'line-ink' : 'line-on-accent' }));

export default {
  tones: ['white', 'secondary', 'primary'],
  seconds: 6,
  render(root, data, ctx) {
    const line = comparison(compared(data, ctx));
    const drawn = drawing('boxes', '0 0 390 280', box(24, 192, 168, 'accent'), box(200, 192, 166, 'accent'), box(24, 100, 250, 'accent'), box(112, 8, 140, 'accent'));
    root.append(
      drawn,
      h('div', { class: 'body' },
        h('h1', { class: 'heading' }, ctx.t('cargo.heading')),
        h('div', { class: 'wide-gap' }, bigNumber(ctx.weight(data.cargo), 130)),
        h('p', { class: 'lead' }, `${ctx.weightUnit} ${ctx.t('cargo.label')}`), line),
    );
    if (!line) return;
    layOutBy(root, ({ at }) => {
      moveDown(drawn, 0);
      // The drawing starts 8 below its own edge.
      moveDown(drawn, Math.max(0, at(line).bottom + 20 - at(drawn).top - 8));
    });
  },
  describe: (data, ctx) => [`${ctx.t('cargo.heading')} ${ctx.weight(data.cargo)} ${ctx.weightUnit} ${ctx.t('cargo.label')}.`, compared(data, ctx)].filter(Boolean).join(' '),
};
