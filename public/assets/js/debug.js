// The section "Debug tools": checks step by step whether vAMSYS still sends everything that Debrief
// needs, and ends with one answer. The checks themselves run on the server, see src/Check/.
import { h } from './dom.js';
import { box, button, createSaved, longDate, message, planeIcon, setUsable, symbol } from './ui.js';

const ISSUES = 'https://github.com/DarrianCZE/vAMSYS-Debrief/issues/new';
const ABOUT = 'vAMSYS can change its API at any time. This checks whether Debrief still gets everything it needs.';
const AIRLINE = 'Airports, aircraft, activities and totals of your airline, with the secret you saved for the download.';
const OWN = 'Loads only your own data: name, email address, profile, flights, bookings, badges, registrations, personal rosters and activity progress. Debrief looks at its form for a few seconds and stores nothing about you.';
const SAFE = 'The report has names and types of fields, and numbers of entries. It never has names, IDs, flights or secrets, so you can give it to others.';
const ON = 'Turn Debrief off first. The check needs up to 40 of the 100 requests that vAMSYS allows in a minute, and your pilots need them now.';
const SILENT = 'vAMSYS didn’t answer, or other tools of your airline are using it. Try again in a minute.';
const NAMES = {
  '/airports': 'Airports', '/fleet': 'Fleets', '/fleet/{fleet_id}/aircraft': 'Aircraft', '/statistics/airline': 'Totals of the airline', '/statistics/general': 'Number of pilots',
  '/activities': 'All activities', '/activities/events': 'Events', '/activities/focus-airports': 'Focus airports', '/activities/rosters': 'Rosters', '/activities/tours': 'Tours', '/activities/slotted-events': 'Slotted events',
  '/activities/community-goals': 'Community goals', '/activities/community-challenges': 'Community challenges', '/user': 'Name', '/profile': 'Pilot profile', '/pireps': 'Flights', '/bookings': 'Bookings', '/badges': 'Badges',
  '/activities/{id}/progress': 'Activity progress', '/activities/registrations': 'Registrations', '/rosters/personal': 'Personal rosters',
};
const MOST = 5;
const lists = (count) => `${count} ${count === 1 ? 'list' : 'lists'}`;
const finished = (answer) => ['fine', 'changed', 'problem'].includes(answer?.state);
const sentence = ([call, text]) => `${NAMES[call] ?? call}: ${text.replace(/"([^"]*)"/g, '“$1”').replace(/ \([a-z, ]+\)\.$/, '.')}`;
const field = ([call, text]) => `${call} ${text.match(/^"[^"]*"/)?.[0] ?? text}`;

/**
 * What both checks together mean.
 * @param parts the answers of the server: airline and own, each null if it was skipped
 */
