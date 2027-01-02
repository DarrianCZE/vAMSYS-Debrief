import { h } from '../js/dom.js';
import { comparison, layOutBy, moveDown, shrink } from '../js/layout.js';
import { drawing, fitLine, path, planeOnLine, sized } from '../js/shapes.js';

const text = (data, ctx) => ctx.t('longest.text', { distance: ctx.distance(data.distance), unit: ctx.distanceUnit });
const compared = (data, { t, va }) => data.times && t('longest.compare', { count: data.times, va_name: va.name });

export default {
  tones: ['white', 'secondary', 'primary'],
  seconds: 6,
  render(root, data, ctx) {
    const time = ctx.duration(data.minutes);
    const end = (airport, side) => h('div', { class: side }, sized('strong', 'code', fitLine(airport.code, 40, 130), airport.code), h('span', { class: 'route-name' }, airport.name));
    const line = comparison(compared(data, ctx));
    const size = fitLine(time, 84);
    const heading = sized('h1', 'huge gap', size, time);
    const arc = drawing('route-arc', '0 0 342 250',
      dot(22), dot(320),
      // In ink, the aircraft would nearly disappear on a dark primary.
      planeOnLine([[22, 236], [60, 40], [282, 40], [320, 236]], 0.5, 3, 'line-accent', `${ctx.tone === 'primary' ? 'fill-fg' : 'fill-ink'} outline`));
    const route = h('div', { class: 'route' }, arc,
      data.from && h('div', { class: 'route-ends' }, end(data.from, 'left'), end(data.to, 'right')));
    root.append(h('div', { class: 'body split' },
      h('div', null,
        h('p', { class: 'lead' }, ctx.t('longest.heading')),
        heading,
        h('p', { class: 'note gap' }, text(data, ctx)),
        line),
      route));
    if (!line) return;
    const body = root.querySelector('.body');
    layOutBy(root, ({ at, unit, height }) => {
      // The aircraft is the highest part, 37 below the edge of the drawing. First the free space at the bottom is used, then the time gets smaller.
      const gap = () => at(arc).top + (37 / 342) * (at(arc).right - at(arc).left) - at(line).bottom - 14;
      // A low window scrolls anyway.
      const missing = () => Math.max(-gap(), height < 600 ? 0 : (body.scrollHeight - body.clientHeight) / unit);
      heading.style.setProperty('--size', size);
      moveDown(route, 0);
      moveDown(route, Math.min(60, Math.max(0, missing())));
      shrink(heading, size, 56, () => missing() <= 0);
      // With a very long name, also a part of the edge at the bottom.
      if (missing() > 0 && height >= 600) moveDown(route, 60 + Math.min(20, missing()));
    });
  },
  describe: (data, ctx) => [
    `${ctx.t('longest.heading')}: ${ctx.duration(data.minutes)}.`, text(data, ctx), compared(data, ctx), data.from && `${data.from.name} – ${data.to.name}.`,
  ].filter(Boolean).join(' '),
};

const dot = (x) => path(`M${x - 11} 236 a11 11 0 1 0 22 0 a11 11 0 1 0 -22 0`, 'fill-accent');
