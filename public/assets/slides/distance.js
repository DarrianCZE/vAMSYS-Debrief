import { h, s } from '../js/dom.js';
import { bigNumber, fitLine, path, plane, sized } from '../js/shapes.js';

const laps = (data, { t, laps: format, percent }) =>
  data.laps >= 1 ? [format(data.laps), t('distance.laps')] : [percent(Math.max(1, Math.round(data.laps * 100))), t('distance.percent')];

export default {
  tones: ['white', 'secondary', 'primary'],
  seconds: 6,
  render(root, data, ctx) {
    const [amount, label] = laps(data, ctx);
    root.append(
      h('div', { class: 'globe', 'aria-hidden': 'true' },
        s('svg', { viewBox: '0 0 560 560' },
          s('circle', { cx: 280, cy: 280, r: 250, class: 'fill-accent' }),
          path('M34 236 C150 150 410 150 526 236', 'line-on-accent'),
          plane('fill-on-accent outline-accent', 'translate(400 184) rotate(108) scale(2.6)'))),
      h('div', { class: 'body split' },
        h('div', null,
          h('h1', { class: 'lead' }, ctx.t('distance.heading')),
          h('div', { class: 'gap' }, bigNumber(ctx.distance(data.distance), 112)),
          h('p', { class: 'lead' }, ctx.distanceUnit)),
        h('div', { class: 'on-accent center globe-text' },
          sized('div', 'huge', fitLine(amount, 96, 220), amount),
          h('p', { class: 'sub' }, label))),
    );
  },
  describe: (data, ctx) => `${ctx.t('distance.heading')} ${ctx.distance(data.distance)} ${ctx.distanceUnit}. ${laps(data, ctx).join(' ')}.`,
};
