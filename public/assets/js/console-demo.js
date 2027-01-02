// The staff console with a made-up server. Nothing is sent or saved.
import { createConsole } from './console.js';
import { demoPanel } from './demo-panel.js';
import { pageData } from './dom.js';
import { PRIVATE_FILES } from './setup-parts.js';
import { loadModules } from './slides.js';

const given = pageData();
const story = { ...given.story, slides: await loadModules(given.story.slides) };
const wait = (ms = 700) => new Promise((resolve) => setTimeout(resolve, ms));
const CODE = 'T4HN8WQE6MKAR2ZC7PDX9GVL3SUB5FYJ';
const HALF_HOUR = 30 * 60000;
/** A made-up airline with 300 activities: ID, kind, name, first and last day, each of them may be missing. */
const ACTIVITIES = [
  [101, 'tour', 'Summer Island Tour', '06-01', '08-31'], [118, 'event', 'Night Mail Week', '03-02', '03-08'], [124, 'focus_airport', 'Hub Festival', '09-12', '09-12'], [131, 'curated_roster', 'Coast to Coast', '04-01', '04-30'], [140, 'tour', 'Island Airfields', null, '01-31'],
  [142, 'community_challenge', 'Cargo Sprint', '05-04', '05-10'], [155, 'community_goal', 'One Million Miles Together', '01-01', '12-31'], [160, 'roster', 'Polar Route Month', '02-01', '02-28'], [171, 'slotted_event', 'Regional Weekend', '10-17', '10-18'], [180, 'event', 'Winter Warm-up', '12-01', null],
  [182, 'event', 'Lantern Night', '11-11', '11-11'], [185, 'tour', 'Lake District Hopper', '07-01', '08-15'],
  ...Array.from({ length: 288 }, (_, i) => [301 + i, 'event', `Practice Evening ${i + 1}`, `0${1 + (i % 2)}-${String(1 + (i % 27)).padStart(2, '0')}`, `0${1 + (i % 2)}-${String(1 + (i % 27)).padStart(2, '0')}`]),
];
const SAME = [[201, 'event', 'Night Mail Week', '11-02', '11-08'], [202, 'event', 'Night Mail Week', '08-03', '08-09'], [203, 'event', 'Night Mail Week', '05-04', '05-10'], [118, 'event', 'Night Mail Week', '03-02', '03-08'], [119, 'event', 'Night Mail Week', '03-02', '03-08']];
const LONG = 'The Northern Lights Challenge 2026: twelve legs across the frozen north, presented by the Example Virtual Nordic Hub and friends';
const WORD = 'Northatlanticfloatplaneenthusiastsanniversaryflight';
const LONG_ONES = [[401, 'tour', LONG, '01-01', '12-31'], [402, 'community_challenge', WORD, `${given.year - 1}-12-15`, '01-31']];
const time = (day, at) => day && `${day.length > 5 ? day : `${given.year}-${day}`}T${at}+00:00`;
const activityList = (from) => from.map(([id, kind, name, start, end]) => ({ id, kind, name, start: time(start, '00:00:00'), end: time(end, '23:59:59') }));
const activities = (count) => ACTIVITIES.slice(0, count).map(([id, , name]) => ({ id, name }));
/** A state of the section "Activities": the chosen ones, and the list to choose from. */
const choosing = (chosen, options = {}, list = ACTIVITIES, change = null) => section('activities', options, (d) => { d.settings.activities = chosen; d.activityList = list && activityList(list); change?.(d); });
const NIGHT = { id: 118, name: 'Night Mail Week' };
const FOUNDERS = { id: 987, name: 'Founders Flight' };
const THANKS = { message: `Thank you for flying with us! Your flights made ${given.year} our best year yet.`, signed: 'The Example Virtual team' };
const OWN = { 'welcome.text': 'Ready for your {year} logbook at {va_name}?' };
const sample = ['welcome.hello', 'welcome.text', 'welcome.text.no_name', 'consent.agree', 'flights.hours', 'distance.heading'];

