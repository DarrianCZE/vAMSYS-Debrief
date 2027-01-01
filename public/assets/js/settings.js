// The settings page: a form, a live preview and the finished config.php. Nothing is sent anywhere.
import { checkConfig } from './config-check.js';
import { readConfig, withDefaults, writeConfig } from './config-file.js';
import { createContext } from './context.js';
import { h, pageData } from './dom.js';
import { applyPalette } from './palette.js';
import { loadModules } from './slides.js';
import { createStory } from './story.js';

const data = pageData();
const SLIDE_NAMES = {
  welcome: 'Welcome', flights: 'Flights and hours', distance: 'Distance', passengers: 'Passengers', cargo: 'Cargo', airports: 'Airports',
  guess: 'Guess first', aircraft: 'Aircraft', activities: 'Activities', networks: 'Online networks', badges: 'Badges', month: 'Busiest month',
  records: 'Records', longest: 'Longest flight', landing: 'Smoothest landing', title: 'Pilot title', thanks: 'Thank you', summary: 'Summary',
};
const SLIDE_NOTES = {
  passengers: 'Loads the bookings too. Mention them in your privacy policy.',
  cargo: 'Loads the bookings too. Mention them in your privacy policy.',
  badges: 'Loads the pilot profile too. Mention it in your privacy policy.',
};
const RULES = {
  long_haul: 'Many long flights', night: 'Many departures between 22:00 and 05:59', weekend: 'Many departures at the weekend',
  explorer: 'Many different arrival airports', specialist: 'Mostly one aircraft type', short_haul: 'Many short flights', all_rounder: 'Everyone else',
};
const LIMITS = { percent: 'At least (%)', minutes: 'Minutes', flights: 'Minimum flights' };

const folder = new URL('..', location.href);
const home = folder.protocol === 'https:' ? folder.href : null;
let config;
let problems = [];
let tried = false;
let previewSlide = 'welcome';
let player = null;
const modules = new Map((await loadModules(data.story.slides)).map((slide) => [slide.id, slide.module]));

const at = (path) => path.split('.').reduce((value, key) => value[key], config);
const put = (path, value) => {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((target, key) => target[key], config)[last] = value;
};
const button = (label, onclick, props = {}) => h('button', { type: 'button', class: 's-button', onclick, ...props }, label);

// --- Fields -------------------------------------------------------------------------------

let fieldNumber = 0;
/** A field that writes into the settings. kinds: text, optional (empty is null), number, decimal, secret, area, check, choice */
function field(path, label, { kind = 'text', help = '', options = [], slide = null, placeholder = '', list = null } = {}) {
  const id = `f${++fieldNumber}`;
  const value = at(path);
  const change = (next) => {
    put(path, next);
    if (slide) previewSlide = slide;
    changed();
  };
  const number = (text) => (text.trim() === '' ? null : /^\d+$/.test(text.trim()) ? Number(text.trim()) : text);
  const decimal = (text) => (/^\d+([.,]\d{1,3})?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : text);
  const common = { id, 'aria-describedby': `${id}-help ${id}-error`, 'data-path': path, onfocus: () => slide && showSlide(slide) };
  let input;
  if (kind === 'check') {
    input = h('input', { ...common, type: 'checkbox', onchange: () => change(input.checked) });
    input.checked = value;
  } else if (kind === 'choice') {
    input = h('select', { ...common, value, onchange: () => change(input.value) }, options.map(([v, text]) => h('option', { value: v }, text)));
  } else if (kind === 'area') {
    input = h('textarea', { ...common, rows: 4, value: value ?? '', placeholder, oninput: () => change(input.value) });
  } else {
    input = h('input', {
      ...common, type: kind === 'secret' ? 'password' : 'text', inputmode: { number: 'numeric', decimal: 'decimal' }[kind], list, placeholder,
      autocomplete: 'off', spellcheck: 'false', value: value ?? '',
      oninput: () => change(kind === 'number' ? number(input.value) : kind === 'decimal' ? decimal(input.value) : kind === 'secret' || kind === 'optional' ? input.value || null : input.value),
    });
  }
  const helpText = h('p', { class: 's-help', id: `${id}-help` }, help);
  const error = h('p', { class: 's-error', id: `${id}-error`, 'data-error': path });
  return kind === 'check'
    ? h('div', { class: 's-field' }, h('label', { class: 's-check' }, input, label), helpText, error)
    : h('div', { class: 's-field' }, h('label', { for: id }, label), input, helpText, error);
}
const errorFor = (path) => h('p', { class: 's-error', 'data-error': path });
const group = (title, text, ...children) => h('section', { class: 's-group' }, h('h2', null, title), text && h('p', { class: 's-intro' }, text), children);