export function conclude({ airline, own }) {
  const done = [airline, own].filter(finished);
  const all = (key) => done.flatMap((answer) => answer[key]);
  const problems = all('problems');
  // A field that is needed and gone is only one thing to say.
  const known = new Set(problems.map(field));
  const changes = all('changes').filter((change) => !known.has(field(change)));
  const since = done.map((answer) => answer.since).filter(Boolean).sort().at(-1) ?? null;
  const touched = new Set([...problems, ...changes].map(([call]) => call)).size;
  const rest = done.reduce((sum, answer) => sum + answer.lists, 0) - touched;
  const found = [...problems.map((one) => ['problem', sentence(one)]), ...changes.map((one) => ['note', sentence(one) + (problems.length && / is new \(/.test(one[1]) ? ' Debrief doesn’t need it.' : '')])];
  const rows = found.slice(0, MOST);
  if (found.length > MOST) rows.push([null, `And ${found.length - MOST} more in the report.`]);
  else if (rest > 0) rows.push(['fine', !since ? (touched ? `The other ${lists(rest)} ${rest === 1 ? 'is' : 'are'} fine.` : `${lists(rest)} checked`) : `${touched ? 'The other' : done.length === 2 ? 'All' : ''} ${lists(rest)} ${rest === 1 ? 'is' : 'are'} as before.`.trim()]);
  const skipped = !finished(airline) ? 'The airline data' : !finished(own) ? 'Your own data' : null;
  if (skipped) rows.push(['warning', `${skipped.replace('The airline', 'Airline')}: not checked`]);
  const state = problems.length ? 'problem' : changes.length ? 'changed' : 'fine';
  return { state, since, rows, skipped, report: done.map(({ report }) => report).join('\n\n') };
}

const ANSWERS = {
  problem: () => ['problem', 'Debrief doesn’t get everything it needs.', 'Copy the report and open an issue on GitHub, so that Debrief can be adapted.'],
  changed: () => ['note', 'Something is new, but Debrief gets everything it needs.', 'You don’t have to do anything. If you like, send the report, so that Debrief knows about it.'],
  fine: ({ since, skipped }) => ['fine', skipped === 'Your own data' ? 'The airline data is fine.' : skipped ? 'Your own data is fine.' : 'Debrief gets everything it needs.',
    skipped === 'Your own data' ? 'You skipped your own data, so flights and bookings weren’t checked.' : skipped ? 'You skipped the airline data, so airports, aircraft and activities weren’t checked.'
      : since ? `Nothing has changed since ${longDate(since)}.` : 'This was the first check. The next one also shows what has changed.'],
};

export const debugSection = {
  title: 'Debug tools', paths: [],
  /** @param back what came back from the login. state prepares one for the demo */
  build(api, { back = null, state = null }) {
    const element = h('div', { class: 'debug' });
    const { server } = api;
    const found = { airline: back?.airline ?? null, own: null };
    const place = (...content) => element.replaceChildren(...content.filter(Boolean));
    const focus = () => element.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
    const line = (...buttons) => h('div', { class: 'button-line' }, buttons);
    const small = (text) => h('p', { class: 'debug-small' }, text);
    const main = (label, onclick) => button(label, onclick, { look: 'main' });

    // --- The steps ------------------------------------------------------------------------------

    /** @param current 0 or 1, and content what stands below its name */
    function steps(current, ...content) {
      const airlineDone = finished(found.airline) ? `${lists(found.airline.lists)} checked` : 'Skipped';
      const names = [['Airline data', airlineDone], ['Your own data', 'With your own login, if you agree.'], ['Report', 'Says what has changed, and what you can do.']];
      const stop = (i) => (i < current ? (finished(found.airline) ? symbol('fine', 28) : h('span', { class: 'install-open' })) : i === current ? h('span', { class: 'install-plane' }, planeIcon(42, 180)) : h('span', { class: 'install-open' }));
      place(h('p', { class: 'section-text' }, ABOUT), api.on && box('locked', ON),
        h('ol', { class: 'debug-steps' }, names.map(([name, text], i) => h('li', { class: i < current ? 'is-done' : null, 'aria-current': i === current ? 'step' : null },
          h('span', { class: 'install-stop' }, stop(i)), h('div', null, h('h2', i === current ? { tabindex: '-1' } : null, name), i === current ? content : small(text))))));
    }
    const startAgain = () => { found.airline = found.own = null; start(); focus(); };
    function start() {
      const check = main('Start the check', checkAirline);
      setUsable(check, !api.on);
      if (!api.on && !api.hasSecret) return airlineStopped('no_secret');
      return steps(0, small(AIRLINE), line(check), api.apiChecked && small(`Last checked on ${longDate(api.apiChecked)}`));
    }
    async function checkAirline() {
      steps(0, message('waiting', 'Asking vAMSYS ...'));
      focus();
      const answer = await server.checkAirline();
      if (!element.isConnected) return;
      if (!finished(answer)) airlineStopped(answer.state);
      else {
        found.airline = answer;
        api.rememberCheck(api.today);
        // After a result with only the own data, this completes it.
        if (found.own) showAnswer();
        else askOwn();
      }
      focus();
    }
    function airlineStopped(why) {
      const skip = button('Skip', () => { found.airline = null; if (found.own) showAnswer(); else askOwn(); focus(); });
      const again = (look) => button('Try again', checkAirline, { look });
      const overview = main('Go to the overview', () => api.go('overview', { at: 'airline' }));
      if (why === 'on') return steps(0, message('problem', ON), line(again('main')));
      if (why === 'no_secret') return steps(0, message('warning', 'There is no saved secret for the download. Enter one under “Airline data” on the overview, or skip this step.'), line(skip, overview));
      if (why === 'refused') return steps(0, message('problem', 'vAMSYS refused the client ID or the secret. Enter a new secret under “Airline data” on the overview.'), line(skip, again('line'), overview));
      return steps(0, message('warning', SILENT), line(skip, again('main')));
    }
    /** @param problem why the last try didn't work */
    function askOwn(problem = null) {
      const login = main('Agree and log in', async () => {
        setUsable(login, false);
        const answer = await server.loginForCheck(found.airline);
        if (!element.isConnected) return;
        if (answer.state === 'on') askOwn(ON);
        else if (finished(answer)) { found.own = answer; showAnswer(); } // only in the demo: nobody leaves the page there
        else askOwn(SILENT);
        focus();
      });
      steps(1, small(OWN), problem && message('warning', problem), line(button('Skip', () => { if (found.airline) { showAnswer(); focus(); } else startAgain(); }), login));
    }
    async function checkOwn() {
      if (back.refused) return askOwn('vAMSYS didn’t confirm your login. Try again, or skip this step.');
      steps(1, message('waiting', 'Looking at the form of your data ...'));
      const answer = await server.checkOwn(back);
      if (!element.isConnected) return undefined;
      if (finished(answer)) {
        found.own = answer;
        api.rememberCheck(api.today);
        showAnswer();
      } else askOwn(answer.state === 'on' ? ON : answer.state === 'refused' ? 'vAMSYS didn’t confirm your login. Try again, or skip this step.' : SILENT);
      return focus();
    }

    // --- The answer ------------------------------------------------------------------------------

    function showAnswer(open = false) {
      const answer = conclude(found);
      const [icon, heading, text] = ANSWERS[answer.state](answer);
      const report = h('div', { class: 'scroll-box debug-report', role: 'region', 'aria-label': 'Report', tabindex: '0' }, answer.report);
      const host = h('section', { hidden: !open }, h('h3', null, 'Report'), report);
      const showReport = (shown) => {
        host.hidden = !shown;
        show.textContent = shown ? 'Hide the report' : 'Show the report';
        show.setAttribute('aria-expanded', String(shown));
      };
      const show = button('Show the report', () => showReport(host.hidden), { 'aria-expanded': 'false' });
      const copy = main('Copy the report', async () => {
        try {
          await navigator.clipboard.writeText(answer.report);
          copied.show();
        } catch {
          // Some browsers don't allow it. Then the text is selected, ready to be copied by hand.
          showReport(true);
          getSelection().selectAllChildren(report);
          report.focus();
        }
      });
      const copied = createSaved(copy, 'Copied', 'Copied.');
      const rest = [show, button('Check again', startAgain)];
      const complete = answer.skipped && answer.state === 'fine' && (answer.skipped === 'Your own data' ? main('Check your own data', () => { askOwn(); focus(); }) : main('Check the airline data', () => { start(); focus(); }));
      const github = h('a', { class: 'ui-button is-line', href: ISSUES, target: '_blank', rel: 'noopener noreferrer' }, 'Open GitHub');
      showReport(open);
      place(h('div', { class: 'debug-answer' }, symbol(icon, 64), h('h2', { tabindex: '-1' }, heading), h('p', { class: 'section-text' }, text)),
        h('ul', { class: 'debug-found' }, answer.rows.map(([kind, words]) => h('li', null, kind ? h('div', { class: 'message-line' }, symbol(kind), h('span', null, words)) : h('span', { class: 'debug-more' }, words)))),
        line(...(answer.state === 'fine' ? [complete, ...rest] : [copy, github, ...rest]).filter(Boolean)), copied.live,
        answer.state !== 'fine' && h('p', { class: 'debug-small' }, SAFE), host);
    }

    if (back) queueMicrotask(checkOwn);
    start();
    if (state) ({ running: () => steps(0, message('waiting', 'Asking vAMSYS ...')), looking: () => steps(1, message('waiting', 'Looking at the form of your data ...')), stopped: (why) => airlineStopped(why), own: askOwn, answer: showAnswer })[state.show](...(Object.assign(found, state.found), state.with ?? []));
    return { element };
  },
};
