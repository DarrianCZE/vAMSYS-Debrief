import { h } from '../js/dom.js';
import { fitWords, sized, tail } from '../js/shapes.js';

export default {
  tones: ['secondary', 'primary'],
  seconds: 5,
  render(root, data, { t, va, year }) {
    const values = { first_name: data.name, va_name: va.name, year };
    const name = t('welcome.heading', values);
    root.append(
      tail('welcome-tail'),
      h('div', { class: 'body' },
        h('p', { class: 'lead' }, t('welcome.hello', values)),
        sized('h1', 'huge', fitWords(name, 104), name),
        h('p', { class: 'note wide-gap' }, t('welcome.text', values))),
    );
  },
  describe: (data, { t, va, year }) => `${t('welcome.hello')} ${data.name}. ${t('welcome.text', { va_name: va.name, year })}`,
};
