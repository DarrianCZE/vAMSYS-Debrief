import { h } from '../js/dom.js';
import { backdrop, bigNumber, drawing, path, planeOnBand } from '../js/shapes.js';

const airport = (data, t) => (data.airport ? t('landing.airport', { airport: data.airport.name }) : '');

export default {
  tones: ['primary', 'white', 'secondary'],
  seconds: 6,
  render(root, data, { t, number }) {
    root.append(
      // The curve comes down from the right and flattens into the runway.
      backdrop(
        path('M390 392 C300 560 190 640 0 640 L0 844 L390 844 Z', 'fill-accent'),
        path('M390 356 C300 524 190 606 0 606 L0 640 C190 640 300 560 390 392 Z', 'fill-white', { 'data-band': true })),
      drawing('runway', '0 0 390 204', path('M-10 166 L400 166', 'line-on-accent runway-line')),
      planeOnBand([[390, 374], [300, 542], [190, 623], [0, 623]], 0.5, 128, 'fill-white outline'),
      h('div', { class: 'body' },
        h('h1', { class: 'lead' }, t('landing.heading')),
        bigNumber(number(data.rate)),
        h('p', { class: 'lead' }, t('unit.fpm')),
        h('p', { class: 'note narrow' }, airport(data, t)),
        h('p', { class: 'note on-accent bottom landing-text' }, t('landing.text'))),
    );
  },
  describe: (data, { t, number }) => `${t('landing.heading')}: ${number(data.rate)} ${t('unit.fpm')} ${airport(data, t)}. ${t('landing.text')}`,
};
