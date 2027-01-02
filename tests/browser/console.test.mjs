import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { SIZES, checkEveryState, clean, open, start, tabTo, text } from './helpers.mjs';

start('demo', 'evil');

const WIDE = { width: 1280, height: 900 };
const CODE = 'T4HN8WQE6MKAR2ZC7PDX9GVL3SUB5FYJ';
const heading = `([...document.querySelectorAll('[data-heading]')].find((e) => e.offsetParent)?.textContent ?? '')`;
const show = async (state, options = WIDE, server = 'demo') => {
  const page = await open(server, `staff/#state=${state}`, options);
  await page.until(`document.querySelector('#app').children.length > 0`);
  return page;
};
const press = (label, inside = 'body') => `[...document.querySelectorAll(${JSON.stringify(`${inside} button, ${inside} a`)})].find((b) => b.offsetParent && (b.getAttribute('aria-label') ?? b.textContent) === ${JSON.stringify(label)}).click()`;
const fill = (label, value, nth = 0) => `(() => { const e = [...document.querySelectorAll('input, textarea, select')].filter((i) => i.offsetParent && (i.labels?.[0]?.textContent.startsWith(${JSON.stringify(label)}) || i.getAttribute('aria-label') === ${JSON.stringify(label)}))[${nth}]; e.focus(); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })()`;
/** The label of the button that saves, inside one part of the page. */
const label = (part) => `([...document.querySelectorAll('${part} button')].find((b) => b.offsetParent && /^Save/.test(b.textContent))?.textContent ?? '')`;
const names = `[...document.querySelectorAll('.rows .row-name')].map((e) => e.textContent)`;
const bar = `(document.querySelector('.save-bar:not([hidden])')?.dataset.state ?? null)`;
const dialog = `(document.querySelector('.ui-dialog[open], .c-dialog[open]')?.textContent ?? '')`;
const message = `[...document.querySelectorAll('.message-line')].filter((e) => e.offsetParent).map((e) => e.textContent).join('|')`;
const focused = `(document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent)`;
const preview = `(document.querySelector('.preview-beside .preview-nav > span')?.textContent ?? '')`;
const inPreview = `(document.querySelector('.preview-beside .stage')?.textContent ?? '')`;

