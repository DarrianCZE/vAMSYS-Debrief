// What pilots see: closed, consent, queue, login, loading and the slides. Nothing is asked of any
// server before the pilot agrees, and the slides exist only in this page's memory.
import { ask, askLines, tell } from './api.js';
import { matchBrowser } from './browser-bar.js';
import { createContext } from './context.js';
import { pageData } from './dom.js';
import { forget, goToLogin, recall, remember, returnedLogin } from './login.js';
import { applyPalette } from './palette.js';
import { closedScreen, consentScreen, loadingScreen, messageScreen, turnScreen, waitingScreen } from './screens.js';
import { loadModules } from './slides.js';
import { createStory } from './story.js';

const data = pageData();
const app = document.getElementById('app');
const ctx = createContext({ ...data, va: { ...data.va, name: data.va.name || 'Debrief' } });
applyPalette(document.documentElement, ctx.colours);

let current = null;
let timer = 0;
let access = data; // consent text, login and button. A staff test gets its own
let test = null; // the ticket of a staff test
let held = null; // the place in the queue, while this page waits for it

/** @param ticket if this page holds a place in the queue */
function show(view, ticket = null) {
  held = ticket;
  clearTimeout(timer);
  current?.destroy?.();
  current = view;
  app.replaceChildren(view.element);
  matchBrowser();
  // Screen readers start at the new heading.
  const heading = view.element.querySelector('h1');
  heading?.setAttribute('tabindex', '-1');
  heading?.focus({ preventScroll: true });
  return view;
}
const again = { onAgain: () => start() };
// Trying again doesn't help with these.
const FINAL = ['no_pilot', 'banned', 'too_many', 'stopped'];
const message = (id, options = {}) => { forget(); return show(messageScreen(ctx, id, FINAL.includes(id) ? options : { ...again, ...options })); };
const closed = (phase = data.phase) => { forget(); return show(closedScreen(ctx, { landed: phase === 'after', opens: phase === 'before' ? data.opens : null })); };

function start() {
  if (!access.consent) return closed();
  return show(consentScreen(ctx, access.consent, { onDecline: () => message('refused'), onAgree: join }));
}

// --- Queue ----------------------------------------------------------------------------------------

// Otherwise a closed page would keep its place, or even a turn, while others wait. After a reload, the page asks again at once.
addEventListener('pagehide', () => { if (held) tell('api/queue.php', { action: 'away', ticket: held }); });

async function join() {
  const buttons = app.querySelectorAll('button');
  buttons.forEach((button) => { button.disabled = true; });
  let place;
  try {
    place = await ask('api/queue.php', { action: 'join', consent: access.consent.version, ...(test && { test }) });
  } catch {
    return message('error');
  }
  if (place.status === 'full') return message('busy');
  if (place.status === 'closed') return closed(place.phase);
  // The text has changed since this page was opened. The new one needs a new "yes".
  if (place.status === 'consent') return location.reload();
  const kept = { kind: 'pilot', ticket: place.ticket, consent: access.consent.version };
  // With room, nobody sees the queue.
  if (place.status === 'admitted') return goToLogin(access.login, kept);
  remember(kept);
  return wait(kept, place);
}

function wait(kept, first) {
  const leave = () => {
    ask('api/queue.php', { action: 'leave', ticket: kept.ticket }).catch(() => {});
    forget();
    start();
  };
  const view = show(waitingScreen(ctx, { onLeave: leave }), kept.ticket);
  const login = () => {
    held = null; // the place has to last until the pilot is back
    return goToLogin(access.login, kept);
  };
  const draw = (place) => {
    if (place.status === 'admitted') {
      return show(turnScreen(ctx, { seconds: place.seconds, onLogin: login, onExpired: () => message('expired') }), kept.ticket);
    }
    if (place.status === 'closed') return closed(place.phase);
    if (place.status !== 'waiting') return message('expired');
    view.offline(false);
    view.update(place.ahead, place.minutes);
    timer = setTimeout(check, place.next * 1000);
    return view;
  };
  const check = async () => {
    let place;
    try {
      place = await ask('api/queue.php', { action: 'check', ticket: kept.ticket });
    } catch {
      if (current !== view) return;
      view.offline(true);
      timer = setTimeout(check, 5000);
      return;
    }
    if (current === view) draw(place);
  };
  if (first) draw(first);
  else check();
}

// --- Loading and slides -----------------------------------------------------------------------------

async function load({ code, verifier, ticket, consent }) {
  const view = show(loadingScreen(ctx));
  view.update(0);
  let result = null;
  try {
    await askLines('api/visit.php', { code, verifier, ticket, consent, zone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? '' }, (line) => {
      if ('step' in line) view.update(line.step);
      else result = line;
    });
  } catch {
    return message('error');
  }
  if (result?.error === 'consent') return location.reload();
  if (!result?.story) return ['client', 'not_staff'].includes(result?.error) ? message('error') : message(result?.error ?? 'error');
  const { story } = result;
  if (story.slides.length === 0) return message('no_flights', { onAgain: null, firstName: story.first_name, button: access.button ?? null });
  const slides = await loadModules(story.slides, data.ownSlides ?? []);
  const player = createStory(slides, { ...ctx, firstName: story.first_name });
  show(player);
  return player.start(0);
}

// --- Where to begin ------------------------------------------------------------------------------------

async function begin() {
  const back = returnedLogin();
  if (back && ['staff', 'setup', 'check'].includes(back.kind)) return (await import('./returning.js')).finish(back, data);
  if (back?.kind === 'pilot') return back.refused ? message('refused') : load(back);
  if (back) return message('error');

  // "View my Debrief" in the console. The ticket is in the part of the address that is never sent.
  const wanted = /^#test=([0-9a-f]{48})$/.exec(location.hash)?.[1];
  if (wanted) {
    history.replaceState(null, '', location.pathname);
    try {
      access = await ask('api/queue.php', { action: 'test', test: wanted });
      test = wanted;
    } catch {
      return message('expired');
    }
    return start();
  }
  // Somebody who reloads the page keeps their place.
  const kept = recall();
  if (kept?.ticket && !kept.state && access.consent && kept.consent === access.consent.version) return wait(kept);
  forget();
  return start();
}
begin();
