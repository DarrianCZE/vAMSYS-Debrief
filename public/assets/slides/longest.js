import { h } from '../js/dom.js';
import { drawing, fitLine, path, plane, sized } from '../js/shapes.js';

const text = (data, ctx) => ctx.t('longest.text', { distance: ctx.distance(data.distance), unit: ctx.distanceUnit });

export default {
  tones: ['white', 'secondary', 'primary'],
  seconds: 6,
  render(root, data, ctx) {
    const time = ctx.duration(data.minutes);
    const end = (airport, side) => h('div', { class: side }, sized('strong', 'code', fitLine(airport.code, 40, 130), airport.code), h('span', { class: 'route-name' }, airport.name));
    root.append(h('div', { class: 'body split' },
      h('div', null,
        h('p', { class: 'lead' }, ctx.t('longest.heading')),
        sized('h1', 'huge gap', fitLine(time, 84), time),
        h('p', { class: 'note gap' }, text(data, ctx))),
      h('div', { class: 'route' },
        drawing('route-arc', '0 0 342 250',
          path('M22 236 C60 40 282 40 320 236', 'line-accent'),
          dot(22), dot(320),
          plane('fill-ink outline', 'translate(171 89) rotate(90) scale(3)')),
        data.from && h('div', { class: 'route-ends' }, end(data.from, 'left'), end(data.to, 'right')))));
  },
  describe: (data, ctx) => [
    `${ctx.t('longest.heading')}: ${ctx.duration(data.minutes)}.`, text(data, ctx), data.from && `${data.from.name} – ${data.to.name}.`,
  ].filter(Boolean).join(' '),
};

const dot = (x) => path(`M${x - 11} 236 a11 11 0 1 0 22 0 a11 11 0 1 0 -22 0`, 'fill-accent');
