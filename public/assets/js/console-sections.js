// The eight settings sections of the staff console. Each one edits a draft; console.js saves it.
import { h } from './dom.js';
import { slideName } from './preview.js';
import { createRows } from './rows.js';
import { FULL_ADDRESS, NO_STAFF, PRIVACY_ERROR, clientError, createCodeEntry, createStaffList } from './setup-parts.js';
import { box, button, choice, code, field, isId, isUrl, message, setUsable, symbol, toggle } from './ui.js';

const WHILE_ON = 'Turn Debrief off to change this. Pilots agree to a text that depends on it.';
const IN_FILE = 'Set in config.php';
const fileBox = () => box('locked', ['These settings come from the file ', h('strong', null, 'custom/config.php'), '. Change them there.']);
const SLIDE_NOTES = {
  passengers: 'Also loads the bookings. Your privacy policy must mention them.',
  cargo: 'Also loads the bookings. Your privacy policy must mention them.',
  badges: 'Also loads the pilot profile. Your privacy policy must mention it.',
};
/** What each title rule is about, its limits, and how they read in one line. */
const RULES = {
  long_haul: ['Many long flights', [['percent', 'At least', '% of flights'], ['minutes', 'Lasting', 'minutes or more']], (r) => `At least ${r.percent}% of flights, ${r.minutes} minutes or more.`],
  night: ['Many departures at night', [['percent', 'At least', '% of departures']], (r) => `At least ${r.percent}% of departures.`],
  early_bird: ['Many departures early in the morning', [['percent', 'At least', '% of departures']], (r) => `At least ${r.percent}% of departures, from 06:00 to 08:59.`],
  shuttle: ['Often between the same two airports', [['percent', 'At least', '% of flights'], ['flights', 'From', 'flights']], (r) => `At least ${r.percent}% of flights, from ${r.flights} flights.`],
  one_aircraft: ['Often the same aircraft', [['percent', 'At least', '% of flights'], ['flights', 'From', 'flights']], (r) => `At least ${r.percent}% of flights, from ${r.flights} flights.`],
  weekend: ['Many departures at the weekend', [['percent', 'At least', '% of departures']], (r) => `At least ${r.percent}% of departures.`],
  explorer: ['Many different airports', [['percent', 'At least', '% new airports'], ['flights', 'From', 'flights']], (r) => `At least ${r.percent}% new airports, from ${r.flights} flights.`],
  fleet_hopper: ['Many aircraft types', [['types', 'At least', 'different types']], (r) => `At least ${r.types} different types.`],
  soft_landing: ['Many soft landings', [['percent', 'At least', '% of landings'], ['fpm', 'Softer than', 'feet per minute'], ['landings', 'From', 'landings']], (r) => `At least ${r.percent}% of landings softer than ${showRate(r.fpm)} feet per minute, from ${r.landings} landings.`],
  streak: ['Flying on many days in a row', [['days', 'At least', 'days in a row']], (r) => `At least ${r.days} days in a row.`],
  turnaround: ['Several flights on one day', [['percent', 'At least', '% of flights'], ['per_day', 'On days with', 'flights or more']], (r) => `At least ${r.percent}% of flights, on days with ${r.per_day} flights or more.`],
  one_month: ['Much flying in a single month', [['percent', 'At least', '% of flights'], ['flights', 'From', 'flights']], (r) => `At least ${r.percent}% of flights, from ${r.flights} flights.`],
  globetrotter: ['A long way in total', [['laps', 'At least', 'times around the Earth']], (r) => `At least ${r.laps} times around the Earth.`],
  frequent: ['Many flights', [['flights', 'At least', 'flights']], (r) => `At least ${r.flights} flights.`],
  every_month: ['Flying all year', [], () => 'At least one flight in each of the 12 months.'],
  weekday: ['Many departures from Monday to Friday', [['percent', 'At least', '% of departures']], (r) => `At least ${r.percent}% of departures.`],
  specialist: ['Mostly one aircraft type', [['percent', 'At least', '% of flights']], (r) => `At least ${r.percent}% of flights.`],
  short_haul: ['Many short flights', [['percent', 'At least', '% of flights'], ['minutes', 'Under', 'minutes']], (r) => `At least ${r.percent}% of flights, under ${r.minutes} minutes.`],
  medium_haul: ['Many medium-long flights', [['percent', 'At least', '% of flights'], ['minutes', 'From', 'minutes'], ['under', 'Under', 'minutes']], (r) => `At least ${r.percent}% of flights, from ${r.minutes} to under ${r.under} minutes.`],
  all_rounder: ['Everyone else', [], () => 'Always fits, so it stays last.'],
};
/** Smallest and largest value. The server checks the same ones, in Config.php. */
const LIMITS = { percent: [1, 100], minutes: [1, 2000], under: [2, 2000], flights: [1, 2000], per_day: [2, 20], days: [2, 366], laps: [1, 100], types: [2, 50], fpm: [-500, -10], landings: [1, 2000] };

