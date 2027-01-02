import { h, s } from '../js/dom.js';
import { comparison, layOutBy, moveDown, shrink } from '../js/layout.js';
import { bigNumber, fitLine, planeOnLine, sized } from '../js/shapes.js';

const laps = (data, { t, laps: format, percent }) =>
  data.laps >= 1 ? [format(data.laps), t('distance.laps')] : [percent(Math.max(1, Math.round(data.laps * 100))), t('distance.percent')];
const compared = (data, { t, distanceUnit, va }) => data.one_in && t('distance.compare', { count: data.one_in, unit: distanceUnit, va_name: va.name });

export default {
  tones: ['white', 'secondary', 'primary'],
  seconds: 6,
  render(root, data, ctx) {
    const [amount, label] = laps(data, ctx);
    const total = bigNumber(ctx.distance(data.distance), 112);
    const line = comparison(compared(data, ctx));
    const globe = h('div', { class: 'globe', 'aria-hidden': 'true' },
      s('svg', { viewBox: '0 0 560 560' },
        s('circle', { cx: 280, cy: 280, r: 250, class: 'fill-accent' }),
        planeOnLine([[34, 236], [150, 150], [410, 150], [526, 236]], 0.755, 2.4, 'line-on-accent', 'fill-on-accent outline-accent')));
    root.append(
      globe,
      h('div', { class: 'body split' },
        h('div', null,
          h('h1', { class: 'lead' }, ctx.t('distance.heading')),
          h('div', { class: 'gap' }, total),
          h('p', { class: 'lead' }, ctx.distanceUnit),
          line),
        h('div', { class: 'on-accent center globe-text' },
          sized('div', 'huge', fitLine(amount, 96, 220), amount),
          h('p', { class: 'sub' }, label))),
    );
    if (!line) return;
    const from = Number(total.style.getPropertyValue('--size'));
    layOutBy(root, ({ at }) => {
      // First the globe moves down a little. If that isn't enough, the number gets smaller.
      const gap = () => at(globe).top + 30 - at(line).bottom - 14;
      total.style.setProperty('--size', from);
      moveDown(globe, 0);
      moveDown(globe, Math.min(28, Math.max(0, -gap())));
      shrink(total, from, 72, () => gap() >= 0);
    });
  },
  describe: (data, ctx) => `${ctx.t('distance.heading')} ${ctx.distance(data.distance)} ${ctx.distanceUnit}. ${[compared(data, ctx), `${laps(data, ctx).join(' ')}.`].filter(Boolean).join(' ')}`,
};
