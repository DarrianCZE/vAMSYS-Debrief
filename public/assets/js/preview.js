// The live preview of the console: the slides in small, with the settings as they are in the form.
import { createContext } from './context.js';
import { h } from './dom.js';
import { applyPalette } from './palette.js';
import { stillPage } from './save.js';
import { chooseTones } from './story.js';
import { exampleTitle } from './titles.js';
import { arrowIcon, button } from './ui.js';

export const SLIDE_NAMES = {
  welcome: 'Welcome', flights: 'Flights and hours', distance: 'Distance', passengers: 'Passengers', cargo: 'Cargo', airports: 'Airports', map: 'Map of the year', guess: 'Guess first',
  aircraft: 'Aircraft', activities: 'Activities', participation: 'All activities', month: 'Busiest month', records: 'Records', longest: 'Longest flight', landing: 'Smoothest landing', airline: 'You and the airline', title: 'Pilot title',
  networks: 'Online networks', badges: 'Badges', thanks: 'Thank you', summary: 'Summary',
};
/** Slide => the value with its comparison, which pilots only see while the slide "You and the airline" is on. */
const LINES = { flights: 'longer', distance: 'one_in', passengers: 'more', cargo: 'more', longest: 'times' };
export const slideName = (id) => SLIDE_NAMES[id] ?? id;

/**
 * @param story    { first_name, year, slides: [{ id, data, module }] }, every slide with made-up data
 * @param settings () => the settings with the unsaved changes
 * @param look     () => { name, primary, secondary, logos }
 * @param texts    the standard texts
 */
export function createPreview({ story, settings, look, texts, start }) {
  let current = start;
  let rule = null; // the title rule that is open
  let withName = true;
  const all = new Map(story.slides.map((slide) => [slide.id, slide]));

  /** The made-up data of a slide, with what the VA has set. */
  function dataOf(id) {
    const values = settings();
    const data = structuredClone(all.get(id).data);
    const own = (title) => title && { ...title, name: values.titles.find((entry) => entry.rule === title.rule)?.name || null };
    if (id in LINES && !values.slides.includes('airline')) data[LINES[id]] = null;
    if (id === 'flights') Object.assign(data, { flights: 148, minutes: 312 * 60 });
    if (id === 'title') Object.assign(data, own(rule ? exampleTitle(rule, all.get('month').data.month) : data));
    if (id === 'thanks') Object.assign(data, values.thanks);
    if (id === 'summary') Object.assign(data, { title: own(data.title), button: values.button.label && values.button.url ? values.button : null });
    if (id === 'activities' && values.activities.some(({ name }) => name)) data.activities = values.activities.filter(({ name }) => name).slice(0, 5).map(({ name }, i) => ({ name, completed: i % 2 === 0 }));
    return data;
  }
  function draw(host) {
    const values = settings();
    const order = values.slides.filter((id) => all.has(id));
    const tones = chooseTones(order.map((id) => all.get(id).module));
    const tone = tones[order.indexOf(current)] ?? all.get(current).module.tones[0];
    let ctx = createContext({ texts: { ...texts, ...values.texts }, language: values.app.language, year: story.year, va: { ...look(), name: look().name || 'Your VA' }, distance: values.app.distance, weight: values.app.weight });
    if (!withName) ctx = ctx.withoutName();
    applyPalette(host.stage, ctx.colours);
    const { module } = all.get(current);
    const page = stillPage({ data: dataOf(current), module }, tone, { ...ctx, firstName: story.first_name }, current === 'map');
    page.querySelector('.bars').append(h('span', { class: 'mini-bar' }));
    host.stage.replaceChildren(page);
    page.querySelector('.slide').layOut?.();
    host.name.textContent = slideName(current);
  }
  function step(by) {
    const order = settings().slides.filter((id) => all.has(id));
    if (order.length === 0) return;
    const places = settings().slide_order;
    const at = order.indexOf(current);
    // From a slide that is off, go to the next one that is on.
    const next = at >= 0 ? at + by : by > 0 ? order.findIndex((id) => places.indexOf(id) > places.indexOf(current)) : order.findLastIndex((id) => places.indexOf(id) < places.indexOf(current));
    rule = null;
    show(order[(next + order.length) % order.length]);
  }

  const makeHost = (size) => {
    const arrow = (side, label, by) => h('button', { class: 'round-button', type: 'button', 'aria-label': label, onclick: () => step(by) }, arrowIcon[side]());
    const stage = h('div', { class: `mini ${size}`, 'aria-hidden': 'true', inert: true });
    const name = h('span', { role: 'status' });
    return { stage, name, nav: h('div', { class: 'preview-nav' }, arrow('left', 'Previous slide', -1), name, arrow('right', 'Next slide', 1)) };
  };
  const beside = makeHost('is-medium');
  const full = makeHost('is-large');
  const close = button('Close', () => dialog.close(), { look: 'small' });
  const dialog = h('dialog', { class: 'preview-page', 'aria-labelledby': 'preview-title' },
    h('div', { class: 'preview-top' }, h('h1', { id: 'preview-title', tabindex: '-1', autofocus: true }, 'Live preview'), close), full.stage, full.nav);

  const redraw = () => [beside, full].forEach((host) => { if (host.stage.isConnected && (host === beside || dialog.open)) draw(host); });
  function show(id, options = {}) {
    if (!all.has(id)) return;
    rule = options.rule ?? null;
    withName = options.withName ?? true;
    current = id;
    redraw();
  }
  let timer;
  return {
    element: h('div', { class: 'preview-beside' }, h('div', { class: 'ui-label' }, 'Live preview'), beside.stage, beside.nav),
    /** Where there is no room beside the form, the preview opens as a page of its own. */
    button: h('div', { class: 'preview-open' }, button('Show the preview', () => { dialog.showModal(); redraw(); }), dialog),
    show,
    open() { dialog.showModal(); redraw(); },
    /** After typing: wait for a short break, because drawing takes a moment. */
    changed() { clearTimeout(timer); timer = setTimeout(redraw, 80); },
  };
}
