// Demo mode: made-up pilots, colour pairs and every screen, without vAMSYS.
import { matchBrowser } from './browser-bar.js';
import { createContext } from './context.js';
import { h, pageData } from './dom.js';
import { applyPalette } from './palette.js';
import { closedScreen, consentScreen, loadingScreen, messageScreen, turnScreen, waitingScreen } from './screens.js';
import { loadModules } from './slides.js';
import { createStory } from './story.js';

const data = pageData();
const app = document.getElementById('app');

const PAIRS = [
  ['Example Virtual', '#00594f', '#ffc72c'],
  ['Violet Air', '#5b1a6e', '#7fe0b0'],
  ['Red Kite Virtual', '#b8172f', '#c9d5de'],
  ['Skylark', '#a8dcf2', '#1b2940'],
  ['Two dark colours', '#1f2a5c', '#4a1d3f'],
  ['Two pale colours', '#ffe9a8', '#cdeccf'],
  ['Nearly the same', '#e2602c', '#e5662f'],
  ['Neutral, before a VA sets colours', data.va.primary, data.va.secondary],
];
const MESSAGES = ['busy', 'refused', 'no_pilot', 'banned', 'expired', 'stopped', 'too_many', 'error', 'no_flights'];
const SCREENS = {
  flow: 'Everything, from the consent screen',
  story: 'Slides',
  gallery: 'All slides side by side',
  panel: '“Keep your Debrief” panel',
  consent: 'Consent',
  waiting: 'Waiting in the queue',
  turn: 'Your turn',
  loading: 'Loading',
  'closed-before': 'Closed: not open yet',
  'closed-after': 'Closed: has landed',
  ...Object.fromEntries(MESSAGES.map((id) => [`message-${id}`, `Message: ${id.replace('_', ' ')}`])),
  screens: 'All screens side by side',
};

const state = { pilot: 'alex', colours: 0, screen: 'flow', slide: 0, optional: false, logo: false, still: false, nobutton: false };
let current = null;
let timers = [];
let run = 0; // a newer choice makes running loads give up

function readHash() {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('pilot') in data.pilots) state.pilot = hash.get('pilot');
  if (hash.get('screen') in SCREENS) state.screen = hash.get('screen');
  if (PAIRS[Number(hash.get('colours'))]) state.colours = Number(hash.get('colours'));
  state.slide = Math.max(0, (parseInt(hash.get('slide'), 10) || 1) - 1);
  for (const flag of ['optional', 'logo', 'still', 'nobutton']) state[flag] = hash.has(flag);
}
function writeHash() {
  const hash = new URLSearchParams({ screen: state.screen, pilot: state.pilot, colours: state.colours });
  for (const flag of ['optional', 'logo', 'still', 'nobutton']) if (state[flag]) hash.set(flag, '1');
  history.replaceState(null, '', `#${hash}`);
}

function context() {
  const [name, primary, secondary] = PAIRS[state.colours];
  const logos = state.logo ? { light: new URL('../demo/logo-light.svg', import.meta.url).href, dark: new URL('../demo/logo-dark.svg', import.meta.url).href } : null;
  const ctx = createContext({ ...data, va: { ...data.va, name: state.colours < 4 ? name : data.va.name, primary, secondary, logos } });
  applyPalette(document.documentElement, ctx.colours);
  return ctx;
}

async function loadStory() {
  const response = await fetch(`api/demo.php?demo&pilot=${state.pilot}${state.optional ? '&all' : ''}`);
  const story = await response.json();
  if (state.nobutton) story.slides.filter(({ id }) => id === 'summary').forEach((slide) => { slide.data.button = null; });
  return { ...story, slides: await loadModules(story.slides) };
}

const later = (callback, delay) => timers.push(setTimeout(callback, delay));

function show(screen) {
  timers.forEach(clearTimeout);
  timers = [];
  current?.destroy?.();
  current = screen;
  app.replaceChildren(screen.element);
  matchBrowser();
  return screen;
}

/** Side by side, as a still picture. */
const gallery = (items) => ({
  element: h('div', { class: 'gallery' }, items.map(([label, element]) => h('figure', { class: 'gallery-item' }, element, h('figcaption', null, label)))),
});

