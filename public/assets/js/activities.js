// The section "Activities" of the staff console: choosing featured activities from the airline data.
import { h } from './dom.js';
import { box, button, field, message, setUsable, symbol } from './ui.js';

const MOST = 10; // activities that can be featured
const PAGE = 10; // results that are shown at once
const KINDS = {
  event: 'Event', focus_airport: 'Focus airport', tour: 'Tour', roster: 'Roster', curated_roster: 'Curated roster',
  community_goal: 'Community goal', community_challenge: 'Community challenge', slotted_event: 'Slotted event',
};

/** Writes a day of the airline's time zone. A browser that doesn't know the zone uses UTC. */
function dayFormat(timezone) {
  const options = { day: 'numeric', month: 'long', year: 'numeric' };
  let format;
  try { format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: timezone }); } catch { format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }); }
  return (time) => Object.fromEntries(format.formatToParts(new Date(time)).map(({ type, value }) => [type, value]));
}
const whole = ({ day, month, year }) => `${day} ${month} ${year}`;
function datesWith(format, start, end) {
  const [from, to] = [start && format(start), end && format(end)];
  if (!from || !to) return from ? `from ${whole(from)}` : to ? `until ${whole(to)}` : '';
  if (whole(from) === whole(to)) return whole(to);
  // What is the same is said only once.
  const first = from.year !== to.year ? whole(from) : from.month !== to.month ? `${from.day} ${from.month}` : from.day;
  return `${first} to ${whole(to)}`;
}
export const activityDates = (start, end, timezone) => datesWith(dayFormat(timezone), start, end);

/**
 * The activities for the list, the latest first, each with a line such as "Tour, 1 June to 31 August 2026".
 * @param list as sent by the server, or null without airline data
 */
export function readActivities(list, timezone) {
  if (!list) return null;
  const format = dayFormat(timezone);
  // Without an end, it goes on. Without any date, nobody knows, so it comes last.
  const last = ({ start, end }) => (end ? Date.parse(end) : start ? Infinity : -Infinity);
  const first = ({ start }) => (start ? Date.parse(start) : -Infinity);
  const compare = (a, b) => (a === b ? 0 : b > a ? 1 : -1);
  const all = list.map(({ id, kind, name, start, end }) => ({ id, name, start, end, text: [KINDS[kind] ?? 'Activity', datesWith(format, start, end)].filter(Boolean).join(', ') }));
  const same = new Map();
  for (const { name, text } of all) same.set(`${name}\n${text}`, (same.get(`${name}\n${text}`) ?? 0) + 1);
  for (const one of all) if (same.get(`${one.name}\n${one.text}`) > 1) one.text += `, ID\u00a0${one.id}`; // the number stays beside "ID"
  return all.sort((a, b) => compare(last(a), last(b)) || compare(first(a), first(b)) || a.id - b.id);
}

const oneLine = (text) => text.replace(/\s*\n\s*/g, ' ');
const isId = (value) => Number.isInteger(value) && value > 0;