/** Rows that can be moved, with the keyboard too. */
function moveButtons(items, index, name, redraw) {
  const move = (step) => () => {
    [items[index], items[index + step]] = [items[index + step], items[index]];
    redraw(index + step, step);
    changed();
  };
  return h('span', { class: 's-move' },
    h('button', { type: 'button', 'aria-label': `Move ${name} up`, disabled: index === 0, onclick: move(-1) }, '↑'),
    h('button', { type: 'button', 'aria-label': `Move ${name} down`, disabled: index === items.length - 1, onclick: move(1) }, '↓'));
}
const keepFocus = (list, index, step) => {
  const buttons = list.children[index].querySelectorAll('.s-move button');
  (buttons[step < 0 ? 0 : 1].disabled ? buttons[step < 0 ? 1 : 0] : buttons[step < 0 ? 0 : 1]).focus();
};

function slideList() {
  const list = h('ol', { class: 's-rows' });
  const known = [...new Set([...config.slides, ...data.order])];
  // Slides that are off stay near their usual place, so switching them on is no surprise.
  const rows = [...config.slides];
  for (const id of known.filter((slide) => !rows.includes(slide))) {
    const before = data.order.slice(0, data.order.indexOf(id)).reverse().find((slide) => rows.includes(slide));
    rows.splice(before ? rows.indexOf(before) + 1 : 0, 0, id);
  }
  const active = new Set(config.slides);
  const save = () => { config.slides = rows.filter((id) => active.has(id)); };
  function draw(focus, step) {
    save();
    list.replaceChildren(...rows.map((id, i) => {
      const box = h('input', { type: 'checkbox', onchange: () => {
        box.checked ? active.add(id) : active.delete(id);
        save();
        if (box.checked) previewSlide = id;
        changed();
      } });
      box.checked = active.has(id);
      const name = SLIDE_NAMES[id] ?? id;
      return h('li', null, h('label', { class: 's-check' }, box, name), SLIDE_NOTES[id] && h('span', { class: 's-help' }, SLIDE_NOTES[id]), moveButtons(rows, i, name, draw));
    }));
    if (focus !== undefined) keepFocus(list, focus, step);
  }
  draw();
  return list;
}

function titleList() {
  const list = h('ol', { class: 's-rows' });
  function draw(focus, step) {
    const all = Object.keys(RULES);
    list.replaceChildren(
      ...config.titles.map((title, i) => h('li', { class: 's-title' },
        h('div', { class: 's-row-head' },
          h('strong', null, RULES[title.rule] ?? title.rule),
          button('Remove', () => { config.titles.splice(i, 1); draw(); changed(); }, { class: 's-link', 'aria-label': `Remove the rule: ${RULES[title.rule]}` }),
          moveButtons(config.titles, i, RULES[title.rule], draw)),
        h('div', { class: 's-inline' },
          field(`titles.${i}.name`, 'Title', { kind: 'optional', placeholder: data.texts[`title.${title.rule}`], slide: 'title' }),
          (data.limits[title.rule] ?? []).map((limit) => field(`titles.${i}.${limit}`, LIMITS[limit], { kind: 'number' }))),
        errorFor(`titles.${i}`))),
      ...all.filter((rule) => !config.titles.some((title) => title.rule === rule)).map((rule) =>
        h('li', null, h('span', { class: 's-off' }, RULES[rule]), button('Add', () => {
          config.titles.push(structuredClone(data.defaults.titles.find((title) => title.rule === rule)));
          draw();
          changed();
        }, { class: 's-link', 'aria-label': `Add the rule: ${RULES[rule]}` }))));
    if (focus !== undefined) keepFocus(list, focus, step);
  }
  draw();
  return list;
}

