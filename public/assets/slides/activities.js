import { h, s } from '../js/dom.js';
import { path, stripe } from '../js/shapes.js';

const heading = (data, { t, number }) => t('activities.heading', { count: data.activities.length, number: number(data.activities.length) });
const label = (activity, t) => t(activity.completed ? 'activities.done' : 'activities.flown');

export default {
  tones: ['white', 'primary', 'secondary'],
  seconds: 7,
  render(root, data, ctx) {
    root.append(stripe(), h('div', { class: 'body' },
      h('h1', { class: 'heading' }, heading(data, ctx)),
      h('ul', { class: data.activities.length > 4 ? 'tags is-compact' : 'tags' }, data.activities.map((activity) =>
        h('li', { class: 'tag' },
          h('span', { class: 'tag-hole' }),
          h('span', { class: 'tag-text' }, h('strong', null, activity.name), h('span', null, label(activity, ctx.t))),
          activity.completed && s('svg', { class: 'tick', viewBox: '0 0 40 40' },
            s('circle', { cx: 20, cy: 20, r: 20, class: 'fill-on-accent' }),
            path('M11 21l6 6 12-14', 'line-accent')))))));
  },
  describe: (data, ctx) => `${heading(data, ctx)} ${data.activities.map((a) => `${a.name}: ${label(a, ctx.t)}`).join('. ')}`,
};