const isWhole = (value, [min, max]) => Number.isInteger(value) && value >= min && value <= max;
const rangeText = (range) => `Use a whole number from ${range.map(showRate).join(' to ')}.`;
/** A whole number, or the text as it was typed, so the check can point at it. */
const parse = (text) => (/^\d{1,9}$/.test(text.trim()) ? Number(text.trim()) : text);
/** Landing rates are always negative. "50" means -50, because some phones have no minus on their number keys. */
const parseRate = (text) => { const value = parse(text.trim().replace(/^[-−–]\s*/, '')); return Number.isInteger(value) ? -value || 0 : text; };
const showRate = (value) => String(value).replace('-', '−');
/** The first wrong limit of a title rule and what is wrong with it, or null. */
function wrongLimit(entry) {
  const limit = RULES[entry.rule][1].find(([name]) => !isWhole(entry[name], LIMITS[name]))?.[0];
  if (limit) return [limit, rangeText(LIMITS[limit])];
  return entry.rule === 'medium_haul' && entry.minutes >= entry.under ? ['under', `Use a number higher than ${entry.minutes}.`] : null;
}
/** Shows or clears a message, and returns the control if something is wrong. */
const judge = (control, error) => { control.say(error ? 'problem' : null, error); return error ? control : null; };
const firstWrong = (results) => results.find(Boolean) ?? null;
/** Shows the slide that belongs to a field while it is in use. */
const showing = (element, show) => { element.addEventListener('focusin', show); return element; };

/** A number with its unit, its limits and an explanation if it is wrong. */
function numberField(api, path, label, unit, range, { help = null, slide = null, read = parse, write = String } = {}) {
  const control = field(label, { value: write(api.draft[path]), width: 'is-number', numeric: true, unit, help, locked: api.inFile(path) ? IN_FILE : null, oninput: (value) => {
    api.draft[path] = read(value);
    if (isWhole(api.draft[path], range)) control.say(null);
    api.changed();
  }, onchange: () => { if (isWhole(api.draft[path], range)) control.input.value = write(api.draft[path]); } });
  if (slide) showing(control.element, () => api.show(slide));
  return { element: control.element, check: () => judge(control, isWhole(api.draft[path], range) ? null : rangeText(range)) };
}

