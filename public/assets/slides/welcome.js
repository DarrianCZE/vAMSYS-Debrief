import { h } from '../js/dom.js';
import { fitWords, path, scene, sized } from '../js/shapes.js';

const GROUND = 'M0 114 C130 110 270 88 390 34 L390 458 L0 458 Z';
const EDGE = 'M0 84 C130 80 270 58 390 0 L390 34 C270 88 130 110 0 114 Z';
/** The side lines, the middle line and the threshold of the runway. */
const MARKS = 'M242.8 100 L244.4 100 L-58.0 458 L-80.0 458 Z M272.5 100 L274.1 100 L352.0 458 L330.0 458 Z M254.6 108 L256.8 108 L253.1 120 L250.1 120 Z M245.6 132 L249.3 132 L243.8 150 L238.9 150 Z M232.2 168 L238.2 168 L229.5 196 L221.7 196 Z M212.0 222 L221.4 222 L208.3 264 L196.4 264 Z M181.5 304 L195.9 304 L176.6 366 L158.3 366 Z M4.8 404 L27.2 404 L-12.0 458 L-38.0 458 Z M44.8 404 L67.2 404 L34.5 458 L8.5 458 Z M84.8 404 L107.2 404 L81.0 458 L55.0 458 Z M124.8 404 L147.2 404 L127.5 458 L101.5 458 Z M164.8 404 L187.2 404 L174.0 458 L148.0 458 Z M204.8 404 L227.1 404 L220.5 458 L194.5 458 Z M244.8 404 L267.1 404 L267.0 458 L241.0 458 Z M284.8 404 L307.1 404 L313.5 458 L287.5 458 Z';

export default {
  tones: ['secondary', 'primary'],
  seconds: 5,
  render(root, data, { t, va, year }) {
    const values = { first_name: data.name, va_name: va.name, year };
    const name = t('welcome.heading', values);
    root.append(
      h('div', { class: 'body has-scene' },
        h('div', { class: 'scene-text' },
          h('p', { class: 'lead' }, t('welcome.hello', values)),
          sized('h1', 'huge', fitWords(name, 104), name),
          h('p', { class: 'note wide-gap' }, t('welcome.text', values))),
        // With less room, the runway gets flatter, as if seen from lower down.
        scene('0 0 390 458', 'none', 458, path(GROUND, 'fill-accent'), path(EDGE, 'fill-white'), path(MARKS, 'fill-on-accent'))),
    );
  },
  describe: (data, { t, va, year }) => `${t('welcome.hello')} ${data.name}. ${t('welcome.text', { va_name: va.name, year })}`,
};