export const activitiesSection = {
  title: 'Activities', paths: ['activities'], lock: true, intro: 'Events or tours to celebrate. We recommend up to 5.',
  /** @param api see console.js @param options check shows errors at once, search opens the list with this text */
  build(api, { check: showErrors = false, search: opened = null }) {
    const list = api.draft.activities;
    const known = readActivities(api.activityList, api.settings.va.timezone);
    const byId = new Map((known ?? []).map((one) => [one.id, one]));
    const rows = new Map(); // entry => its row
    const typing = new Set(); // entries whose ID is being typed, so their row must not change yet
    const place = h('div', { class: 'activities' });
    const listPlace = h('div');
    const error = h('div', { class: 'ui-message-place' });
    const addPlace = h('div', { class: 'activity-add-place' });
    const live = h('div', { class: 'sr-only', role: 'status' });
    let openSearch = null; // the box with the list, while it is open
    let pressed = false;

    // --- Chosen activities ---------------------------------------------------------------------------

    /** As high as its text. One line looks like any other field. */
    function grow({ input }) {
      if (!input.isConnected || input.clientWidth === 0) return;
      // Without the old height, or a second look would always find enough room.
      input.style.height = '';
      input.classList.add('is-single');
      if (input.scrollHeight > input.clientHeight + 1) input.classList.remove('is-single');
      if (!input.classList.contains('is-single')) input.style.height = `${input.scrollHeight + 4}px`;
    }
    const growAll = () => rows.forEach(({ name }) => grow(name));
    new ResizeObserver(growAll).observe(listPlace);
    // Another font can need more lines, without any change of the width.
    document.fonts.load('600 16px Archivo').then(growAll, () => {});

    function createRow(entry) {
      const number = list.indexOf(entry) + 1;
      const found = typing.has(entry) ? null : byId.get(entry.id);
      const info = h('div', { class: 'activity-info', id: `activity-${number}-info` }, found ? found.text
        : known && isId(entry.id) && !typing.has(entry) ? message('note', `Not in the airline data of ${api.year}.`) : null);
      const gone = button('Remove', () => remove(entry));
      const label = () => gone.setAttribute('aria-label', `Remove activity ${number}${entry.name.trim() ? `: ${entry.name.trim()}` : ''}`);
      const name = field('Name pilots see', { value: entry.name, rows: 1, width: 'is-growing is-single', readonly: api.locked, 'aria-describedby': info.hasChildNodes() ? info.id : null, oninput: (value) => {
        entry.name = oneLine(value);
        label();
        grow(name);
        changed();
      } });
      // field() looks after its own descriptions only.
      if (info.hasChildNodes()) name.input.setAttribute('aria-describedby', info.id);
      name.input.addEventListener('keydown', (event) => { if (event.key === 'Enter') event.preventDefault(); });
      const id = found ? null : field('vAMSYS ID', { value: entry.id === null ? '' : String(entry.id), numeric: true, readonly: api.locked, oninput: (value) => {
        typing.add(entry);
        entry.id = value.trim() === '' ? null : /^\d{1,15}$/.test(value.trim()) ? Number(value.trim()) : value;
        changed();
      } });
      id?.input.addEventListener('focusout', () => settle(entry));
      label();
      setUsable(gone, !api.locked);
      const element = h('li', { class: id ? 'activity has-id' : 'activity' }, id && h('div', { class: 'activity-id' }, id.element), h('div', { class: 'activity-name' }, name.element), info, gone);
      return { element, id, name, gone };
    }
    /** After typing an ID: if the airline data has it, the row becomes a normal one. */
    function settle(entry) {
      if (!typing.has(entry)) return;
      // A press that moved the focus must still reach its button, so the page can't change under it.
      if (pressed) return void addEventListener('pointerup', () => setTimeout(() => settle(entry)), { once: true });
      setTimeout(() => {
        const old = rows.get(entry);
        if (!old || !typing.has(entry) || document.activeElement === old.id?.input) return;
        typing.delete(entry);
        const found = byId.get(entry.id);
        if (found && entry.name.trim() === '') { entry.name = found.name; changed(); }
        const part = ['name', 'gone'].find((key) => (old[key].input ?? old[key]) === document.activeElement);
        const row = createRow(entry);
        old.element.replaceWith(row.element);
        rows.set(entry, row);
        grow(row.name);
        if (part) (row[part].input ?? row[part]).focus();
        openSearch?.draw();
        if (error.hasChildNodes()) mark();
      });
    }
    function drawList() {
      rows.clear();
      for (const entry of list) rows.set(entry, createRow(entry));
      listPlace.replaceChildren(list.length === 0 ? h('div', { class: 'nothing-yet' }, 'No activities yet. The slide is left out.') : h('ol', { class: 'activity-list' }, [...rows.values()].map(({ element }) => element)));
      growAll();
    }
    function changed() {
      if (error.hasChildNodes()) mark();
      api.changed();
    }
    function mark() {
      const wrong = [];
      for (const [entry, { id, name }] of rows) {
        for (const [control, fine] of [[id, isId(entry.id)], [name, entry.name.trim() !== '']]) {
          if (!control) continue;
          if (fine) control.input.removeAttribute('aria-invalid');
          else { control.input.setAttribute('aria-invalid', 'true'); wrong.push(control); }
        }
      }
      if (!wrong.length) error.replaceChildren();
      else if (!error.hasChildNodes()) error.append(message('problem', 'Every activity needs its ID and a name.'));
      return wrong[0] ?? null;
    }
    function add(entry) {
      list.push(entry);
      drawList();
      changed();
    }
    function remove(entry) {
      const at = list.indexOf(entry);
      list.splice(at, 1);
      typing.delete(entry);
      drawList();
      // With the tenth one gone, there is room again.
      if (!openSearch) drawAdd();
      openSearch?.draw();
      changed();
      const next = rows.get(list[Math.min(at, list.length - 1)])?.gone ?? addPlace.querySelector('input, button');
      next?.focus();
    }

    // --- Adding one ------------------------------------------------------------------------------------

    function addById() {
      openSearch = null;
      const entry = { id: null, name: '' };
      add(entry);
      drawAdd();
      rows.get(entry).id.input.focus();
    }
    function drawAdd() {
      if (list.length >= MOST) return addPlace.replaceChildren(message('note', `That is the most you can add: ${MOST} activities.`, { tabindex: '-1' }));
      const open = button('Add an activity', () => (known ? showSearch() : addById()), { look: 'line activity-add' });
      setUsable(open, !api.locked);
      return addPlace.replaceChildren(h('div', null, open));
    }
    function closeSearch() {
      openSearch = null;
      live.textContent = '';
      drawAdd();
      addPlace.querySelector('.activity-add')?.focus();
    }
    function showSearch(text = '', focus = true) {
      openSearch = createSearch(text);
      addPlace.replaceChildren(openSearch.element);
      if (focus) openSearch.input.focus();
    }
    function createSearch(text) {
      let shown = PAGE;
      let timer;
      const input = h('input', { class: 'ui-input', id: 'activity-search', type: 'search', value: text, autocomplete: 'off', spellcheck: 'false', 'aria-describedby': 'activity-search-help', oninput: () => {
        shown = PAGE;
        draw();
        // Screen readers hear the number once, not for every letter.
        clearTimeout(timer);
        timer = setTimeout(() => { if (input.isConnected) live.textContent = count.textContent; }, 500);
      } });
      const count = h('div', { class: 'found-count' });
      const found = h('ul', { class: 'found', 'aria-label': 'Activities found' });
      const more = h('div', null, button('Show more', () => {
        const first = shown;
        shown += PAGE;
        draw();
        const row = found.children[first];
        (row.querySelector('button') ?? row.querySelector('.is-added')).focus();
      }, { look: 'small' }));
      function draw() {
        const wanted = input.value.trim().toLowerCase();
        const fits = known.filter(({ name }) => name.toLowerCase().includes(wanted));
        const added = new Set(list.filter((entry) => !typing.has(entry)).map(({ id }) => id));
        count.textContent = fits.length === 0 ? 'No activity found.' : `${fits.length} ${fits.length === 1 ? 'activity' : 'activities'}${fits.length > shown ? `. The first ${shown} are shown.` : ''}`;
        found.hidden = fits.length === 0;
        more.hidden = fits.length <= shown;
        found.replaceChildren(...fits.slice(0, shown).map((one) => h('li', { 'data-id': one.id },
          h('div', null, h('div', { class: 'found-name' }, one.name), h('div', { class: 'found-text' }, one.text)),
          added.has(one.id) ? h('span', { class: 'is-added', tabindex: '-1' }, symbolOnly(), 'Added')
            : button('Add', () => choose(one), { look: 'small', 'aria-label': `Add ${one.name}, ${one.text}` }))));
      }
      function choose(one) {
        add({ id: one.id, name: oneLine(one.name) });
        clearTimeout(timer);
        live.textContent = `${one.name}: added`;
        if (list.length >= MOST) {
          openSearch = null;
          drawAdd();
          return addPlace.firstChild.focus();
        }
        draw();
        return found.querySelector(`[data-id="${one.id}"] .is-added`).focus();
      }
      draw();
      const element = h('section', { class: 'activity-search', 'aria-label': 'Add an activity', onkeydown: (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        closeSearch();
      } },
      h('div', null,
        h('div', { class: 'search-top' }, h('label', { for: input.id }, 'Search your activities'), button('Close', closeSearch, { look: 'small', 'aria-label': 'Close the search' })),
        h('div', { class: 'search-help', id: 'activity-search-help' }, `Activities of ${api.year}, from the airline data.`), input, count),
      found, more, h('button', { class: 'ui-link', type: 'button', onclick: addById }, 'Enter an ID instead'));
      return { element, input, draw };
    }

    place.addEventListener('pointerdown', () => {
      pressed = true;
      const up = () => { pressed = false; removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    }, true);
    drawList();
    drawAdd();
    if (opened !== null && known && !api.locked && list.length < MOST) showSearch(opened, false);
    place.append(...[
      !known && withoutBorder(box('note', [h('a', { class: 'note-link', href: '#overview', onclick: (event) => { event.preventDefault(); api.go('overview', { at: 'airline' }); } }, 'Download the airline data'), ' to choose from a list.'])),
      listPlace, error, addPlace, live,
    ].filter(Boolean));
    if (showErrors) mark();
    return { element: place, check: mark };
  },
};
const withoutBorder = (element) => { element.classList.add('is-plain'); return element; };
/** The word "Added" says it already, so screen readers don't need the tick. */
function symbolOnly() {
  const tick = symbol('fine', 20);
  tick.removeAttribute('role');
  tick.removeAttribute('aria-label');
  tick.setAttribute('aria-hidden', 'true');
  return tick;
}