/** @returns {Record<string, { title, paths, intro?, preview?, lock?, build(api, options): { element, check? } }>} */
export const SECTIONS = {
  slides: {
    title: 'Slides', paths: ['slides', 'slide_order'], preview: 'flights', lock: true,
    intro: 'Choose the slides and their order. Drag a slide by its handle, or select the handle to move it with buttons.',
    build(api, { open = null }) {
      const { draft } = api;
      const problem = h('div', { class: 'ui-message-place' });
      const store = () => { draft.slides = draft.slide_order.filter((id) => on.has(id)); };
      const on = new Set(draft.slides);
      const check = () => {
        problem.replaceChildren(...(on.size === 0 ? [box('problem', 'Choose at least one slide.')] : []));
        return on.size === 0 ? rows.element.querySelector('.ui-toggle') : null;
      };
      const rows = createRows(draft.slide_order, {
        handle: slideName, name: slideName, locked: api.locked,
        row: (id) => ({
          number: on.has(id) ? String(draft.slides.indexOf(id) + 1) : 'Off', off: !on.has(id),
          text: [h('div', { class: 'row-name' }, slideName(id)), !on.has(id) && SLIDE_NOTES[id] && h('div', { class: 'row-note' }, SLIDE_NOTES[id])],
          control: toggle(slideName(id), on.has(id), (active) => {
            on[active ? 'add' : 'delete'](id);
            store();
            rows.draw();
            rows.find(id).querySelector('.ui-toggle').focus();
            check();
            api.show(id);
            api.changed();
          }, { locked: api.locked }),
        }),
        onChange: () => { store(); api.changed(); },
        onOpen: (id) => api.show(id),
      });
      if (open) rows.setOpen(open);
      check();
      return { element: [problem, rows.element], check };
    },
  },

  activities: {
    title: 'Activities', paths: ['activities'], lock: true, intro: 'Events or tours to celebrate. We recommend up to 5.',
    build(api, { check: showErrors = false }) {
      const list = api.draft.activities;
      const place = h('div', { class: 'activities' });
      let fields = [];
      const error = h('div', { class: 'ui-message-place' });
      const right = { id: (entry) => Number.isInteger(entry.id) && entry.id > 0, name: (entry) => entry.name.trim() !== '' };
      function mark() {
        const wrong = fields.flatMap((pair, i) => ['id', 'name'].filter((key) => !right[key](list[i])).map((key) => pair[key]));
        fields.flatMap((pair) => [pair.id, pair.name]).forEach((control) => (wrong.includes(control) ? control.input.setAttribute('aria-invalid', 'true') : control.input.removeAttribute('aria-invalid')));
        error.replaceChildren(...(wrong.length ? [message('problem', 'Every activity needs its ID and a name.')] : []));
        return wrong[0] ?? null;
      }
      function draw() {
        fields = list.map((entry, i) => {
          const change = (key, read) => (value) => { entry[key] = read(value); if (error.hasChildNodes()) mark(); api.changed(); };
          const long = entry.name.length > 34;
          return {
            id: field('vAMSYS ID', { value: entry.id === null ? '' : String(entry.id), numeric: true, readonly: api.locked, oninput: change('id', (value) => (value.trim() === '' ? null : parse(value))) }),
            name: field('Name pilots see', { value: entry.name, rows: long ? 2 : 0, maxlength: '80', readonly: api.locked, oninput: change('name', (value) => value.replace(/\s*\n\s*/g, ' ')) }),
          };
        });
        const remove = (i) => () => {
          list.splice(i, 1);
          draw();
          api.changed();
          (place.querySelectorAll('.activity')[Math.min(i, list.length - 1)]?.querySelector('button') ?? place.querySelector('.activity-add'))?.focus();
        };
        const add = button('Add an activity', () => {
          list.push({ id: null, name: '' });
          draw();
          api.changed();
          fields.at(-1).id.input.focus();
        }, { look: 'line activity-add' });
        setUsable(add, !api.locked);
        place.replaceChildren(
          list.length === 0 ? h('div', { class: 'nothing-yet' }, 'No activities yet. The slide is left out.')
            : h('ol', { class: 'activity-list' }, fields.map((pair, i) => {
              const gone = button('Remove', remove(i), { 'aria-label': `Remove activity ${i + 1}` });
              setUsable(gone, !api.locked);
              return h('li', { class: 'activity' }, h('div', { class: 'activity-id' }, pair.id.element), h('div', { class: 'activity-name' }, pair.name.element), gone);
            })),
          error, list.length < 10 ? h('div', null, add) : message('note', 'That is the most you can add: 10 activities.'));
      }
      draw();
      if (showErrors) mark();
      return { element: place, check: mark };
    },
  },

  titles: {
    title: 'Titles and landing', paths: ['titles', 'stats.landing_above_fpm'], preview: 'title',
    build(api, { open = null }) {
      const list = api.draft.titles;
      const locked = api.inFile('titles');
      const standardName = (entry) => api.texts[`title.${entry.rule}`];
      const show = (entry) => api.show('title', { rule: entry });
      let controls = {}; // of the open row

      const openRow = (entry, focus) => { rows.toggleRow(entry, focus); };
      const rows = createRows(list, {
        fixed: 1, locked, handle: (entry) => RULES[entry.rule][0], name: (entry) => entry.name || standardName(entry),
        row(entry, i, isOpen) {
          const [about, limits, sum] = RULES[entry.rule];
          const name = h('div', { class: 'row-name' }, entry.name || standardName(entry));
          const summary = h('div', { class: 'row-note' }, `${about}. ${sum(entry)}`);
          const edit = button(isOpen ? 'Close' : 'Edit', () => openRow(entry, '.row-edit'), { look: 'small row-edit', 'aria-expanded': String(isOpen), 'aria-label': `${isOpen ? 'Close' : 'Edit'} ${entry.name || standardName(entry)}` });
          setUsable(edit, !locked);
          const changed = () => {
            name.textContent = entry.name || standardName(entry);
            summary.textContent = `${about}. ${sum(entry)}`;
            show(entry);
            api.changed();
          };
          return {
            number: String(i + 1), text: [name, summary], control: edit,
            detail: (moveButtons) => {
              controls = {};
              const own = field('Your own title (optional)', { value: entry.name ?? '', maxlength: '40', help: `Leave it empty to use “${standardName(entry)}”.`, oninput: (value) => { entry.name = value.trim() || null; changed(); } });
              return h('div', { class: 'row-form' }, own.element,
                limits.length > 0 && h('div', { class: 'row-limits' }, limits.map(([limit, label, unit]) => {
                  const [read, write] = limit === 'fpm' ? [parseRate, showRate] : [parse, String];
                  controls[limit] = field(label, { value: write(entry[limit]), width: 'is-number', numeric: true, unit, oninput: (value) => {
                    entry[limit] = read(value);
                    // Two limits can depend on each other, so a change can also solve the other one.
                    const wrong = wrongLimit(entry)?.[0];
                    Object.entries(controls).forEach(([name, control]) => { if (name !== wrong) control.say(null); });
                    changed();
                  }, onchange: () => { if (isWhole(entry[limit], LIMITS[limit])) controls[limit].input.value = write(entry[limit]); } });
                  return controls[limit].element;
                })),
                moveButtons.length > 0 && h('div', { class: 'row-buttons' }, moveButtons, button('Remove this rule', () => {
                  const at = list.indexOf(entry);
                  list.splice(at, 1);
                  rows.setOpen(null);
                  drawMissing();
                  api.changed();
                  rows.find(list[Math.min(at, list.length - 1)]).querySelector('.row-edit').focus();
                }, { look: 'small' })));
            },
          };
        },
        onChange: () => api.changed(),
        onOpen: show,
      });

      const missing = h('ul', { class: 'missing-rules', hidden: true });
      const add = button('Add a rule', () => { missing.hidden = !missing.hidden; add.setAttribute('aria-expanded', String(!missing.hidden)); }, { look: 'line add-rule' });
      function drawMissing() {
        const gone = api.standardTitles.filter((entry) => !list.some(({ rule }) => rule === entry.rule));
        setUsable(add, gone.length > 0 && !locked);
        if (gone.length === 0) { missing.hidden = true; add.removeAttribute('aria-expanded'); } else add.setAttribute('aria-expanded', String(!missing.hidden));
        missing.replaceChildren(...gone.map((entry) => h('li', null,
          h('div', null, h('div', { class: 'missing-name' }, standardName(entry)), h('div', { class: 'missing-about' }, RULES[entry.rule][0])),
          button('Add', () => {
            const fresh = structuredClone(entry);
            list.splice(list.length - 1, 0, fresh);
            rows.draw();
            drawMissing();
            api.changed();
            rows.find(fresh).querySelector('.row-edit').focus();
          }, { look: 'small', 'aria-label': `Add ${standardName(entry)}` }))));
      }
      const landing = numberField(api, 'stats.landing_above_fpm', 'Only count landings harder than', 'feet per minute', [-500, 0], { slide: 'landing', read: parseRate, write: showRate, help: 'Very soft landings are often a technical fault. With −50, landings from −1 to −50 are left out. 0 counts every landing.' });
      if (open) rows.setOpen(list.find(({ rule }) => rule === open));
      if (open) show(list.find(({ rule }) => rule === open));
      drawMissing();
      if (api.options.missing) missing.hidden = false;
      return {
        element: [
          h('div', null, h('h2', { class: 'part-title' }, 'Pilot titles'), h('p', { class: 'part-text' }, 'The first rule that fits wins.'), h('div', { class: 'title-rows' }, rows.element)),
          h('div', { class: 'add-rule-place' }, add, missing),
          h('div', { class: 'part' }, h('h2', { class: 'part-title' }, 'Smoothest landing'), landing.element),
        ],
        check() {
          const wrong = list.find(wrongLimit);
          const wrongLanding = landing.check();
          if (wrong) {
            rows.setOpen(wrong);
            const [limit, error] = wrongLimit(wrong);
            return judge(controls[limit], error);
          }
          return wrongLanding;
        },
      };
    },
  },

  messages: {
    title: 'Messages to pilots', paths: ['thanks', 'button'], preview: 'thanks',
    build(api) {
      const { thanks, button: own } = api.draft;
      const lockedThanks = api.inFile('thanks') ? IN_FILE : null;
      const lockedButton = api.inFile('button') ? IN_FILE : null;
      const length = () => `${[...thanks.message].length} of 400 characters. Without a message, the slide is skipped.`;
      const text = field('Thank-you message', { value: thanks.message, rows: 4, width: 'is-message', maxlength: '400', locked: lockedThanks, help: length(), oninput: (value) => { thanks.message = value; text.element.querySelector('.ui-help').textContent = length(); api.changed(); } });
      const signed = field('Signed', { value: thanks.signed, maxlength: '80', locked: lockedThanks, oninput: (value) => { thanks.signed = value; api.changed(); } });
      // Switched off means: no button. What was typed comes back if it is switched on again.
      let kept = { ...own };
      const label = field('Label', { value: own.label, maxlength: '40', locked: lockedButton, oninput: (value) => { own.label = value.trim(); if (own.label) label.say(null); api.changed(); } });
      const link = field('Link', { value: own.url, locked: lockedButton, oninput: (value) => { own.url = value.trim(); if (isUrl(own.url)) link.say(null); api.changed(); } });
      const fields = h('div', { class: 'button-fields' }, h('div', { class: 'is-label' }, label.element), h('div', { class: 'is-link' }, link.element));
      let shown = Boolean(own.label || own.url);
      const active = toggle('Show a button', shown, (on) => {
        shown = on;
        if (!on) kept = { ...own };
        Object.assign(own, on ? kept : { label: '', url: '' });
        fields.hidden = !on;
        api.show('summary');
        api.changed();
      }, { locked: lockedButton !== null });
      fields.hidden = !shown;
      const check = () => (shown ? firstWrong([judge(label, own.label ? null : 'The button needs a label.'), judge(link, isUrl(own.url) ? null : PRIVACY_ERROR)]) : null);
      return {
        element: [
          showing(h('div', { class: 'stack' }, text.element, h('div', { class: 'is-narrow' }, signed.element)), () => api.show('thanks')),
          showing(h('div', { class: 'part' }, h('div', { class: 'part-line' }, h('h2', { class: 'part-title' }, 'Show a button'), active), fields), () => api.show('summary')),
        ],
        check,
      };
    },
  },

  texts: {
    title: 'Texts', paths: ['texts'], preview: 'welcome',
    build(api, { open: opened = null, search: searched = '', limit = null }) {
      const own = api.draft.texts;
      let open = opened;
      const isConsent = (key) => key.startsWith('consent.') || key === 'list.and';
      const plain = (text) => (typeof text === 'string' ? text : Object.values(text).join(' / '));
      const list = h('ul', { class: 'text-list' });
      const count = h('div', { class: 'text-count', role: 'status' });
      const search = field('Search', { type: 'search', value: searched, oninput: () => draw() });
      const titleOf = (key) => [...api.settings.titles, ...api.standardTitles].find(({ rule }) => [`title.${rule}`, `title.${rule}.text`].includes(key));
      const show = (key) => api.show(key.split('.')[0], { withName: !key.endsWith('.no_name'), rule: titleOf(key) });
      const placeholder = (text) => plain(text).match(/\{\w+\}/)?.[0];
      let wrongForm = null;

      /** Empty, or the same as the standard text, means: no own version. */
      function store(key, value) {
        const standard = api.texts[key];
        const empty = typeof value === 'string' ? value.trim() === '' : Object.values(value).every((part) => part.trim() === '');
        if (empty || JSON.stringify(value) === JSON.stringify(standard)) delete own[key];
        else own[key] = value;
      }
      function editor(key, badge) {
        const standard = api.texts[key];
        const help = placeholder(standard) && `Keep the parts in curly brackets, such as ${placeholder(standard)}. Debrief fills them in.`;
        const reset = button('Use the standard text again', () => { delete own[key]; draw(); list.querySelector('.is-open textarea').focus(); api.changed(); }, { look: 'small' });
        const resetPlace = h('div', { hidden: !(key in own) }, reset);
        const changed = (value) => {
          store(key, value);
          badge.hidden = resetPlace.hidden = !(key in own);
          show(key);
          api.changed();
        };
        let inputs;
        if (typeof standard === 'string') {
          const input = field('Your version', { value: own[key] ?? '', rows: 2, help, oninput: changed });
          inputs = input.element;
        } else {
          // Both forms are needed, so an empty one would show pilots nothing.
          const value = { ...Object.fromEntries(Object.keys(standard).map((form) => [form, ''])), ...own[key] };
          const names = { one: 'One', other: 'Several' };
          const parts = Object.keys(standard).map((form, i, all) => {
            const part = field(names[form] ?? form, { value: value[form], rows: 2, help: i === all.length - 1 ? help : null, oninput: (typed) => { value[form] = typed; part.say(null); changed({ ...value }); } });
            part.form = form;
            return part;
          });
          inputs = h('div', { class: 'stack is-tight', role: 'group', 'aria-label': 'Your version' }, h('div', { class: 'ui-label' }, 'Your version'), parts.map((part) => part.element));
          wrongForm = () => {
            const missing = key in own ? parts.find((part) => value[part.form].trim() === '') : null;
            missing?.say('problem', 'Both forms are needed.');
            return missing ?? null;
          };
        }
        return h('div', { class: 'text-editor' }, h('div', null, h('div', { class: 'ui-label' }, 'Standard text'), h('div', { class: 'standard-text' }, plain(standard))), inputs, resetPlace);
      }
      function row(key) {
        const isOpen = open === key;
        const inFile = api.inFile(`texts.${key}`);
        const needsCode = isConsent(key) && !api.protectedOpen;
        const reason = inFile ? IN_FILE : isConsent(key) && api.on ? WHILE_ON : needsCode ? 'Changing this needs a setup code.' : null;
        const badge = h('span', { class: 'own-badge', hidden: !(key in own) }, 'Own version');
        const label = isOpen ? 'Close' : needsCode && !api.on ? 'Change' : 'Edit';
        const edit = button(label, () => {
          if (needsCode) return api.go('protected', { code: true });
          const wrong = wrongForm?.();
          if (wrong) return wrong.input.focus();
          open = isOpen ? null : key;
          draw();
          if (open) show(key);
          return [...list.querySelectorAll('.text-edit')].find((element) => element.dataset.key === key)?.focus();
        }, { look: 'small text-edit', 'data-key': key, 'aria-label': `${label} ${key}`, 'aria-expanded': needsCode ? null : String(isOpen) });
        setUsable(edit, !inFile && !(isConsent(key) && api.on));
        return h('li', { class: isOpen ? 'is-open' : null },
          h('div', { class: 'text-line' }, h('div', null,
            h('div', { class: 'text-key' }, key, badge), !isOpen && h('div', { class: 'text-now' }, plain(own[key] ?? api.texts[key])),
            reason && h('div', { class: 'text-locked' }, symbol('locked', 18), h('span', null, reason))), edit),
          isOpen && editor(key, badge));
      }
      function draw() {
        wrongForm = null;
        const wanted = search.input.value.trim().toLowerCase();
        const keys = Object.keys(api.texts).filter((key) => `${key}\n${plain(api.texts[key])}\n${plain(own[key] ?? '')}`.toLowerCase().includes(wanted));
        if (!keys.includes(open)) open = null;
        count.textContent = keys.length === 0 ? 'No text found.' : wanted ? `${keys.length} ${keys.length === 1 ? 'text' : 'texts'} found` : `${keys.length} texts`;
        list.hidden = keys.length === 0;
        list.replaceChildren(...(limit ? limit.filter((key) => keys.includes(key)) : keys).map(row));
      }
      draw();
      if (open) show(open);
      return { element: [h('div', { class: 'stack is-tight' }, search.element, count), list], check: () => wrongForm?.() ?? null };
    },
  },

  language: {
    title: 'Language and units', paths: ['app.language', 'app.distance', 'app.weight', 'va.timezone', 'app.title'],
    build(api) {
      const { draft } = api;
      const locked = (path) => (api.inFile(path) ? IN_FILE : null);
      const put = (path) => (value) => { draft[path] = value; api.changed(); };
      const names = new Intl.DisplayNames('en', { type: 'language' });
      const title = field('Page title', { value: draft['app.title'], maxlength: '80', locked: locked('app.title'), oninput: put('app.title') });
      return {
        element: [
          this.paths.some(api.inFile) && fileBox(),
          h('div', { class: 'is-narrow' }, field('Language', { options: api.languages.map((id) => [id, names.of(id)]), value: draft['app.language'], locked: locked('app.language') ?? (api.on ? WHILE_ON : null), oninput: put('app.language') }).element),
          choice('Distances in', [['nm', 'Nautical miles'], ['km', 'Kilometres']], { value: draft['app.distance'], locked: locked('app.distance'), onchange: put('app.distance') }),
          choice('Weights in', [['kg', 'Kilograms'], ['lbs', 'Pounds']], { value: draft['app.weight'], locked: locked('app.weight'), onchange: put('app.weight') }),
          h('div', { class: 'is-narrow' }, field('Time zone', { options: api.timezones.map((id) => [id, id]), value: draft['va.timezone'], locked: locked('va.timezone'), oninput: put('va.timezone') }).element),
          h('div', { class: 'is-narrow' }, title.element),
        ],
      };
    },
  },

  more: {
    title: 'More', paths: ['queue.max_waiting', 'vamsys.rate_reserve', 'stats.min_coverage'],
    build(api) {
      const fields = [
        numberField(api, 'queue.max_waiting', 'Most pilots in the queue', 'pilots', [1, 500]),
        numberField(api, 'vamsys.rate_reserve', 'Requests kept free for other tools', 'requests per minute', [0, 90]),
        numberField(api, 'stats.min_coverage', 'Share of flights a slide needs', '%', [0, 100], { help: 'A slide is left out when the names, positions or bookings of too many flights are missing.' }),
      ];
      return { element: [this.paths.some(api.inFile) && fileBox(), ...fields.map(({ element }) => element)], check: () => firstWrong(fields.map(({ check }) => check())) };
    },
  },

  protected: {
    title: 'Protected settings', paths: ['vamsys.pilot_client_id', 'vamsys.redirect_uri', 'va.privacy_url', 'staff', 'app.updates'],
    intro: 'These settings decide who gets in and where logins go. To change them, you need a setup code from your server.',
    build(api, { code: wantsCode = false, error = null }) {
      const { draft } = api;
      if (api.protectedOpen) return protectedForm(api);
      if (wantsCode) {
        const entry = createCodeEntry({ label: 'Continue', server: api.server, onAccepted: () => api.openProtected() });
        if (error) entry.show(error);
        return { element: [
          h('p', { class: 'section-text' }, 'Open your server’s files and copy the code from this file: ', code('var/setup-code.php')),
          entry.control.element,
          h('div', { class: 'button-line' }, button('Cancel', () => api.go('protected')), entry.start), entry.blocked,
        ], focus: entry.control.input };
      }
      const rows = [['Pilot API client ID', draft['vamsys.pilot_client_id'] ?? 'Not set'], ['Redirect URI', draft['vamsys.redirect_uri'] || 'Not set'], ['Privacy policy link', draft['va.privacy_url'] || 'Not set'],
        ['Staff', draft.staff.join(', ') || 'Nobody yet'], ['Consent texts', Object.keys(api.settings.texts).some((key) => key.startsWith('consent.')) ? 'Own version' : 'Standard texts'], ['Updates', draft['app.updates'] ? 'On' : 'Off']];
      return { element: [
        h('dl', { class: 'protected-list' }, rows.map(([name, value]) => h('div', null, h('dt', null, name), h('dd', null, String(value))))),
        h('div', null, button('Change', () => api.go('protected', { code: true }))),
      ] };
    },
  },
};