function activityList() {
  const list = h('div', { class: 's-activities' });
  function draw() {
    list.replaceChildren(
      ...config.activities.map((activity, i) => h('div', { class: 's-inline' },
        field(`activities.${i}.id`, 'vAMSYS ID', { kind: 'number', slide: 'activities' }),
        field(`activities.${i}.name`, 'Name pilots see', { slide: 'activities' }),
        button('Remove', () => { config.activities.splice(i, 1); draw(); changed(); }, { class: 's-link', 'aria-label': `Remove activity ${i + 1}` }))),
      button('Add an activity', () => {
        config.activities.push({ id: null, name: '' });
        draw();
        changed();
        list.querySelectorAll('input')[config.activities.length * 2 - 2].focus();
      }, { disabled: config.activities.length >= 10 }));
  }
  draw();
  return [list, errorFor('activities')];
}

function textList() {
  const rows = Object.entries(data.texts).filter(([, text]) => typeof text === 'string').map(([key, text]) => {
    const slide = modules.has(key.split('.')[0]) ? key.split('.')[0] : null;
    const input = h('textarea', { rows: text.length > 70 ? 3 : 1, placeholder: text, value: config.texts[key] ?? '', onfocus: () => slide && showSlide(slide), oninput: () => {
      if (input.value === '') delete config.texts[key];
      else config.texts[key] = input.value;
      changed();
    } });
    return h('label', { class: 's-text', 'data-search': `${key} ${text}`.toLowerCase() }, h('code', null, key), input);
  });
  const search = h('input', { type: 'search', placeholder: 'For example: welcome', oninput: () => {
    const term = search.value.trim().toLowerCase();
    rows.forEach((row) => { row.hidden = !row.dataset.search.includes(term); });
  } });
  return h('details', { class: 's-details' }, h('summary', null, 'Change single texts'),
    h('p', { class: 's-help' }, 'Leave a text empty to keep the standard one. Words in curly brackets, such as {first_name}, are filled in by Debrief. If you change a consent text, keep it true.'),
    h('label', { class: 's-field' }, 'Search', search), rows);
}

// --- Page ---------------------------------------------------------------------------------

const message = h('p', { class: 's-message', role: 'status' });
const problemList = h('ul', { class: 's-problems' });
const download = button('Download config.php', save, { class: 's-button is-main' });
const form = h('div', { class: 's-form' });
const slideChoice = h('select', { 'aria-label': 'Slide in the preview', onchange: () => showSlide(slideChoice.value) });
const previewPlace = h('div', { class: 's-stage' });

async function openFile(file) {
  try {
    const { config: loaded, unknown } = withDefaults(readConfig(await file.text()), data.defaults);
    start(loaded);
    message.textContent = `${file.name} is open.${unknown.length ? ` These settings are unknown and won’t be kept: ${unknown.join(', ')}.` : ''}`;
  } catch (error) {
    message.textContent = `${file.name} can’t be opened. ${error.message} Nothing was changed.`;
  }
  message.scrollIntoView({ block: 'center' });
}

