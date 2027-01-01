import { h } from '../js/dom.js';
import { sized, stripe } from '../js/shapes.js';

const size = (text) => (text.length > 320 ? 20 : text.length > 180 ? 25 : text.length > 90 ? 32 : 42);

export default {
  tones: ['primary', 'secondary', 'white'],
  seconds: 8,
  render(root, data) {
    root.append(
      stripe(),
      h('div', { class: 'body middle' },
        sized('p', 'message', size(data.message), data.message),
        data.signed && h('p', { class: 'sub gap' }, data.signed)),
    );
  },
  describe: (data) => `${data.message} ${data.signed}`,
};