const NOTES = `## New

- Pilots can save the map of the year as a picture of its own.
- Staff can search the texts.
- The thank-you slide shows longer messages in a smaller size, so nothing is cut off.

## Better

- The queue starts faster when many pilots arrive at once.
- Airport names with more than two lines end with an ellipsis.

## Fixed

- The busiest month was wrong for pilots with flights around midnight.
- The switch showed the wrong state after signing in again.
- Saved pictures had a thin white line on some phones.

## Privacy changes

- None.`;
const SHORT_NOTES = 'The map of the year loads faster, and long airport names no longer overlap.';
const WARNINGS = {
  privacy: 'Add that Debrief also loads your pilots’ badges. Publish the new text before you turn Debrief on.',
  manual: 'Download the airport and aircraft names again. The new map needs their positions.',
};
const FILES = ['index.php', 'assets/css/base.css', 'assets/css/console.css', 'assets/js/story.js', 'assets/js/shapes.js', 'my-notes.txt', 'old-logo.png', 'assets/slides/welcome.js',
  ...Array.from({ length: 12 }, (_, i) => `backup/file-${String(i + 1).padStart(2, '0')}.php`)].map((file) => `public/${file}`);
const AT_14 = { day: given.today, time: '14:05' };
const upToDate = (installed) => ({ installed, state: 'current', checked: AT_14, latest: null, back: null });
const newer = (more = {}) => ({ ...upToDate('1.2.3'), state: 'new', latest: { version: '1.3.0', notes: SHORT_NOTES, ...more } });
const withdrawn = () => ({ ...upToDate('1.3.0'), state: 'withdrawn', back: { version: '1.2.4', notes: 'Fixes a security problem in the staff login.' } });

function createServer(d) {
  let ends = Date.now() + 28 * 60000;
  let protectedUntil = 0;
  return {
    opened: 'https://debrief.example.com/',
    testAddress: '../?demo#screen=flow',
    sessionEnds: () => ends,
    protectedOpen: () => protectedUntil > Date.now(),
    openProtected() { protectedUntil = ends = Date.now() + HALF_HOUR; },
    async checkCode(code) {
      await wait();
      if (code !== CODE) return { error: 'wrong' };
      this.openProtected();
      return {};
    },
    async turn(on) {
      await wait(d.standStill ? 15000 : on ? 1500 : 200);
      if (!on) return {};
      if (d.va.name.trim() === '') return { problem: 'Enter the VA name first. The consent text needs it.' };
      return d.security === 'failed' ? { problem: PRIVATE_FILES } : {};
    },
    async save() { await wait(); return true; },
    async saveDates() { await wait(200); },
    async saveLook(look) { await wait(200); delete look.files; },
    async securityCheck() { await wait(1200); return 'fine'; },
    async testSecret() { await wait(); return 'fine'; },
    async saveSecret() { return d.today; },
    async removeSecret() {},
    async download(onProgress) {
      for (let fleet = 0; fleet <= 30; fleet += 3) {
        onProgress(fleet, 30);
        await wait(150);
      }
      return { state: 'done', airports: 214, aircraft: 63, downloaded: d.today, progress: null };
    },
    async checkAirline() { await wait(1500); return CHECK.airline; },
    async loginForCheck() { await wait(1500); return CHECK.own; },
    async login() { await wait(900); ends = Date.now() + HALF_HOUR; return {}; },
    async signOut() {},
    async checkVersion() { await wait(1200); return ['failed', 'checking'].includes(d.version.state) ? upToDate(d.version.installed) : { checked: AT_14 }; },
    /** In the prepared state "installing", it stands still for a while, to look at it. */
    async install(version, onStep, interrupted) {
      const from = interrupted?.step ?? 0;
      for (let step = from; step < 5; step++) {
        onStep(step);
        await wait(step === from && d.standStill ? 15000 : 1400);
      }
      return { result: 'installed', version: upToDate(version) };
    },
    async undoInstall() { await wait(); return { result: 'undone' }; },
    downloadZip() {}, // there is no such version
  };
}