function save() {
  tried = true;
  check();
  if (problems.some((problem) => !problem.warning)) {
    problemList.parentElement.querySelector('h2').focus();
    return;
  }
  const link = h('a', { href: URL.createObjectURL(new Blob([writeConfig(config)], { type: 'application/octet-stream' })), download: 'config.php' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  message.textContent = 'config.php is downloaded. Follow the steps below.';
}

function check() {
  problems = checkConfig(config, { home, timezones: data.timezones, limits: data.limits });
  // Don't complain about empty fields before the first try to download.
  const byPath = new Map(problems.filter((problem) => tried || !problem.missing).map((problem) => [problem.path, problem]));
  form.querySelectorAll('[data-error]').forEach((element) => {
    const problem = byPath.get(element.dataset.error);
    element.textContent = problem?.text ?? '';
    element.classList.toggle('is-warning', Boolean(problem?.warning));
    form.querySelector(`[data-path="${element.dataset.error}"]`)?.setAttribute('aria-invalid', String(Boolean(problem && !problem.warning)));
  });
  problemList.replaceChildren(...(problems.length ? problems.map((p) => h('li', { class: p.warning ? 'is-warning' : '' }, p.text)) : [h('li', { class: 'is-fine' }, 'Everything is filled in.')]));
}

/** The made-up story with the texts, slides and names from the form. */
function previewStory() {
  const example = (own, other) => (own.length ? own : other);
  return config.slides.filter((id) => modules.has(id)).map((id) => {
    const slide = structuredClone(data.story.slides.find((entry) => entry.id === id).data);
    const custom = (title) => title && { ...title, name: config.titles.find((t) => t.rule === title.rule)?.name || null };
    if (id === 'title') Object.assign(slide, custom(slide));
    if (id === 'summary') Object.assign(slide, { title: custom(slide.title), button: config.button.label && config.button.url ? config.button : null });
    const landing = config.stats.landing_unit === 'g' ? { value: 1.12, unit: 'g' } : { value: -124, unit: 'fpm' };
    if (id === 'landing') Object.assign(slide, landing);
    if (id === 'summary') slide.landing = landing;
    if (id === 'thanks') Object.assign(slide, config.thanks.message ? config.thanks : data.example.thanks);
    if (id === 'activities') slide.activities = example(config.activities.filter((a) => a.name), data.example.activities.slice(0, 2)).map((a, i) => ({ name: a.name, completed: i === 0 }));
    return { id, data: slide, module: modules.get(id) };
  });
}

function drawPreview() {
  const slides = previewStory();
  player?.destroy();
  player = null;
  slideChoice.replaceChildren(...slides.map(({ id }) => h('option', { value: id }, SLIDE_NAMES[id] ?? id)));
  if (slides.length === 0) return previewPlace.replaceChildren(h('p', null, 'No slide is switched on.'));
  let language = 'en';
  try { language = Intl.getCanonicalLocales(config.app.language)[0]; } catch { /* still being typed */ }
  const ctx = createContext({
    texts: { ...data.texts, ...config.texts }, language, year: data.story.year, va: data.va,
    distance: config.app.distance, weight: config.app.weight,
  });
  applyPalette(previewPlace, ctx.colours);
  player = createStory(slides, { ...ctx, firstName: data.story.first_name }, {
    autoplay: false,
    onChange: (index) => { previewSlide = slides[index].id; slideChoice.value = previewSlide; },
  });
  previewPlace.replaceChildren(player.element);
  player.start(Math.max(0, slides.findIndex(({ id }) => id === previewSlide)));
}
function showSlide(id) {
  if (id === previewSlide || !config.slides.includes(id)) return;
  previewSlide = id;
  drawPreview();
}

let timer;
function changed() {
  clearTimeout(timer);
  timer = setTimeout(() => { check(); drawPreview(); }, 150);
}

function start(values) {
  config = values;
  fieldNumber = 0;
  form.replaceChildren(
    group('Your VA', 'Set the name, logos and colours later in the staff console.',
      field('va.privacy_url', 'Privacy policy link', { placeholder: 'https://', help: 'Required. The same page you enter in vAMSYS. It must already mention Debrief.' }),
      field('va.website', 'Website', { placeholder: 'https://' }),
      field('va.timezone', 'Time zone', { list: 'timezones', help: 'Decides when Debrief opens and closes.' })),
    group('vAMSYS', 'Create a Pilot API client in Orwell first. The steps are in docs/VAMSYS-SETUP.md.',
      field('vamsys.pilot_client_id', 'Pilot API client ID', { kind: 'number', help: 'Required. A number. This client has no secret.' }),
      field('vamsys.redirect_uri', 'Redirect URI', { placeholder: 'https://debrief.example.com/', help: 'Required. The address of Debrief, exactly as entered in vAMSYS.' }),
      field('vamsys.ops_client_id', 'Operations API client ID', { kind: 'number', help: 'Optional, for the names of airports and aircraft. Select only the scope ops:read.' }),
      field('vamsys.ops_client_secret', 'Operations API secret', { kind: 'secret', help: 'It can read all pilot data, so protect the file. Remove the secret after the download.' })),
    group('Staff', 'Who may open the staff console.', staffField()),
    group('Slides', 'Choose the slides and their order.', slideList(), errorFor('slides')),
    group('Smoothest landing', 'Very soft landings are often a technical fault, so you can leave them out.',
      h('div', { class: 's-inline' },
        field('stats.landing_unit', 'Measured in', { kind: 'choice', options: [['fpm', 'Feet per minute'], ['g', 'G-force']], slide: 'landing' }),
        field('stats.landing_above_fpm', 'Only count above (feet per minute)', { kind: 'number', slide: 'landing', help: '0 counts every landing.' }),
        field('stats.landing_above_g', 'Only count above (G)', { kind: 'decimal', slide: 'landing', help: 'For example 1.01.' }))),
    group('Activities', 'Up to 10 events or tours to celebrate. We recommend 5, because each one needs a request for every pilot.', activityList()),
    group('Thank you message', null,
      field('thanks.message', 'Message from your team', { kind: 'area', slide: 'thanks', help: 'Without a message, this slide is skipped.' }),
      field('thanks.signed', 'Signed', { slide: 'thanks', placeholder: 'The Example Virtual team' })),
    group('Your own button', 'Optional. A button on the last slide, for example to your Discord or website.', ownButton()),
    group('Pilot titles', 'The first rule that fits wins. Needs at least 5 flights.', titleList()),
    group('Language and units', null,
      field('app.title', 'Page title', { help: '{year} becomes the year shown.' }),
      h('div', { class: 's-inline' },
        field('app.language', 'Language', { help: 'English (en) is included.' }),
        field('app.distance', 'Distance', { kind: 'choice', options: [['nm', 'Nautical miles'], ['km', 'Kilometres']], slide: 'distance' }),
        field('app.weight', 'Weight', { kind: 'choice', options: [['kg', 'Kilograms'], ['lbs', 'Pounds']] })),
      textList()),
    h('details', { class: 's-group s-details' }, h('summary', null, 'More settings'),
      field('queue.max_waiting', 'Most pilots in the queue', { kind: 'number' }),
      field('vamsys.rate_reserve', 'Requests kept free for your other tools', { kind: 'number', help: 'vAMSYS allows 100 a minute for your whole VA.' }),
      field('vamsys.visit_cost', 'Expected requests for each visit', { kind: 'number', help: 'Leave it empty to let Debrief work it out.' }),
      field('stats.min_coverage', 'Share of flights a slide needs (%)', { kind: 'number', help: 'A slide is skipped if names or bookings are missing for too many flights.' }),
      statusField(),
      field('app.settings_page', 'Keep this settings page available', { kind: 'check', help: 'It never shows your settings, but you can switch it off when you’re done.' }),
      field('app.demo', 'Demo mode', { kind: 'check', help: 'Shows made-up pilots instead of the real Debrief.' })));
  previewSlide = config.slides[0];
  check();
  drawPreview();
}

/** Switched off means: no button. The texts come back if it is switched on again. */
function ownButton() {
  const fields = h('div', { class: 's-inline' }, field('button.label', 'Label', { slide: 'summary', placeholder: 'Join our Discord' }), field('button.url', 'Link', { slide: 'summary', placeholder: 'https://' }));
  let kept = { ...config.button };
  const box = h('input', { type: 'checkbox', id: 'own-button', onchange: () => {
    if (!box.checked) kept = { ...config.button };
    Object.assign(config.button, box.checked ? kept : { label: '', url: '' });
    fields.hidden = !box.checked;
    previewSlide = 'summary';
    changed();
  } });
  box.checked = Boolean(config.button.label || config.button.url);
  fields.hidden = !box.checked;
  return [h('div', { class: 's-field' }, h('label', { class: 's-check' }, box, 'Show a button')), fields];
}

/** A field for a list, separated by commas. */
function listField(path, label, help, parse) {
  const id = `f${++fieldNumber}`;
  const input = h('input', { id, type: 'text', autocomplete: 'off', 'data-path': path, 'aria-describedby': `${id}-help ${id}-error`, value: at(path).join(', '),
    oninput: () => { put(path, input.value.split(',').map((v) => v.trim()).filter(Boolean).map(parse)); changed(); } });
  return h('div', { class: 's-field' }, h('label', { for: id }, label), input, h('p', { class: 's-help', id: `${id}-help` }, help), h('p', { class: 's-error', id: `${id}-error`, 'data-error': path }));
}
const staffField = () => listField('staff', 'Pilot IDs of staff', 'Separated by commas. These aren’t usernames. Leave it empty if you don’t know yours yet: the staff login shows it to you, and you can add it then.', (v) => (/^\d+$/.test(v) ? Number(v) : v));
const statusField = () => listField('stats.statuses', 'PIREP statuses that count', 'Separated by commas.', (v) => v);

const fileInput = h('input', { type: 'file', accept: '.php', class: 'sr-only', id: 'open-file', onchange: () => { if (fileInput.files[0]) openFile(fileInput.files[0]); fileInput.value = ''; } });
document.getElementById('app').append(
  h('datalist', { id: 'timezones' }, data.timezones.map((zone) => h('option', { value: zone }))),
  h('div', { class: 'settings' },
    h('main', { class: 's-main' },
      h('header', { class: 's-header' },
        h('h1', null, 'Debrief settings'),
        h('p', { class: 's-intro' }, 'Fill in the form, download the finished file and upload it to your server. Everything stays in this browser: nothing you type is sent anywhere, and this page can’t read or change your server.'),
        h('p', null, 'Changing an existing installation? ', fileInput, h('label', { class: 's-button is-small', for: 'open-file' }, 'Open your config.php')),
        message),
      form,
      h('section', { class: 's-group s-finish' },
        h('h2', { tabindex: '-1' }, 'Finish'), problemList, download,
        h('h3', null, 'Then'),
        h('ol', { class: 's-steps' },
          ['Upload config.php to the custom folder of Debrief.',
            'If it contains the Operations API secret, delete the copy in your downloads folder.',
            'Check that your privacy policy mentions Debrief, and that the VA Owner has activated the client in Orwell.',
            'Open the staff console at /staff/, and set the VA name, colours and logos.',
            'Download the airline data, then revoke the Operations API client and remove its secret from config.php.',
            'Test with your own account, then turn Debrief on.'].map((step) => h('li', null, step))))),
    h('aside', { class: 's-preview' }, h('div', { class: 's-preview-head' }, h('h2', null, 'Preview'), slideChoice), previewPlace, h('p', { class: 's-help' }, 'With made-up data and neutral colours.'))));
const initial = structuredClone(data.defaults);
if (home) initial.vamsys.redirect_uri = home;
start(initial);
