import { h } from '../js/dom.js';
import { fitWords, sized, tail } from '../js/shapes.js';
import { titleName, titleText } from '../js/titles.js';

export default {
  tones: ['secondary', 'primary', 'white'],
  seconds: 6,
  render(root, data, ctx) {
    const name = titleName(data, ctx.t);
    root.append(
      tail('title-tail', true),
      h('div', { class: 'body' },
        h('p', { class: 'lead' }, ctx.t('title.heading', { first_name: ctx.firstName })),
        // A hyphen is a good place for a new line, too.
        sized('h1', 'huge gap', fitWords(name.replaceAll('-', '- '), 104), name),
        h('p', { class: 'note wide-gap' }, titleText(data, ctx))),
    );
  },
  describe: (data, ctx) => `${ctx.t('title.heading', { first_name: ctx.firstName })}: ${titleName(data, ctx.t)}. ${titleText(data, ctx)}`,
};