async function open(screen = state.screen) {
  const mine = ++run;
  const ctx = context();
  const message = (id, options = {}) => show(messageScreen(ctx, id, { onAgain: () => open('flow'), ...options }));
  const noFlights = (name) => messageScreen(ctx, 'no_flights', { firstName: name, button: state.nobutton ? null : data.button });
  const closed = (landed) => closedScreen(ctx, { landed, opens: `${data.year + 1}-01-05` });
  const nothing = () => {};
  document.body.classList.toggle('is-gallery', screen === 'gallery' || screen === 'screens');

  const story = async (at = 0, autoplay = true) => {
    const loaded = await loadStory();
    if (mine !== run) return;
    if (loaded.slides.length === 0) return show(noFlights(loaded.first_name));
    const player = createStory(loaded.slides, { ...ctx, firstName: loaded.first_name }, { autoplay });
    show(player);
    player.start(Math.min(at, loaded.slides.length - 1));
  };
  const loading = () => {
    const view = show(loadingScreen(ctx));
    [0, 1, 2, 3].forEach((done) => later(() => view.update(done), done * 900));
    return view;
  };
  const turn = () => show(turnScreen(ctx, {
    seconds: 180,
    onLogin: () => { loading(); later(() => story(), 3400); },
    onExpired: () => message('expired'),
  }));
  const waiting = (ahead) => {
    const view = show(waitingScreen(ctx, { onLeave: () => open('flow') }));
    view.update(ahead, ahead / 8);
    return view;
  };

  switch (screen) {
    case 'flow':
      return show(consentScreen(ctx, data.consent, {
        onDecline: () => message('refused'),
        onAgree: () => {
          const view = waiting(12);
          for (let left = 11; left >= 0; left--) later(() => view.update(left, left / 8), (12 - left) * 900);
          later(turn, 13 * 900);
        },
      }));
    case 'story':
      return story(state.slide, !state.still);
    case 'panel':
      await story(Infinity, false);
      return app.querySelector('.summary .button')?.click();
    case 'consent':
      return show(consentScreen(ctx, data.consent, { onAgree: nothing, onDecline: nothing }));
    case 'waiting':
      return waiting(12);
    case 'turn':
      return turn();
    case 'loading':
      return loading();
    case 'closed-before':
      return show(closed(false));
    case 'closed-after':
      return show(closed(true));
    case 'message-no_flights':
      return show(noFlights('Kim'));
    case 'gallery': {
      const loaded = await loadStory();
      if (mine !== run) return undefined;
      if (loaded.slides.length === 0) return show(gallery([['No flights', noFlights(loaded.first_name).element]]));
      return show(gallery(loaded.slides.map((slide, i) => {
        const player = createStory(loaded.slides, { ...ctx, firstName: loaded.first_name }, { autoplay: false });
        player.start(i);
        return [`${i + 1}. ${slide.id}`, player.element];
      })));
    }
    case 'screens': {
      const wait = waitingScreen(ctx, { onLeave: nothing });
      wait.update(12, 2);
      const load = loadingScreen(ctx);
      load.update(1);
      const yourTurn = turnScreen(ctx, { seconds: 167, onLogin: nothing, onExpired: nothing });
      yourTurn.destroy();
      return show(gallery([
        [SCREENS.consent, consentScreen(ctx, data.consent, { onAgree: nothing, onDecline: nothing }).element],
        [SCREENS.waiting, wait.element], [SCREENS.turn, yourTurn.element], [SCREENS.loading, load.element],
        [SCREENS['closed-before'], closed(false).element], [SCREENS['closed-after'], closed(true).element],
        ...MESSAGES.map((id) => [`Message: ${id}`, id === 'no_flights' ? noFlights('Kim').element : messageScreen(ctx, id, { onAgain: ['banned', 'no_pilot', 'too_many', 'stopped'].includes(id) ? null : nothing }).element]),
      ]));
    }
    default:
      return message(screen.slice(8), ['message-banned', 'message-no_pilot', 'message-too_many', 'message-stopped'].includes(screen) ? { onAgain: null } : {});
  }
}

function panel() {
  const change = (name, value) => {
    state[name] = value;
    state.slide = 0;
    writeHash();
    open();
  };
  const select = (name, label, options) => h('label', { class: 'demo-field' }, label,
    h('select', { value: String(state[name]), onchange: (event) => change(name, name === 'colours' ? Number(event.target.value) : event.target.value) },
      options.map(([value, text]) => h('option', { value: String(value) }, text))));
  const check = (name, label) => {
    const input = h('input', { type: 'checkbox', onchange: (event) => change(name, event.target.checked) });
    input.checked = state[name];
    return h('label', { class: 'demo-check' }, input, label);
  };
  const dialog = h('dialog', { class: 'demo-dialog', 'aria-labelledby': 'demo-title' },
    h('h2', { id: 'demo-title' }, 'Demo'),
    h('p', null, 'All names and numbers are made up. Nothing is loaded from vAMSYS.'),
    select('screen', 'Show', Object.entries(SCREENS)),
    select('pilot', 'Pilot', Object.entries(data.pilots)),
    select('colours', 'Colours', PAIRS.map(([name], i) => [i, name])),
    check('optional', 'Add the slides that are off by default'),
    check('logo', 'Show a logo instead of the VA name'),
    check('nobutton', 'Hide the VA’s own button, such as “Join our Discord”'),
    h('p', { class: 'demo-links' }, h('a', { href: 'staff/?demo' }, 'Staff console'), h('a', { href: 'setup/?demo' }, 'Setup page')),
    h('button', { class: 'demo-close', type: 'button', onclick: () => dialog.close() }, 'Close'));
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
  document.body.append(h('button', { class: 'demo-open', type: 'button', onclick: () => dialog.showModal() }, 'Demo'), dialog);
}

readHash();
panel();
open();
addEventListener('hashchange', () => { readHash(); open(); });
