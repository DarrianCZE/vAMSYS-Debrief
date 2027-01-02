import { h, s } from '../js/dom.js';
import { layOutBy } from '../js/layout.js';
import { fitLine, flippingNumber, path, sized, stripe } from '../js/shapes.js';

const shown = ({ count, more }, { number }) => `${number(count)}${more ? '+' : ''}`;
const kindName = ({ kind, count }, { t }) => t(`participation.${kind}`, { count });
/** With one kind only, its name says more than "activities", and a list would say the same again. */
const heading = (data, ctx) => (data.kinds.length === 1 ? kindName(data.kinds[0], ctx) : ctx.t('participation.heading', { count: data.count }));
const label = ({ completed }, { t }) => t(completed ? 'participation.top' : 'participation.top_flown');

export default {
  tones: ['primary', 'white', 'secondary'],
  seconds: 7,
  render(root, data, ctx) {
    const { top, kinds } = data;
    const many = kinds.length > 6;
    const total = shown(data, ctx);
    const picture = top?.picture && h('img', { class: 'ticket-picture', src: top.picture.src, alt: '' });
    const name = top && h('div', { class: 'ticket-text' },
      h('div', { class: 'ticket-words' }, h('p', { class: 'ticket-label' }, label(top, ctx)), h('p', { class: 'ticket-name' }, top.name)),
      top.completed && s('svg', { class: 'ticket-tick', viewBox: '0 0 40 40' }, s('circle', { cx: 20, cy: 20, r: 20, class: 'fill-on-accent' }), path('M11 21l6 6 12-14', 'line-accent')));
    const ticket = top && h('div', { class: `ticket${picture ? ' has-picture' : ''}${top.name.length > 30 ? ' is-long' : ''}`, vars: picture ? { shape: Math.min(4, top.picture.width / top.picture.height).toFixed(4) } : {} }, picture, name);
    const body = h('div', { class: many ? 'body joined is-many' : 'body joined' },
      flippingNumber('p', fitLine(total, many ? 116 : 150, 342 * 1.14), total),
      h('h1', { class: 'joined-heading' }, heading(data, ctx)),
      ticket,
      kinds.length > 1 && h('ul', { class: 'joined-kinds' }, kinds.map((kind) => h('li', null, h('strong', null, shown(kind, ctx)), h('span', null, kindName(kind, ctx))))));
    if (!many && (!picture || kinds.length === 1)) root.append(stripe());
    root.append(body);
    if (!picture) return;
    // Banners often have text on them, so most of the picture has to be seen. Without the room for that, it stands beside the name, whole.
    layOutBy(root, () => {
      ticket.classList.remove('is-beside');
      const cut = name.getBoundingClientRect().bottom > ticket.getBoundingClientRect().bottom + 1;
      ticket.classList.toggle('is-beside', cut || body.scrollHeight > body.clientHeight + 1);
    });
  },
  describe: (data, ctx) => [
    `${shown(data, ctx)} ${heading(data, ctx)}.`,
    data.top && `${label(data.top, ctx)}: ${data.top.name}.`,
    data.kinds.length > 1 && `${data.kinds.map((kind) => `${shown(kind, ctx)} ${kindName(kind, ctx)}`).join(', ')}.`,
  ].filter(Boolean).join(' '),
};
