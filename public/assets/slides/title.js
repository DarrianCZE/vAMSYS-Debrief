import { h, s } from '../js/dom.js';
import { fitWords, path, scene, sized } from '../js/shapes.js';
import { titleName, titleText } from '../js/titles.js';

const RIBBONS = ['M-96 70 L-150 290 L-86 250 L-20 290 L4 100 Z', 'M96 70 L150 290 L86 250 L20 290 L-4 100 Z'];
const ROSETTE = 'M150.0 0.0 Q176.3 27.9 142.7 46.4 Q159.0 81.0 121.4 88.2 Q126.2 126.2 88.2 121.4 Q81.0 159.0 46.4 142.7 Q27.9 176.3 0.0 150.0 Q-27.9 176.3 -46.4 142.7 Q-81.0 159.0 -88.2 121.4 Q-126.2 126.2 -121.4 88.2 Q-159.0 81.0 -142.7 46.4 Q-176.3 27.9 -150.0 0.0 Q-176.3 -27.9 -142.7 -46.4 Q-159.0 -81.0 -121.4 -88.2 Q-126.2 -126.2 -88.2 -121.4 Q-81.0 -159.0 -46.4 -142.7 Q-27.9 -176.3 -0.0 -150.0 Q27.9 -176.3 46.4 -142.7 Q81.0 -159.0 88.2 -121.4 Q126.2 -126.2 121.4 -88.2 Q159.0 -81.0 142.7 -46.4 Q176.3 -27.9 150.0 -0.0 Z';
const STAR = 'M0.0 -76.0 L19.4 -26.7 L72.3 -23.5 L31.4 10.2 L44.7 61.5 L0.0 33.0 L-44.7 61.5 L-31.4 10.2 L-72.3 -23.5 L-19.4 -26.7 Z';

export default {
  tones: ['secondary', 'primary', 'white'],
  seconds: 6,
  render(root, data, ctx) {
    const name = titleName(data, ctx.t);
    root.append(
      h('div', { class: 'body has-scene' },
        h('div', { class: 'scene-text' },
          h('p', { class: 'lead' }, ctx.t('title.heading', { first_name: ctx.firstName })),
          // A hyphen is a good place for a new line, too.
          sized('h1', 'huge gap', fitWords(name.replaceAll('-', '- '), 104), name),
          h('p', { class: 'note wide-gap' }, titleText(data, ctx))),
        // With less room, the rosette keeps its size, and the bottom edge cuts it off.
        scene('0 0 390 362', 'xMidYMin slice', 362, s('g', { transform: 'translate(213 158) scale(0.94)' },
          [...RIBBONS, ROSETTE].map((d) => path(d, 'fill-accent rosette-edge')),
          s('circle', { cx: 0, cy: 0, r: 112, class: 'line-on-accent' }),
          path(STAR, 'fill-on-accent')))),
    );
  },
  describe: (data, ctx) => `${ctx.t('title.heading', { first_name: ctx.firstName })}: ${titleName(data, ctx.t)}. ${titleText(data, ctx)}`,
};
