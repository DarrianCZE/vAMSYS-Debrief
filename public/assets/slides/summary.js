import { h } from '../js/dom.js';
import { backdrop, fitLine, fitTwoLines, fitWords, path, sized } from '../js/shapes.js';
import { titleName } from '../js/titles.js';
import { openPanel } from '../js/panel.js';

/** The heading and up to six facts. */
function summaryContent(data, { t, number, laps, landing, year, withName }) {
  const hours = Math.floor(data.minutes / 60);
  return {
    small: data.title ? t('summary.title', { first_name: data.name, year }) : t('summary.no_title', { year }),
    // Names like "Long-Haul" stay on one line: there is only room for two.
    large: (data.title ? titleName(data.title, t) : withName ? data.name : String(year)).replaceAll('-', '\u2011'),
    facts: [
      [number(data.flights), t('summary.flights', { count: data.flights })],
      [number(hours), t('summary.hours', { count: hours })],
      data.laps >= 0.1 && [laps(data.laps), t('summary.laps')],
      [number(data.airports), t('summary.airports', { count: data.airports })],
      data.aircraft && [data.aircraft, t('summary.aircraft')],
      data.landing && [landing(data.landing), t(`summary.landing.${data.landing.unit}`)],
    ].filter(Boolean),
  };
}

export default {
  tones: ['white'],
  chromeTone: 'primary', // the top of this slide is the primary colour
  seconds: null,
  interactive: true,
  render(root, data, ctx) {
    const { t } = ctx;
    const content = summaryContent(data, ctx);
    let close = null;
    const save = h('button', { class: 'button', type: 'button', onclick: () => { close = openPanel(ctx.stage, ctx.story, ctx, save); } }, t('summary.share'));
    root.append(
      backdrop(
        path('M0 0 L390 0 L390 210 C280 300 150 330 0 318 Z', 'fill-primary'),
        path('M0 318 C150 330 280 300 390 210 L390 244 C284 332 150 358 0 346 Z', 'fill-secondary')),
      h('div', { class: ctx.still ? 'body summary is-still' : 'body summary' },
        h('div', { class: 'summary-top on-primary' },
          h('p', { class: 'summary-small' }, content.small),
          sized('h1', 'huge', fitWords(content.large, 74, 290), content.large)),
        h('dl', { class: 'facts' }, content.facts.map(([value, label]) =>
          h('div', null, h('dt', null, label), sized('dd', value.includes(' ') ? '' : 'one-line', value.includes(' ') ? fitTwoLines(value, 36, 166) : fitLine(value, 36, 166), value)))),
        !ctx.still && h('div', { class: 'actions' },
          save,
          data.button && h('a', { class: 'button is-outline', href: data.button.url, target: '_blank', rel: 'noopener noreferrer' }, data.button.label))),
    );
    return () => close?.(false);
  },
  describe(data, ctx) {
    const content = summaryContent(data, ctx);
    return `${content.small} ${content.large}.`;
  },
};