/** The protected settings after a setup code was entered. */
function protectedForm(api) {
  const { draft } = api;
  const locked = (path) => (api.inFile(path) ? IN_FILE : null);
  const client = field('Pilot API client ID', { value: String(draft['vamsys.pilot_client_id'] ?? ''), width: 'is-number', numeric: true, locked: locked('vamsys.pilot_client_id'), oninput: (value) => { draft['vamsys.pilot_client_id'] = isId(value) ? Number(value) : value; if (isId(value)) client.say(null); api.changed(); } });
  const redirect = field('Redirect URI', { value: draft['vamsys.redirect_uri'], locked: locked('vamsys.redirect_uri'), oninput: (value) => { draft['vamsys.redirect_uri'] = value.trim(); if (isUrl(value.trim())) checkRedirect(); api.changed(); } });
  const privacyLock = locked('va.privacy_url') ?? (api.on ? WHILE_ON : null);
  const privacy = field('Privacy policy link', { value: draft['va.privacy_url'], locked: privacyLock, oninput: (value) => { draft['va.privacy_url'] = value.trim(); if (isUrl(value.trim())) privacy.say(null); api.changed(); } });
  function checkRedirect() {
    const value = draft['vamsys.redirect_uri'];
    if (!isUrl(value)) return judge(redirect, `This must be a full address that starts with ${FULL_ADDRESS}`);
    redirect.say(value === api.server.opened ? null : 'warning', value === api.server.opened ? null : 'This isn’t the address you opened. Logins will fail if it’s wrong.');
    return null;
  }
  const nobody = h('div', { class: 'ui-message-place' });
  let started = false;
  const staff = createStaffList(draft.staff, () => {
    nobody.replaceChildren(...(draft.staff.length === 0 ? [message('warning', NO_STAFF)] : []));
    if (started) api.changed();
  });
  staff.draw();
  started = true;
  const staffLocked = api.inFile('staff');
  return {
    element: [
      api.protectedPaths.some(api.inFile) && fileBox(),
      box('note', 'These settings are open for 30 minutes.'),
      h('div', { class: 'is-narrow' }, client.element), redirect.element, privacy.element,
      h('div', { class: 'stack is-list' }, h('h2', { class: 'part-title' }, 'Staff'),
        staffLocked ? field('Pilot IDs', { value: draft.staff.join(', '), locked: IN_FILE }).element : [staff.list, nobody, h('div', { class: 'is-narrow' }, staff.other.element)]),
      h('div', { class: 'part-line has-border' }, h('h2', { class: 'part-title' }, 'Consent texts'), button('Open in Texts', () => api.go('texts', { search: 'consent.' }))),
      h('div', { class: 'part-line has-border' }, h('h2', { class: 'part-title' }, 'Updates'), toggle('Updates', draft['app.updates'], (on) => { draft['app.updates'] = on; api.changed(); }, { locked: api.inFile('app.updates') })),
    ],
    check: () => firstWrong([judge(client, clientError(String(draft['vamsys.pilot_client_id'] ?? ''))), checkRedirect(), judge(privacy, isUrl(draft['va.privacy_url']) ? null : PRIVACY_ERROR)]),
  };
}
export { WHILE_ON, fileBox };