/** A state of the "Version" row, and a dialog to open. */
const version = (values, dialog = null, change = null) => overview((d) => { d.version = structuredClone(values); change?.(d); }, { dialog });
const first = (v, d) => v.askFirst(d.version.latest);
const back = (v, d) => v.askFirst(d.version.back, true);
const INCOMPLETE = 'The download was incomplete.';
const result = (name, more = {}) => (v) => v.showResult({ result: name, ...more }, { version: '1.3.0' });
const overview = (change, options = {}) => (c, d) => { change?.(d); c.showOverview(options); };
const section = (id, options = {}, change = null) => (c, d, server) => { change?.(d, server); c.showSection(id, options); };
const airline = (change, options) => overview((d) => change(d.airline, d.secret), options);
const noSecret = (d) => { d.secret.saved = null; };

/** Answers of the check of the vAMSYS API, as the server gives them. */
const HEAD = (part) => `DEBRIEF: CHECK OF THE VAMSYS API\nDebrief 1.2.3, PHP 8.4, ${given.today}\n${part}\n`;
const checked = (part, count, more = {}) => {
  const answer = { state: 'fine', problems: [], changes: [], lists: count, since: `${given.year + 1}-01-03`, ...more };
  const list = (entries, none) => (entries.length ? entries.map(([call, text]) => `- GET ${call}: ${text}`).join('\n') : none);
  return { ...answer, state: answer.problems.length ? 'problem' : answer.changes.length ? 'changed' : 'fine',
    report: `${HEAD(part)}\nPROBLEMS\n${list(answer.problems, 'Everything Debrief needs is there.')}\n\nCHANGES\n${list(answer.changes, 'Nothing has changed.')}\n\nFACTS\nActivities: 64, of these in ${given.year}: 41\n   Event: 28, in ${given.year}: 19, without a picture: 2\n\nFIELDS: how many entries have which type\nGET /airports: 100 entries\n   icao: text 100\n   iata: null 12, text 88` };
};
const airlineChecked = (more) => checked('Operations API', 12, more);
const ownChecked = (more) => checked('Pilot API, with the login of a staff member', 8, more);
const WINGSPAN = ['/fleet', '"wingspan" is new (int).'];
const NETWORK = ['/pireps', '"network" is missing in 3 of 100 entries.'];
const CHECK = { airline: airlineChecked({ changes: [WINGSPAN] }), own: ownChecked({ problems: [NETWORK] }) };
const MANY = { airline: airlineChecked({ problems: [['/airports', 'HTTP 500'], ['/activities/community-challenges', '"registration_requirements_for_participating_teams" is missing in 1234 of 1234 entries.'], ['/statistics/airline', '"pireps.averageLandingRate" is missing.']] }),
  own: ownChecked({ problems: [['/pireps', '"departure_time" is now text, and Debrief needs time or null.'], ['/bookings', 'no JSON, or without "data"'], ...['id', 'name', 'type', 'start', 'end', 'image', 'status'].map((name) => ['/badges', `"${name}" is missing.`])] }) };
const debug = (state, change = null) => section('debug', { state }, (d) => { d.apiChecked = `${d.year + 1}-01-03`; change?.(d); });
const answer = (found) => debug({ show: 'answer', found });

