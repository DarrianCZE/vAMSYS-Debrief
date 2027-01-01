import { h } from '../js/dom.js';
import { bars } from '../js/bars.js';
import { fitLine, fitWords, sized, tail } from '../js/shapes.js';

export default {
  tones: ['secondary', 'white', 'primary'],
  seconds: 7,
  render(root, data, { t, number }) {
    const heading = t('aircraft.heading', { aircraft: data.types[0].name });
    root.append(h('div', { class: 'body' },
      sized('h1', 'heading-sized', fitWords(heading, heading.length > 60 ? 27 : heading.length > 40 ? 32 : 40), heading),
      bars(data.types.map((type) => [type.name, number(type.count)])),
      data.tails.length > 0 && [
        h('h2', { class: 'sub section' }, t('aircraft.tails')),
        h('ul', { class: 'tails' }, data.tails.map((a) => h('li', null,
          tail('tail'),
          sized('strong', '', fitLine(a.registration, 19, 104), a.registration),
          h('span', null, t('count.flights', { count: a.count, number: number(a.count) }))))),
      ]));
  },
  describe: (data, { t, number }) => [
    t('aircraft.heading', { aircraft: data.types[0].name }),
    data.types.map((type) => `${type.name}: ${t('count.flights', { count: type.count, number: number(type.count) })}`).join('. '),
    data.tails.length > 0 && `${t('aircraft.tails')}: ${data.tails.map((a) => `${a.registration}, ${number(a.count)}`).join('; ')}`,
  ].filter(Boolean).join('. '),
};