describe('main switch and first page', () => {
  test('turning on needs a name and the security check; turning off asks while pilots wait', async () => {
    const page = await show('no-name');
    const flip = `document.querySelector('.c-switch').click()`;
    await page.run(flip);
    await page.until(`${text('.c-reason')}.includes('Enter the VA name first')`);
    assert.equal(await page.run(text('.c-status')), 'Off');
    const failed = await show('security-failed');
    await failed.run(flip);
    await failed.until(`${text('.c-reason')}.includes('private files can be opened')`);
    assert.equal(await failed.run(text('.c-status')), 'Off');
    const on = await show('on');
    await on.run(flip);
    assert.match(await on.run(dialog), /4 pilots are waiting/);
    await on.run(press('Keep it on', '.c-dialog'));
    assert.equal(await on.run(text('.c-status')), 'On');
    await on.run(flip);
    await on.run(press('Turn off', '.c-dialog'));
    await on.until(`${text('.c-status')} === 'Off'`);
    for (const one of [page, failed, on]) clean(one);
  });
  test('while it is turned on, the page shows that it works, and a second click does nothing', async () => {
    const page = await show('turning-on', { reducedMotion: false });
    await page.until(`${text('.c-reason')}.includes('then turning Debrief on ...')`);
    assert.deepEqual(await page.run(`(() => { const s = document.querySelector('.c-switch'), m = document.querySelector('.c-reason [role=status]'); s.click(); return [s.getAttribute('aria-busy'), document.querySelectorAll('.c-reason .message-line').length, getComputedStyle(m.querySelector('.sym-dashed')).animationName, document.querySelector('.c-status').textContent]; })()`), ['true', 1, 'ui-turn', 'Off']);
    const other = await show('overview');
    await other.run(`document.querySelector('.c-switch').click(); document.querySelector('.c-switch').click()`);
    await other.until(`${text('.c-status')} === 'On'`);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    assert.deepEqual([await other.run(text('.c-status')), await other.run(text('.c-reason'))], ['On', ''], 'the second click turned it off again');
    for (const one of [page, other]) clean(one);
  });
  test('the VA name is locked while Debrief is on, but colours and logos are open', async () => {
    const page = await show('on');
    assert.deepEqual(await page.run(`[...document.querySelectorAll('.look input:not([type=file])')].map((i) => i.readOnly || i.disabled)`), [true, false, false, false, false]);
    await page.run(fill('Primary colour', '#5b1a6e'));
    assert.equal(await page.run(`document.documentElement.style.getPropertyValue('--primary')`), '#00594f', 'the page changes only when it is saved');
    assert.equal(await page.run(`document.querySelector('.look .mini').style.getPropertyValue('--primary')`), '#5b1a6e');
    await page.run(press('Save appearance'));
    await page.until(`document.documentElement.style.getPropertyValue('--primary') === '#5b1a6e' && ${label('.look')} === 'Saved!'`);
    await page.run(fill('Secondary colour', '#ffc72d'));
    assert.equal(await page.run(label('.look')), 'Save appearance', 'after the next change, there is something to save again');
    await page.run(fill('Secondary colour', 'yellow'));
    assert.match(await page.run(message), /#00594F/);
    clean(page);
  });
  test('wrong dates are explained and not saved', async () => {
    const page = await show('overview');
    const save = async (opens, closes) => { await page.run(fill('Opens', opens)); await page.run(fill('Closes', closes)); await page.run(press('Save dates')); await new Promise((r) => setTimeout(r, 300)); return page.run(message); };
    assert.match(await save('', '2027-01-31'), /Choose both dates/);
    assert.match(await save('2027-01-10', '2027-01-05'), /after the opening date/);
    assert.match(await save('2026-12-10', '2027-01-05'), /same year/);
    assert.equal(await save('2027-01-10', '2027-01-25'), '', 'the old message is gone');
    assert.equal(await page.run(`${label('.c-dates')}`), 'Saved!');
    assert.equal(await page.run(text('.c-dates [role=status]')), 'Saved.', 'screen readers hear it');
    await page.until(`${label('.c-dates')} === 'Save dates'`);
    clean(page);
  });
  test('a secret can be entered, tested, used and removed, but never seen again', async () => {
    const SECRET = 'TYPED-SECRET-VALUE';
    const nowhere = async (page) => assert.ok(!(await page.run(`document.documentElement.outerHTML + [...document.querySelectorAll('input')].map((i) => i.value).join()`)).includes(SECRET));
    const page = await show('data-no-secret');
    assert.equal(await page.run(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Download now').getAttribute('aria-disabled')`), 'true');
    await page.run(press('Add a secret'));
    assert.match(await page.run(text('.c-box')), /select only ops:read.*full access.*only once/);
    await page.run(press('Save', '.c-box'));
    assert.match(await page.run(message), /The secret is missing/);
    await page.run(fill('Client ID', 'abc'));
    await page.run(fill('Secret', SECRET));
    await page.run(press('Save', '.c-box'));
    assert.match(await page.run(message), /The client ID is a number/);
    await page.run(fill('Client ID', '57'));
    await page.run(press('Test', '.c-box'));
    await page.until(`${message}.includes('It works.')`);
    await page.run(press('Save', '.c-box'));
    await page.until(`${text('.c-box')}.includes('Saved on 5 January 2027')`);
    await nowhere(page);
    await page.run(press('Download now'));
    await page.until(`document.querySelector('[role=progressbar]') !== null`);
    await page.until(`${message}.includes('You no longer need the secret')`);
    await page.run(press('Remove the secret'));
    assert.match(await page.run(dialog), /You need a new one/);
    await page.run(press('Remove', '.ui-dialog'));
    await page.until(`${message}.includes('revoke the client in Orwell')`);
    assert.match(await page.run(text('.c-box')), /Not set/);
    await nowhere(page);
    clean(page);
  });
});

describe('sections', () => {
  test('slides can be moved, switched and saved with the keyboard only', async () => {
    const page = await show('overview');
    await tabTo(page, 'Slides'); await page.key('Enter');
    await page.until(`${heading} === 'Slides' && document.activeElement.textContent === 'Slides'`);
    await tabTo(page, 'Move Distance');
    await page.until(`${preview} === 'Distance'`);
    await page.key('ArrowDown');
    assert.equal(await page.run(focused), 'Move Distance', 'the focus moves along');
    assert.equal(await page.run(text('.rows + [role=status]')), 'Distance, place 4 of 21');
    await page.key('ArrowUp'); await page.key('ArrowUp');
    assert.deepEqual((await page.run(names)).slice(0, 3), ['Welcome', 'Distance', 'Flights and hours']);
    assert.equal(await page.run(bar), 'dirty');
    await page.key('Enter');
    await tabTo(page, 'Move down'); await page.key('Enter');
    assert.equal(await page.run(focused), 'Move down');
    assert.equal(await page.run(bar), null, 'back at the start: nothing to save');
    await tabTo(page, 'Passengers'); await page.key(' ');
    assert.equal(await page.run(`document.activeElement.getAttribute('aria-checked')`), 'true');
    assert.equal(await page.run(`[...document.querySelectorAll('.row-number')].map((e) => e.textContent).join(' ')`), '1 2 3 4 Off 5 6 7 8 9 Off 10 11 12 13 Off 14 Off Off 15 16');
    await tabTo(page, 'Save'); await page.key('Enter');
    await page.until(`${bar} === 'saved'`);
    assert.equal(await page.run(focused), 'Saved!', 'the button says so and keeps the focus');
    await page.until(`${bar} === null && document.activeElement.textContent === 'Slides'`);
    clean(page);
  });
  test('a slide that needs a line in the privacy policy says so while it is off', async () => {
    const page = await show('slides', WIDE);
    const notes = await page.run(`[...document.querySelectorAll('.row-note')].map((e) => [e.parentElement.querySelector('.row-name').textContent, e.textContent])`);
    assert.deepEqual(notes.map(([name]) => name).sort(), ['All activities', 'Badges', 'Cargo', 'Passengers', 'You and the airline']);
    for (const [name, note] of notes) assert.match(note, /Your privacy policy must mention (it|them)\.$/, name);
    clean(page);
  });
  test('a slide can be dragged, and Escape puts it back', async () => {
    const page = await show('slides', { ...WIDE, reducedMotion: false });
    const at = (name) => page.run(`(() => { const r = document.querySelector('[aria-label="Move ${name}"]').getBoundingClientRect(); return [r.left + 22, r.top + 22]; })()`);
    const drag = async (name, to) => {
      const [x, y] = await at(name); const [, end] = await at(to);
      await page.mouse('mousePressed', x, y);
      for (let i = 1; i <= 8; i++) await page.mouse('mouseMoved', x, y + ((end - y + 6) * i) / 8);
      return [x, end + 6];
    };
    const before = await page.run(names);
    await drag('Welcome', 'Distance');
    await page.key('Escape');
    assert.deepEqual(await page.run(names), before);
    await page.mouse('mouseReleased', 10, 10);
    await new Promise((resolve) => setTimeout(resolve, 300)); // until the rows are back
    const [x, y] = await drag('Welcome', 'Distance');
    await page.mouse('mouseReleased', x, y);
    assert.deepEqual((await page.run(names)).slice(0, 3), ['Flights and hours', 'Distance', 'Welcome']);
    assert.equal(await page.run(`document.querySelector('.rows .is-open') === null`), true, 'dragging is no click');
    await page.mouse('mousePressed', ...(await at('Cargo'))); await page.mouse('mouseReleased', ...(await at('Cargo')));
    await page.until(`document.querySelector('.rows .is-open')?.textContent.includes('Move up')`);
    clean(page);
  });
  test('unsaved changes are never lost by accident', async () => {
    const page = await show('overview');
    await page.run(press('More'));
    await page.until(`${heading} === 'More'`);
    await page.run(fill('Most pilots', '150'));
    await page.run(press('Texts'));
    assert.match(await page.run(dialog), /Leave without saving\?Your changes will be lost\.StayLeave/);
    await page.key('Escape');
    assert.equal(await page.run(heading), 'More');
    await page.run('history.back()');
    await page.until(`${dialog} !== ''`);
    await page.run(press('Stay', '.ui-dialog'));
    await page.until(`${heading} === 'More' && ${dialog} === ''`);
    await page.run(press('Discard'));
    assert.deepEqual(await page.run(`[${bar}, document.querySelector('.is-section .ui-input').value]`), [null, '200']);
    await page.run(press('Texts'));
    await page.until(`${heading} === 'Texts'`);
    await page.run('history.back()');
    await page.until(`${heading} !== 'Texts'`);
    clean(page);
  });
  test('wrong values stop the saving, and the focus goes there', async () => {
    const page = await show('more');
    for (const [value, error] of [['0', /from 1 to 500/], ['501', /from 1 to 500/], ['many', /from 1 to 500/]]) {
      await page.run(fill('Most pilots', value));
      await page.run(press('Save'));
      assert.match(await page.run(message), error, value);
      assert.match(await page.run('document.activeElement.labels[0].textContent'), /Most pilots/);
      assert.equal(await page.run(bar), 'dirty');
    }
    const slides = await show('slides-none');
    assert.match(await slides.run(text('.is-filled')), /Choose at least one slide/);
    await slides.run(press('Save'));
    assert.equal(await slides.run(bar), 'dirty');
    const own = await show('messages');
    await own.run(fill('Link', 'javascript:alert(1)'));
    await own.run(press('Save'));
    assert.match(await own.run(message), /full address/);
    const activity = await show('activities');
    await activity.run(press('Add an activity'));
    await activity.run(press('Enter an ID instead'));
    assert.equal(await activity.run('document.activeElement.labels[0].textContent'), 'vAMSYS ID', 'the focus goes to the new field');
    await activity.run(press('Save'));
    assert.match(await activity.run(message), /needs its ID and a name/);
    for (const one of [page, slides, own, activity]) clean(one);
  });
  const results = `[...document.querySelectorAll('.found li')].map((li) => [li.querySelector('.found-name').textContent, li.querySelector('.found-text').textContent, li.querySelector('button, .is-added').textContent])`;
  const chosen = `[...document.querySelectorAll('.activity')].map((li) => [li.querySelector('.activity-id input')?.value ?? null, li.querySelector('.activity-name textarea').value, li.querySelector('.activity-info').textContent])`;
  const count = `(document.querySelector('.found-count')?.textContent ?? '')`;
  const spoken = `[...document.querySelectorAll('.activities [role=status].sr-only')].map((e) => e.textContent).join('')`;
  test('activities are chosen from a list of 300, with the keyboard only', async () => {
    const page = await show('activities-none');
    assert.match(await page.run(text('.nothing-yet')), /No activities yet/);
    await tabTo(page, 'Add an activity'); await page.key('Enter');
    assert.equal(await page.run('document.activeElement.type'), 'search');
    assert.equal(await page.run(count), '300 activities. The first 10 are shown.');
    const found = await page.run(results);
    assert.deepEqual([found.length, found[0], found[9]], [10, ['Winter Warm-up', 'Event, from 1 December 2026', 'Add'], ['Night Mail Week', 'Event, 2 to 8 March 2026', 'Add']]);
    await tabTo(page, 'Show more'); await page.key('Enter');
    assert.equal(await page.run('[...document.querySelectorAll(".found li")].indexOf(document.activeElement.closest("li"))'), 10, 'the focus is on the first new one');
    assert.equal(await page.run(count), '300 activities. The first 20 are shown.');
    await page.run(`document.querySelector('.activity-search input').focus()`);
    await page.cdp('Input.insertText', { text: 'SUMMER isl' });
    assert.deepEqual(await page.run(results), [['Summer Island Tour', 'Tour, 1 June to 31 August 2026', 'Add']]);
    assert.equal(await page.run(count), '1 activity');
    await page.until(`${spoken} === '1 activity'`);
    await tabTo(page, 'Add Summer Island Tour, Tour, 1 June to 31 August 2026'); await page.key('Enter');
    assert.deepEqual(await page.run(results), [['Summer Island Tour', 'Tour, 1 June to 31 August 2026', 'Added']]);
    assert.equal(await page.run('document.activeElement.closest(".found li") !== null'), true, 'the focus stays in the row');
    assert.equal(await page.run(spoken), 'Summer Island Tour: added');
    assert.deepEqual(await page.run(chosen), [[null, 'Summer Island Tour', 'Tour, 1 June to 31 August 2026']]);
    assert.equal(await page.run(bar), 'dirty');
    await page.key('Escape');
    assert.deepEqual(await page.run(`[document.querySelector('.activity-search'), ${focused}]`), [null, 'Add an activity']);
    await page.key('Enter'); await tabTo(page, 'Close the search'); await page.key('Enter');
    assert.equal(await page.run(focused), 'Add an activity');
    await page.run(press('Remove activity 1: Summer Island Tour'));
    assert.deepEqual([await page.run(chosen), await page.run(focused)], [[], 'Add an activity']);
    clean(page);
  });
  test('a list with no activity, with one and with ten', async () => {
    const more = `[...document.querySelectorAll('.activity-search button')].some((b) => b.offsetParent && b.textContent === 'Show more')`;
    const empty = await show('activities-list-empty');
    assert.deepEqual([await empty.run(count), await empty.run(results), await empty.run(more)], ['No activity found.', [], false]);
    await empty.run(press('Enter an ID instead'));
    assert.equal(await empty.run('document.activeElement.labels[0].textContent'), 'vAMSYS ID', 'an ID is still possible');
    const one = await show('activities-list-one');
    assert.deepEqual([await one.run(count), await one.run(results), await one.run(more)], ['1 activity', [['Summer Island Tour', 'Tour, 1 June to 31 August 2026', 'Add']], false]);
    const ten = await show('activities-list-ten');
    assert.deepEqual([await ten.run(count), (await ten.run(results)).length, await ten.run(more)], ['10 activities', 10, false]);
    for (const page of [empty, one, ten]) clean(page);
  });
  test('screen readers hear the number of results once the typing stops, and every activity that was added', async () => {
    const page = await show('activities-eight');
    await page.run(press('Add an activity'));
    assert.equal(await page.run(`document.getElementById(document.activeElement.getAttribute('aria-describedby')).textContent`), 'Activities of 2026, from the airline data.');
    await page.run(`(() => { window.heard = []; new MutationObserver(() => window.heard.push(${spoken})).observe(document.querySelector('.activities [role=status].sr-only'), { childList: true, characterData: true, subtree: true }); })()`);
    const type = async (words) => { await page.run(`(() => { const e = document.querySelector('.activity-search input'); e.focus(); e.select(); })()`); for (const letter of words) await page.cdp('Input.insertText', { text: letter }); };
    await type('helicopter'); await page.until(`${spoken} === 'No activity found.'`);
    await type('evening 1'); await page.until(`${spoken} === '111 activities. The first 10 are shown.'`);
    await type('lantern'); await page.until(`${spoken} === '1 activity'`);
    await page.run(press('Add Lantern Night, Event, 11 November 2026'));
    await type('lake'); await page.until(`${spoken} === '1 activity'`);
    assert.deepEqual(await page.run('window.heard'), ['No activity found.', '111 activities. The first 10 are shown.', '1 activity', 'Lantern Night: added', '1 activity'], 'once each, not for every letter');
    await page.run(press('Add Lake District Hopper, Tour, 1 July to 15 August 2026'));
    assert.match(await page.run('document.activeElement.textContent'), /That is the most you can add/, 'the note gets the focus');
    assert.equal(await page.run(spoken), 'Lake District Hopper: added');
    // The dates and "Not in the airline data" belong to the field, and every "Remove" names its activity.
    const unknown = await show('activities-unknown');
    assert.deepEqual(await unknown.run(`[...document.querySelectorAll('.activity')].map((li) => [document.getElementById(li.querySelector('textarea').getAttribute('aria-describedby')).textContent, li.querySelector('button').getAttribute('aria-label')])`),
      [['Tour, 1 June to 31 August 2026', 'Remove activity 1: Summer Island Tour'], ['Not in the airline data of 2026.', 'Remove activity 2: Founders Flight'], ['Event, 2 to 8 March 2026', 'Remove activity 3: Night Mail Week']]);
    for (const one of [page, unknown]) clean(one);
  });
  test('on a phone, there is room below the last button, also without the bar', async () => {
    const page = await show('activities-on-unknown', { width: 390, height: 844 });
    assert.equal(await page.run(`Math.round(document.documentElement.scrollHeight - document.querySelector('.activity-add').getBoundingClientRect().bottom - scrollY)`), 26);
  });
  test('an ID instead of the list: known ones change into the normal row, others say so', async () => {
    const page = await show('activities-none');
    await page.run(press('Add an activity')); await page.run(press('Enter an ID instead'));
    assert.equal(await page.run('document.activeElement.labels[0].textContent'), 'vAMSYS ID');
    await page.cdp('Input.insertText', { text: '118' });
    assert.deepEqual(await page.run(chosen), [['118', '', '']], 'nothing changes while typing');
    await page.key('Tab');
    await page.until(`document.querySelector('.activity-id') === null`);
    assert.deepEqual(await page.run(chosen), [[null, 'Night Mail Week', 'Event, 2 to 8 March 2026']]);
    assert.equal(await page.run('document.activeElement.labels[0].textContent'), 'Name pilots see', 'the focus goes on as usual');
    await page.run(press('Add an activity')); await page.run(press('Enter an ID instead'));
    await page.cdp('Input.insertText', { text: '987' }); await page.key('Tab');
    await page.until(`${text('.activity:last-child .activity-info')} !== ''`);
    assert.deepEqual((await page.run(chosen))[1], ['987', '', 'Not in the airline data of 2026.']);
    await page.run(press('Save'));
    assert.match(await page.run(message), /needs its ID and a name/);
    await page.cdp('Input.insertText', { text: 'Founders Flight' });
    await page.run(press('Save'));
    await page.until(`${bar} === 'saved'`);
    clean(page);
  });
  test('a click right after typing an ID is not lost', async () => {
    const page = await show('activities-none');
    await page.run(press('Add an activity')); await page.run(press('Enter an ID instead'));
    await page.cdp('Input.insertText', { text: '118' });
    const [x, y] = await page.run(`(() => { const r = document.querySelector('.activity button').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await page.mouse('mousePressed', x, y); await new Promise((r) => setTimeout(r, 120)); await page.mouse('mouseReleased', x, y);
    assert.deepEqual(await page.run(chosen), []);
  });
  test('ten activities are the most, and the same names on the same dates show their ID', async () => {
    const page = await show('activities-nine');
    await page.run(press('Add an activity'));
    await page.run(press('Add Lantern Night, Event, 11 November 2026'));
    assert.match(await page.run('document.activeElement.textContent'), /That is the most you can add: 10 activities\./);
    assert.deepEqual(await page.run(`[document.querySelector('.activity-search'), document.querySelectorAll('.activity').length]`), [null, 10]);
    await page.run(press('Remove activity 10: Lantern Night'));
    assert.match(await page.run(text('.activities')), /Add an activity/);
    const same = await show('activities-same');
    assert.deepEqual((await same.run(results)).map(([, what, state]) => [what, state]), [['Event, 2 to 8 November 2026', 'Add'], ['Event, 3 to 9 August 2026', 'Add'], ['Event, 4 to 10 May 2026', 'Add'], ['Event, 2 to 8 March 2026, ID\u00a0118', 'Added'], ['Event, 2 to 8 March 2026, ID\u00a0119', 'Add']]);
    assert.deepEqual(await same.run(chosen), [[null, 'Night Mail Week', 'Event, 2 to 8 March 2026, ID\u00a0118']]);
    for (const one of [page, same]) clean(one);
  });
  test('without the list, IDs are typed as before, and the note leads to the airline data', async () => {
    const page = await show('activities-no-data', WIDE);
    assert.match(await page.run(text('.activities')), /Download the airline data to choose from a list\./);
    assert.deepEqual(await page.run(chosen), [['101', 'Summer Island Tour', ''], ['118', 'Night Mail Week', '']]);
    await page.run(press('Add an activity'));
    assert.equal(await page.run('document.activeElement.labels[0].textContent'), 'vAMSYS ID');
    await page.run(press('Discard'));
    await page.run(press('Download the airline data'));
    await page.until(`document.querySelector('.c-dates') !== null`);
    assert.equal(await page.run('document.activeElement.textContent'), 'Airline data');
    clean(page);
  });
  test('the name field grows with a long name, and nothing can be changed while Debrief is on', async () => {
    const page = await show('activities-long', { width: 390, height: 844 });
    const heights = `[...document.querySelectorAll('.activity textarea')].map((t) => [t.clientHeight >= t.scrollHeight, Math.round(t.getBoundingClientRect().height)])`;
    const [[fits, high]] = await page.run(heights);
    assert.ok(fits && high > 100, String(high));
    await page.run(`(() => { const t = document.querySelector('.activity textarea'); t.value = 'Short'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    assert.deepEqual((await page.run(heights))[0], [true, 46]);
    const on = await show('activities-on');
    assert.deepEqual(await on.run(`[...document.querySelectorAll('.activities :is(textarea, input)')].every((e) => e.readOnly)`), true);
    await on.run(press('Remove activity 1: Summer Island Tour')); await on.run(press('Add an activity'));
    assert.deepEqual(await on.run(`[document.querySelectorAll('.activity').length, document.querySelector('.activity-search')]`), [3, null]);
    for (const one of [page, on]) clean(one);
  });
  test('"Everyone else" always stays last in the titles', async () => {
    const page = await show('titles');
    assert.equal(await page.run(`document.querySelector('.rows > li:last-child .row-handle') === null`), true);
    assert.equal((await page.run(names)).length, 20);
    await page.run(`document.querySelector('.rows > li:nth-child(19) .row-handle').focus()`); await page.key('ArrowDown');
    assert.deepEqual((await page.run(names)).slice(-2), ['Medium-Haul Maestro', 'All-Rounder']);
    await page.run(press('Edit Explorer'));
    await page.run(press('Remove this rule'));
    assert.ok(!(await page.run(names)).includes('Explorer'));
    await page.run(press('Add a rule')); await page.run(press('Add Explorer'));
    assert.deepEqual((await page.run(names)).slice(-2), ['Explorer', 'All-Rounder']);
    await page.run(press('Edit All-Rounder'));
    assert.deepEqual(await page.run(`[...document.querySelectorAll('.is-open .row-detail button, .is-open .row-detail input')].length`), 1, 'it can only be renamed');
    await page.run(fill('Your own title', 'Captain Anything'));
    assert.equal((await page.run(names)).at(-1), 'Captain Anything');
    await page.until(`${inPreview}.replaceAll('- ', '-').includes('Captain Anything')`);
    clean(page);
  });
  for (const [device, size] of [['a mouse', WIDE], ['a finger', { width: 390, height: 844, mobile: true }]]) {
    test(`20 title rules can be dragged with ${device} to the other end of the list, and moved with the keyboard`, async () => {
      const page = await show('titles', { ...size, reducedMotion: false });
      const before = await page.run(names);
      const finger = (type, x, y) => page.cdp('Input.dispatchTouchEvent', { type: { mousePressed: 'touchStart', mouseMoved: 'touchMove', mouseReleased: 'touchEnd' }[type], touchPoints: type === 'mouseReleased' ? [] : [{ x, y }] });
      const point = size.mobile ? finger : page.mouse;
      await page.run(`document.querySelector('.rows .row-handle').scrollIntoView({ block: 'center' })`);
      const [x, y] = await page.run(`(() => { const r = document.querySelector('.rows .row-handle').getBoundingClientRect(); return [r.left + 22, r.top + 22]; })()`);
      await point('mousePressed', x, y);
      for (let i = 1; i <= 6; i++) await point('mouseMoved', x, y + ((size.height - 30 - y) * i) / 6);
      // At the edge, the page scrolls by itself. The last row stays where it is.
      await page.until(`document.querySelector('.rows > li:last-child').getBoundingClientRect().bottom < innerHeight - 30`, 15000);
      await point('mouseReleased', x, size.height - 30);
      const moved = [...before.slice(1, 19), 'Long-Haul Legend', 'All-Rounder'];
      assert.deepEqual(await page.run(names), moved);
      for (let i = 0; i < 18; i++) await page.key('ArrowUp');
      assert.deepEqual(await page.run(names), before, 'and back with the keys');
      assert.equal(await page.run(focused), 'Move Many long flights');
      await page.until(`[...document.querySelectorAll('.rows > li')].every((li) => li.getAnimations().length === 0)`);
      const box = await page.run(`(() => { const r = document.activeElement.getBoundingClientRect(); return [r.top, innerHeight - r.bottom]; })()`);
      // Browsers scroll to whole pixels, so a part of one can be missing.
      assert.ok(Math.min(...box) > -1, `the row in use stays visible: ${box}`);
      clean(page);
    });
  }
  test('the numbers of 20 rules have room beside the text, and 7 rules look as approved', async () => {
    for (const [width, height] of SIZES) {
      const gaps = async (state) => (await show(state, { width, height })).run(`[...document.querySelectorAll('.rows > li')].map((li) => { const r = document.createRange(); r.selectNodeContents(li.querySelector('.row-number')); return Math.round(li.querySelector('.row-text').getBoundingClientRect().left - r.getBoundingClientRect().right); })`);
      const all = await gaps('titles');
      assert.equal(all.length, 20);
      assert.ok(Math.min(...all) >= 6, `${width}: ${all}`);
      const few = await show('titles-seven', { width, height });
      assert.equal(await few.run(`document.querySelector('.row-number').getBoundingClientRect().width`), 24);
    }
  });
  test('an own list from before the new rules stays, and staff add what they want', async () => {
    const page = await show('titles-seven');
    const seven = ['Long-Haul Legend', 'Night Owl', 'Weekend Flyer', 'Explorer', 'Type Specialist', 'Short-Haul Hero', 'All-Rounder'];
    assert.deepEqual(await page.run(names), seven);
    const offered = `[...document.querySelectorAll('.missing-rules li')].map((e) => [e.querySelector('.missing-name').textContent, e.querySelector('button').textContent])`;
    const list = await page.run(offered);
    assert.equal(list.length, 13);
    assert.ok(list.every(([, label]) => label === 'Add'));
    await page.run(press('Add Streak Flyer'));
    assert.deepEqual(await page.run(names), [...seven.slice(0, 6), 'Streak Flyer', 'All-Rounder'], 'above All-Rounder');
    assert.equal((await page.run(offered)).length, 12);
    await page.run(press('Save'));
    await page.until(`${bar} === 'saved'`);
    clean(page);
  });
  test('every rule has a preview with its number or month, and limits that are checked', async () => {
    const page = await show('titles');
    const rules = await page.run(names);
    const texts = {};
    for (const name of rules) {
      await page.run(press(`Edit ${name}`));
      await page.until(`${preview} === 'Pilot title' && ${inPreview}.replaceAll('- ', '-').includes(${JSON.stringify(name)})`);
      texts[name] = await page.run(inPreview);
      assert.ok(!/[{}]|null|undefined|NaN/.test(texts[name]), texts[name]);
    }
    assert.match(texts['Streak Flyer'], /12 days in a row\./);
    assert.match(texts.Globetrotter, /6 times around the Earth\./);
    assert.match(texts['Fleet Hopper'], /7 types, one pilot\./);
    assert.match(texts['Frequent Flyer'], /164 flights\. The crew room/);
    assert.match(texts.Whirlwind, /(January|February|March|April|May|June|July|August|September|October|November|December) was all yours\./);
    assert.match(texts['Weekday Warrior'], /90% of your departures were on a weekday\./);
    // Landing rates are entered like in the field below the list.
    await page.run(press('Edit Feather Touch'));
    await page.run(fill('Softer than', '120'));
    assert.equal(await page.run(`[...document.querySelectorAll('input')].find((i) => i.labels[0]?.textContent.startsWith('Softer than')).value`), '−120');
    await page.run(fill('Softer than', '-9')); await page.run(press('Save'));
    assert.match(await page.run(message), /from −500 to −10/);
    await page.run(fill('Softer than', '150'));
    await page.run(press('Edit Medium-Haul Maestro'));
    await page.run(fill('Under', '90')); await page.run(press('Save'));
    assert.match(await page.run(message), /higher than 90/);
    await page.run(fill('From', '80'));
    assert.equal(await page.run(message), '', 'changing the other time solves it, too');
    await page.run(press('Save'));
    await page.until(`${bar} === 'saved'`);
    clean(page);
  });
  test('the preview of a title text shows the title it belongs to', async () => {
    const page = await show('texts');
    await page.run(fill('Search', 'title.streak.text'));
    await page.run(press('Edit title.streak.text'));
    await page.run(fill('One', '{count} day without a break')); await page.run(fill('Several', '{count} days without a break'));
    await page.until(`${preview} === 'Pilot title' && ${inPreview}.includes('Streak Flyer') && ${inPreview}.includes('12 days without a break')`);
    clean(page);
  });
  test('the landing limit is always negative, also when it is typed without a minus', async () => {
    const page = await show('titles');
    const input = `[...document.querySelectorAll('input')].find((i) => i.labels[0]?.textContent.startsWith('Only count landings')).value`;
    for (const typed of ['50', '-50', '−50', ' - 50 ']) {
      await page.run(fill('Only count landings', typed));
      assert.equal(await page.run(input), '−50', typed);
    }
    await page.run(press('Save'));
    await page.until(`${bar} === 'saved'`);
    for (const wrong of ['-501', '501', 'soft', '', '--5', '1.5']) {
      await page.run(fill('Only count landings', wrong));
      await page.run(press('Save'));
      assert.match(await page.run(message), /from −500 to 0/, wrong);
    }
    await page.run(fill('Only count landings', '0'));
    assert.equal(await page.run(input), '0');
    clean(page);
  });
  test('the preview shows the slide of the field in use, with unsaved changes', async () => {
    const page = await show('messages');
    await page.run(fill('Thank-you message', 'Danke! <b>Team</b>'));
    await page.until(`${preview} === 'Thank you' && ${inPreview}.includes('Danke! <b>Team</b>')`);
    await page.run(fill('Label', 'Our forum'));
    await page.until(`${preview} === 'Summary' && ${inPreview}.includes('Our forum')`);
    await page.run(press('Next slide'));
    assert.equal(await page.run(preview), 'Welcome', 'after the last slide comes the first');
    const phone = await show('messages', { width: 390, height: 844 });
    await tabTo(phone, 'Show the preview'); await phone.key('Enter');
    assert.match(await phone.run(text('.preview-page[open]')), /Live preview.*Thank you/s);
    await phone.key('Escape');
    assert.equal(await phone.run(focused), 'Show the preview');
    for (const one of [page, phone]) clean(one);
  });
  test('texts: own versions, plurals, and the way back to the standard text', async () => {
    const page = await show('texts');
    await page.run(fill('Search', 'hour in the air'));
    assert.equal(await page.run(text('.text-count')), '1 text found');
    await page.run(press('Edit flights.hours'));
    await page.run(fill('One', 'hour aloft'));
    await page.run(press('Save'));
    assert.match(await page.run(message), /Both forms are needed/);
    await page.run(fill('Several', 'hours aloft'));
    await page.until(`${preview} === 'Flights and hours' && ${inPreview}.includes('hours aloft')`);
    assert.equal(await page.run(`document.querySelector('.own-badge').hidden`), false);
    await page.run(press('Save'));
    await page.until(`${bar} === 'saved'`);
    await page.run(press('Use the standard text again'));
    assert.deepEqual(await page.run(`[document.querySelector('.own-badge').hidden, ${bar}]`), [true, 'dirty']);
    clean(page);
  });
  test('consent texts and protected settings need a setup code', async () => {
    const page = await show('texts');
    await page.run(fill('Search', 'consent.agree'));
    assert.match(await page.run(text('.text-list')), /Changing this needs a setup code/);
    await page.run(press('Change consent.agree'));
    await page.until(`${heading} === 'Protected settings' && document.activeElement.matches('textarea')`);
    await page.cdp('Input.insertText', { text: 'nonsense' }); await page.key('Enter');
    await page.until(`${message}.includes('This code isn’t right')`);
    await page.run(fill('Setup code', CODE)); await page.run(press('Continue'));
    await page.until(`${text('.ui-box')}.includes('open for 30 minutes')`);
    assert.match(await page.run(text('.c-top')), /in 30 minutes/, 'the session ends together with them');
    await page.run(fill('Redirect URI', 'https://example.com/other/'));
    assert.match(await page.run(message), /isn’t the address you opened/);
    await page.run(fill('Privacy policy link', 'example.com'));
    await page.run(press('Save'));
    assert.match(await page.run(message), /full address/);
    await page.run(press('Discard'));
    await page.run(press('Open in Texts'));
    await page.until(`${heading} === 'Texts'`);
    await page.run(press('Edit consent.agree'));
    await page.run(fill('Your version', 'I agree'));
    assert.equal(await page.run(bar), 'dirty');
    clean(page);
  });
  test('nothing that is part of the consent text can change while Debrief is on', async () => {
    const page = await show('slides-on');
    assert.match(await page.run(text('.ui-box')), /Turn Debrief off to change this/);
    await page.run(`document.querySelector('.rows .ui-toggle').click(); document.querySelector('.row-handle').focus()`);
    await page.key('ArrowDown'); await page.key('Enter');
    assert.deepEqual([(await page.run(names))[0], await page.run(bar), await page.run(`document.querySelector('.is-open') === null`)], ['Welcome', null, true]);
    const activity = await show('activities-on');
    assert.deepEqual(await activity.run(`[...document.querySelectorAll('.activity :is(input, textarea)')].map((i) => i.readOnly)`), [true, true, true]);
    await activity.run(press('Remove activity 1: Summer Island Tour'));
    assert.equal(await activity.run(`document.querySelectorAll('.activity').length`), 3);
    const file = await show('slides-file');
    assert.match(await file.run(text('.ui-box')), /custom\/config\.php/);
    await file.run(`document.querySelector('.rows .ui-toggle').click()`);
    assert.equal(await file.run(bar), null);
    for (const one of [page, activity, file]) clean(one);
  });
  test('HTML in the settings is shown as text', async () => {
    for (const state of ['overview', 'messages', 'texts', 'activities-error', 'slides', 'titles']) {
      const page = await show(state, WIDE, 'evil');
      await new Promise((resolve) => setTimeout(resolve, 150));
      assert.equal(await page.run('window.pwned ?? null'), null, state);
      clean(page);
    }
  });
  test('the bar for unsaved changes never covers what is in use', async () => {
    const page = await show('titles-open', { width: 390, height: 600 });
    for (let i = 0; i < 45; i++) {
      await page.key('Tab');
      const covered = await page.run(`(() => { const e = document.activeElement; const bar = document.querySelector('.save-bar'); if (!e.closest('.c-form')) return ''; return e.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 1 ? e.outerHTML.slice(0, 90) : ''; })()`);
      assert.equal(covered, '');
    }
    clean(page);
  });
});

describe('login', () => {
  test('log in, sign out, and the way in with the setup code', async () => {
    const page = await show('login');
    await tabTo(page, 'Log in with vAMSYS'); await page.key('Enter');
    await page.until(`${text('.c-top')}.includes('30 minutes')`);
    await page.run(press('Sign out'));
    await page.until(`${heading} === 'Staff console'`);
    await page.run(press('I can’t log in any more'));
    await page.run(fill('Setup code', CODE)); await page.run(press('Continue'));
    await page.until(`${text('.start-side p')} === 'Only the staff list is open.'`);
    assert.equal(await page.run(`document.querySelector('nav')`), null, 'nothing else can be reached');
    for (const id of [1001, 1008, 1015, 1022]) await page.run(press(`Remove ${id}`));
    assert.match(await page.run(message), /Without staff, nobody can turn Debrief on/);
    await page.run(fill('Add another pilot ID', '1030')); await page.run(press('Add'));
    await page.run(press('Save'));
    await page.until(`${heading} === 'Staff console' && document.querySelector('.is-login') !== null`);
    clean(page);
  });
});

describe('every state', () => {
  for (const size of SIZES) test(`fits ${size[0]} pixels, also with texts that are 30% longer`, () => checkEveryState('staff/', 80, size));
});