/** Every prepared state: a label and how to get there. */
const STATES = {
  overview: ['Overview', overview()],
  on: ['Overview: Debrief is on, 4 pilots waiting', overview((d) => { d.on = true; d.waiting = 4; })],
  'turning-on': ['Overview: turning Debrief on (waits 15 seconds)', (c, d) => { d.standStill = true; c.showOverview(); document.querySelector('.c-switch').click(); }],
  'on-before': ['Overview: on, before the opening date', overview((d) => { d.on = true; d.today = `${d.year + 1}-01-03`; })],
  'on-after': ['Overview: on, after the closing date', overview((d) => { d.on = true; d.today = `${d.year + 1}-02-02`; })],
  'no-name': ['Overview: no VA name yet', overview((d) => { d.va.name = ''; })],
  'security-running': ['Security check: running', overview((d) => { d.security = 'running'; })],
  'security-failed': ['Security check: failed', overview((d) => { d.security = 'failed'; })],
  'data-none': ['Airline data: not downloaded yet', airline((a) => { a.downloaded = null; })],
  'data-no-secret': ['Airline data: no secret', airline((a, s) => { a.downloaded = null; s.saved = null; })],
  'data-adding': ['Airline data: entering a secret', airline((a, s) => { s.saved = null; }, { adding: true })],
  'data-adding-wrong': ['Airline data: new secret refused', airline((a, s) => { s.saved = null; }, { adding: true, test: 'refused' })],
  'data-running': ['Airline data: running', airline((a) => { Object.assign(a, { state: 'running', progress: [12, 30] }); })],
  'data-stopped': ['Airline data: interrupted', airline((a) => { a.state = 'stopped'; })],
  'data-refused': ['Airline data: secret refused', airline((a) => { a.state = 'refused'; })],
  'data-silent': ['Airline data: no answer', airline((a) => { a.state = 'silent'; })],
  'data-positions': ['Airline data: positions missing', airline((a) => { a.state = 'positions'; })],
  'data-done': ['Airline data: after a download', airline((a) => { Object.assign(a, { state: 'done', downloaded: given.today }); })],
  'data-revoke': ['Airline data: secret removed', airline((a, s) => { Object.assign(a, { revoke: true, downloaded: given.today }); s.saved = null; })],
  'version-checking': ['Version: checking', version({ ...upToDate('1.2.3'), state: 'checking' })],
  'version-new': ['Version: a new one, try the whole update', version(newer())],
  'version-security': ['Version: a security fix', version({ ...newer({ security: true }), latest: { version: '1.2.4', security: true, notes: 'Fixes a security problem in the staff login.' } })],
  'version-withdrawn': ['Version: withdrawn', version(withdrawn())],
  'version-withdrawn-on': ['Version: withdrawn, while Debrief is on', version(withdrawn(), null, (d) => { d.on = true; })],
  'version-withdrawn-fixed': ['Version: withdrawn, and a newer one is there', version({ ...withdrawn(), latest: { version: '1.3.1', notes: SHORT_NOTES } })],
  'version-withdrawn-none': ['Version: withdrawn, and nothing safe is left', version({ ...withdrawn(), back: null })],
  'version-withdrawn-slides': ['Version: withdrawn, in a section', section('slides', {}, (d) => { d.version = withdrawn(); })],
  'version-failed': ['Version: couldn’t check', version({ ...upToDate('1.2.3'), state: 'failed' })],
  'version-off': ['Version: updates switched off', version({ ...upToDate('1.2.3'), state: 'off' })],
  'version-dev': ['Version: development copy', version({ ...upToDate('1.2.3'), state: 'dev' })],
  'update-warnings': ['Update: two warnings', version(newer(WARNINGS), first)],
  'update-several': ['Update: three versions at once', version(newer({
    notes: `## Version 1.3.0\n\n${SHORT_NOTES}\n\n## Version 1.2.5\n\n- The map of the year shows airports that are close together.\n- Security fixes: One in the staff login.\n\n## Version 1.2.4\n\n- New pilot titles.`,
    security: true, privacy: `Version 1.2.4: ${WARNINGS.privacy}`, manual: `Version 1.2.4: ${WARNINGS.manual}\nVersion 1.3.0: Switch the new slide on, if you want to use it.` }), first)],
  'update-long': ['Update: very long notes', version(newer({ notes: NOTES }), first)],
  'update-on': ['Update: while Debrief is on', version(newer(), first, (d) => { d.on = true; })],
  'update-php': ['Update: PHP is too old', version(newer({ php: { needs: '8.4', has: '8.3' } }), first)],
  'update-back': ['Update: going back', version(withdrawn(), back)],
  'update-back-on': ['Update: going back, while Debrief is on', version(withdrawn(), back, (d) => { d.on = true; })],
  'update-installing': ['Update: installing (waits 15 seconds)', version(newer(), (v) => v.install({ version: '1.3.0' }, { step: 3 }), (d) => { d.standStill = true; })],
  'update-installed': ['Update: installed', version(upToDate('1.3.0'), result('installed'))],
  'update-file': ['Update: one file left alone', version(upToDate('1.3.0'), result('files', { files: FILES.slice(0, 1) }))],
  'update-files': ['Update: 20 files left alone', version(upToDate('1.3.0'), result('files', { files: FILES }))],
  'update-undone': ['Update: didn’t work', version(newer(), result('undone', { reason: INCOMPLETE }))],
  'update-fake': ['Update: not genuine', version(newer(), result('fake'))],
  'update-interrupted': ['Update: interrupted', version(newer(), result('interrupted', { step: 3 }))],
  'update-readonly': ['Update: the server doesn’t allow it', version(newer(), result('readonly'))],
  'update-by-hand': ['Update: by hand', version(newer(), result('hand'))],
  slides: ['Slides', section('slides')],
  'slides-move': ['Slides: one being moved', section('slides', { open: 'distance', dirty: true })],
  'slides-preview': ['Slides: preview as a page (phone)', section('slides', { preview: true })],
  'slides-on': ['Slides: while Debrief is on', section('slides', {}, (d) => { d.on = true; })],
  'slides-none': ['Slides: none chosen', section('slides', { edit: (draft) => { draft.slides = []; } })],
  'slides-file': ['Slides: set in config.php', section('slides', {}, (d) => { d.inFile = ['slides']; })],
  activities: ['Activities: three', choosing(activities(3), { dirty: true })],
  'activities-none': ['Activities: none', choosing([])],
  'activities-search': ['Activities: choosing from 300, three already added', choosing(activities(3), { dirty: true, search: '' })],
  'activities-search-none': ['Activities: choosing from 300, none added yet', choosing([], { search: '' })],
  'activities-one': ['Activities: one result', choosing([NIGHT], { dirty: true, search: 'island' }, ACTIVITIES.filter(([id]) => id !== 140))],
  'activities-nothing': ['Activities: nothing found', choosing(activities(1), { dirty: true, search: 'helicopter' })],
  'activities-same': ['Activities: the same name', choosing([NIGHT], { dirty: true, search: 'night mail' }, SAME)],
  'activities-list-empty': ['Activities: airline data without any activity', choosing([], { search: '' }, [])],
  'activities-list-one': ['Activities: airline data with one activity', choosing([], { search: '' }, ACTIVITIES.slice(0, 1))],
  'activities-list-ten': ['Activities: airline data with ten activities', choosing([], { search: '' }, ACTIVITIES.slice(0, 10))],
  'activities-long': ['Activities: very long names', choosing([{ id: 401, name: LONG }, { id: 402, name: WORD }], { dirty: true }, LONG_ONES)],
  'activities-long-search': ['Activities: very long names in the list', choosing([{ id: 401, name: LONG }], { dirty: true, search: 'north' }, LONG_ONES)],
  'activities-eight': ['Activities: eight, so two more fit', choosing(activities(8))],
  'activities-nine': ['Activities: nine, so one more fits', choosing(activities(9))],
  'activities-no-data-one': ['Activities: no airline data, one chosen', choosing(activities(1), { dirty: true }, null)],
  'activities-no-data': ['Activities: no airline data', choosing(activities(2), { dirty: true }, null)],
  'activities-unknown': ['Activities: an ID that isn’t in the airline data', choosing([activities(1)[0], FOUNDERS, NIGHT], { dirty: true })],
  'activities-error': ['Activities: ID missing', choosing([], { check: true, edit: (draft) => { draft.activities = [activities(1)[0], { id: null, name: 'Founders Flight' }]; } })],
  'activities-ten': ['Activities: ten', choosing(activities(10), { dirty: true })],
  'activities-on': ['Activities: while Debrief is on', choosing(activities(3), {}, ACTIVITIES, (d) => { d.on = true; })],
  'activities-on-unknown': ['Activities: while Debrief is on, with an unknown ID', choosing([activities(1)[0], NIGHT, FOUNDERS], {}, ACTIVITIES, (d) => { d.on = true; })],
  titles: ['Titles and landing', section('titles')],
  'titles-open': ['Titles and landing: one rule open', section('titles', { open: 'long_haul', dirty: true }, (d) => { const t = d.settings.titles; [t[0], t[1]] = [t[1], t[0]]; })],
  'titles-removed': ['Titles and landing: a rule was removed', section('titles', { missing: true, edit: (draft) => { draft.titles = draft.titles.filter(({ rule }) => rule !== 'explorer'); } })],
  'titles-seven': ['Titles and landing: an own list, from before the newer rules', section('titles', { missing: true }, (d) => { const own = ['long_haul', 'night', 'weekend', 'explorer', 'specialist', 'short_haul', 'all_rounder']; d.settings.titles = own.map((id) => d.settings.titles.find(({ rule }) => rule === id)); })],
  'titles-three': ['Titles and landing: a rule with three numbers', section('titles', { open: 'soft_landing' })],
  'titles-times': ['Titles and landing: two times that don’t fit', section('titles', { check: true, edit: (draft) => { draft.titles.find(({ rule }) => rule === 'medium_haul').minutes = 400; } })],
  'titles-error': ['Titles and landing: wrong limits', section('titles', { check: true, edit: (draft) => { draft.titles.find(({ rule }) => rule === 'short_haul').percent = 120; draft['stats.landing_above_fpm'] = 'soft'; } })],
  messages: ['Messages to pilots', section('messages', { dirty: true }, (d) => { d.settings.thanks = THANKS; })],
  'messages-no-button': ['Messages to pilots: without a button', section('messages', { dirty: true }, (d) => { d.settings.thanks = THANKS; d.settings.button = { label: '', url: '' }; })],
  'messages-error': ['Messages to pilots: wrong link', section('messages', { check: true, edit: (draft) => { draft.button = { label: '', url: 'example.com' }; } })],
  texts: ['Texts', section('texts')],
  'texts-open': ['Texts: one open', section('texts', { open: 'welcome.text', limit: sample, dirty: true }, (d) => { d.settings.texts = { ...OWN }; })],
  'texts-plural': ['Texts: one with a plural', section('texts', { open: 'flights.hours', search: 'flights.', edit: (draft) => { draft.texts = { 'flights.hours': { one: 'hour above the clouds', other: '' } }; }, check: true })],
  'texts-search': ['Texts: searching', section('texts', { open: 'welcome.text', search: 'welcome', dirty: true }, (d) => { d.settings.texts = { ...OWN }; })],
  'texts-none': ['Texts: nothing found', section('texts', { search: 'helicopter' })],
  language: ['Language and units', section('language', { dirty: true })],
  'language-file': ['Language and units: two fields in config.php', section('language', {}, (d) => { d.inFile = ['va.timezone', 'app.title']; d.settings.va.timezone = 'Europe/Prague'; })],
  more: ['More', section('more')],
  'more-changed': ['More: unsaved changes', section('more', { dirty: true })],
  'more-saving': ['More: saving', section('more', { dirty: true, bar: 'saving' })],
  'more-saved': ['More: saved', section('more', { bar: 'saved' })],
  'more-failed': ['More: saving failed', section('more', { dirty: true, bar: 'failed' })],
  'more-error': ['More: wrong number', section('more', { check: true, edit: (draft) => { draft['queue.max_waiting'] = 900; } })],
  protected: ['Protected settings', section('protected')],
  'protected-code': ['Protected settings: entering the code', section('protected', { code: true })],
  'protected-wrong': ['Protected settings: wrong code', section('protected', { code: true, error: 'wrong' })],
  'protected-open': ['Protected settings: open', section('protected', { dirty: true }, (d, server) => server.openProtected())],
  debug: ['Debug tools: before the check, try all of it', debug(null)],
  'debug-first': ['Debug tools: never checked before', section('debug')],
  'debug-running': ['Debug tools: step 1 is running', debug({ show: 'running' })],
  'debug-own': ['Debug tools: your own login', debug({ show: 'own', found: { airline: CHECK.airline } })],
  'debug-own-alone': ['Debug tools: your own login, after skipping step 1', debug({ show: 'own' })],
  'debug-looking': ['Debug tools: back from the login', debug({ show: 'looking', found: { airline: CHECK.airline } })],
  'debug-no-secret': ['Debug tools: no secret is saved', debug(null, noSecret)],
  'debug-refused': ['Debug tools: the secret is refused', debug({ show: 'stopped', with: ['refused'] })],
  'debug-silent': ['Debug tools: no answer', debug({ show: 'stopped', with: ['silent'] })],
  'debug-login-failed': ['Debug tools: the login didn’t work', debug({ show: 'own', found: { airline: CHECK.airline }, with: ['vAMSYS didn’t confirm your login. Try again, or skip this step.'] })],
  'debug-on': ['Debug tools: while Debrief is on', debug(null, (d) => { d.on = true; })],
  'debug-fine': ['Debug tools: everything is fine', answer({ airline: airlineChecked(), own: ownChecked() })],
  'debug-fine-first': ['Debug tools: the first check', answer({ airline: airlineChecked({ since: null }), own: ownChecked({ since: null }) })],
  'debug-changed': ['Debug tools: only changes', answer({ airline: CHECK.airline, own: ownChecked({ changes: [['/activities/{id}/progress', '"status" has a new value: finished']] }) })],
  'debug-problem': ['Debug tools: something is missing', answer(CHECK)],
  'debug-report': ['Debug tools: the report is open', debug({ show: 'answer', found: CHECK, with: [true] })],
  'debug-many': ['Debug tools: many problems', answer(MANY)],
  'debug-skipped': ['Debug tools: your own data skipped', answer({ airline: airlineChecked() })],
  'debug-skipped-airline': ['Debug tools: the airline data skipped', answer({ own: ownChecked() })],
  login: ['Login', (c) => c.showLogin()],
  'login-refused': ['Login: not on the list', (c) => c.showLogin('refused', { id: 1001 })],
  'login-ended': ['Login: session ended', (c) => c.showLogin('ended')],
  'login-busy': ['Login: too many logins', (c) => c.showLogin('busy')],
  recover: ['Can’t log in: the code', (c) => c.showRecover()],
  'recover-list': ['Can’t log in: the staff list', (c, d) => { d.settings.staff = [1001, 1008]; c.showRecover({ list: true, dirty: true }); }],
};

let current = null;
demoPanel(Object.fromEntries(Object.entries(STATES).map(([id, [label]]) => [id, label])),
  'Everything is made up. Nothing is saved, so please don’t enter a real secret. The code T4HN-8WQE-6MKA-R2ZC-7PDX-9GVL-3SUB-5FYJ works.',
  (id, [primary, secondary]) => {
    const d = { ...structuredClone(given), version: upToDate('1.2.3'), story, va: { name: given.va, primary, secondary, logos: {} } };
    const server = createServer(d);
    // A new one for every state, so that nothing is left from the last one.
    current?.stop();
    current = createConsole(document.getElementById('app'), { server, data: d });
    STATES[id][1](current, d, server);
  },
  [['Slides and screens', '../?demo'], ['Setup page', '../setup/?demo']]);
