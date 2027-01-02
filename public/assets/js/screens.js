// The screens before and around the story. Each returns { element, destroy? }.
import { h, s, reducedMotion } from './dom.js';
import { layOutBy } from './layout.js';
import { backdrop, bigNumber, brand, drawing, fitWords, path, plane, planeOnBand, sized } from './shapes.js';

function screen(ctx, { tone, name, back, chromeTone = tone }, ...body) {
  return h('main', { class: 'stage', 'data-screen': name },
    h('div', { class: 'canvas' },
      h('div', { class: `slide tone-${tone}` },
        back,
        h('div', { class: 'body screen-body' },
          h('div', { class: `header tone-${chromeTone} is-clear` }, brand(ctx.va, ctx.isDark(chromeTone)), h('span', null, `${ctx.year} Debrief`)),
          body))));
}

const button = (label, onclick, className = 'button') => h('button', { class: className, type: 'button', onclick }, label);
const link = (label, href, className = 'button') => h('a', { class: className, href, rel: 'noreferrer' }, label);
const loginNote = (ctx) => h('p', { class: 'small' }, ctx.t('login.note'));

/**
 * Both answers are always seen, whatever the length of the text: it gets the room that they leave, and scrolls in it.
 * First it is set a little tighter, so that scrolling stays the exception.
 */
export function consentScreen(ctx, consent, { onAgree, onDecline }) {
  const text = h('div', { class: 'consent' },
    sized('h1', 'heading-sized', fitWords(consent.heading, 38), consent.heading),
    consent.paragraphs.map((paragraph) => h('p', { class: 'text' }, paragraph)),
    h('p', { class: 'text' }, h('a', { href: consent.privacyUrl, target: '_blank', rel: 'noopener noreferrer' }, ctx.t('consent.privacy'))),
    loginNote(ctx));
  const answers = h('div', { class: 'actions bottom' },
    button(ctx.t('consent.agree'), onAgree),
    button(ctx.t('consent.decline'), onDecline, 'button is-outline'));
  const scrolls = () => text.scrollHeight > text.clientHeight + 1;
  const showMore = () => answers.classList.toggle('has-more', text.scrollHeight - text.clientHeight - text.scrollTop > 1);
  text.addEventListener('scroll', showMore, { passive: true });
  const result = {
    element: screen(ctx, {
      tone: 'white',
      chromeTone: 'primary',
      name: 'consent',
      back: backdrop(
        path('M0 0 L390 0 L390 66 C280 112 150 130 0 124 Z', 'fill-primary'),
        path('M0 124 C150 130 280 112 390 66 L390 82 C284 128 150 146 0 140 Z', 'fill-secondary')),
    },
    text, answers),
  };
  layOutBy(result.element.querySelector('.body'), () => {
    text.classList.remove('is-tight');
    text.classList.toggle('is-tight', scrolls());
    // Not every browser lets the keyboard into a text that scrolls.
    for (const [name, value] of Object.entries({ tabindex: '0', role: 'region', 'aria-label': consent.heading })) {
      if (scrolls()) text.setAttribute(name, value);
      else text.removeAttribute(name);
    }
    showMore();
  });
  return result;
}

const TRACK = 'M36 285 L36 135 A135 135 0 0 1 306 135 L306 285 A135 135 0 0 1 36 285 Z';
// Still positions: our plane first, then up to four ahead of it.
const STILL = ['translate(36 290)', 'translate(36 195)', 'translate(39.3 105.2) rotate(12.7)', 'translate(85.9 30.2) rotate(50.9)', 'translate(168.9 0) rotate(89.1)'];

export function waitingScreen(ctx, { onLeave }) {
  const { t, number } = ctx;
  const moving = !reducedMotion();
  const similar = ctx.colours['accent-primary'] !== ctx.colours.secondary;
  const planes = STILL.map((transform, i) => {
    const shape = plane(i === 0 ? `fill-${similar ? 'secondary outline-white' : 'accent'}` : 'fill-fg', i === 0 ? 'scale(1.55)' : null);
    if (!moving) return s('g', { transform }, shape);
    // 1148 is the length of the track, 90 the distance between two planes.
    return s('g', null, s('g', { transform: 'rotate(90)' }, shape),
      s('animateMotion', { path: TRACK, dur: '60s', begin: `-${((i * 90) / 1148) * 60}s`, rotate: 'auto', repeatCount: 'indefinite' }));
  });
  const count = h('div', { class: 'queue-count' });
  const label = h('p', { class: 'sub' });
  const time = h('p', { class: 'queue-time' });
  const note = h('p', { class: 'small' }, t('queue.keep'));
  const status = h('p', { class: 'sr-only', role: 'status' });
  let shown = Infinity;
  let announced = 0;

  const element = screen(ctx, { tone: 'primary', name: 'waiting' },
    h('h1', { class: 'heading' }, t('queue.heading')),
    h('div', { class: 'pattern' },
      drawing('pattern-drawing', '0 -20 342 440', path('M171 0 L420 0', 'line-track dotted'), path(TRACK, 'line-track'), planes),
      h('div', { class: 'pattern-text' }, count, label)),
    h('div', { class: 'bottom' }, time, note, button(t('queue.leave'), onLeave, 'button is-outline')),
    status);

  return {
    element,
    /** @param ahead pilots ahead, @param minutes expected wait */
    update(ahead, minutes) {
      ahead = Math.min(ahead, shown); // the number never goes up
      if (ahead !== shown) {
        const figure = ahead === 0 ? sized('div', 'huge', fitWords(t('queue.next'), 52, 190), t('queue.next')) : bigNumber(number(ahead), 150, 210);
        count.replaceChildren(figure);
        label.textContent = ahead === 0 ? '' : t('queue.ahead', { count: ahead });
        planes.forEach((p, i) => p.toggleAttribute('hidden', i > ahead));
        if (shown !== Infinity) figure.flip?.();
        if (performance.now() - announced > 30000 || announced === 0) {
          announced = performance.now();
          status.textContent = ahead === 0 ? t('queue.next') : `${number(ahead)} ${t('queue.ahead', { count: ahead })}`;
        }
        shown = ahead;
      }
      time.textContent = minutes < 1 ? t('queue.soon') : t('queue.minutes', { count: Math.round(minutes) });
    },
    offline(isOffline) {
      note.textContent = t(isOffline ? 'queue.offline' : 'queue.keep');
    },
  };
}

export function turnScreen(ctx, { seconds, onLogin, onExpired }) {
  const { t } = ctx;
  const title = document.title;
  document.title = t('turn.page_title');
  const end = performance.now() + seconds * 1000;
  const time = h('p', { class: 'note' });
  const tick = () => {
    const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
    time.textContent = t('turn.time', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` });
    if (left === 0) {
      clearInterval(timer);
      onExpired();
    }
  };
  const timer = setInterval(tick, 1000);
  tick();
  return {
    element: screen(ctx, {
      tone: 'secondary',
      chromeTone: 'primary',
      name: 'turn',
      back: [
        backdrop(
          path('M0 0 L390 0 L390 250 C270 440 130 520 0 540 Z', 'fill-primary'),
          path('M0 540 C130 520 270 440 390 250 L390 290 C270 480 130 560 0 580 Z', 'fill-white', { 'data-band': true })),
        planeOnBand([[0, 560], [130, 540], [270, 460], [390, 270]], 0.68, 176, 'fill-white outline-primary'),
      ],
    },
    sized('h1', 'huge on-primary', fitWords(t('turn.heading'), 68), t('turn.heading')),
    h('div', { class: 'bottom' },
      h('p', { class: 'queue-time', role: 'status' }, t('turn.now')),
      time,
      loginNote(ctx),
      button(t('turn.login'), onLogin, 'button is-accent'))),
    destroy() {
      clearInterval(timer);
      document.title = title;
    },
  };
}

export function loadingScreen(ctx) {
  const { t, year } = ctx;
  const steps = ['login', 'flights', 'count'].map((id) => h('li', null, h('span', { class: 'step-mark' }), t(`loading.${id}`)));
  return {
    element: screen(ctx, {
      tone: 'primary',
      name: 'loading',
      back: [
        backdrop(
          path('M0 560 C130 540 270 430 390 200 L390 844 L0 844 Z', 'fill-secondary'),
          path('M0 524 C130 504 262 400 390 158 L390 200 C270 430 130 540 0 560 Z', 'fill-white', { 'data-band': true })),
        planeOnBand([[0, 542], [130, 522], [266, 415], [390, 179]], 0.64, 130, 'fill-white outline-primary', 'loading-plane'),
      ],
    },
    h('h1', { class: 'heading' }, t('loading.heading', { year })),
    h('ol', { class: 'steps bottom on-secondary', role: 'status' }, steps)),
    /** @param done number of finished steps */
    update(done) {
      steps.forEach((step, i) => {
        step.classList.toggle('is-done', i < done);
        step.classList.toggle('is-active', i === done);
      });
    },
  };
}

const parked = () => s('svg', { class: 'stand', viewBox: '0 0 390 440', 'aria-hidden': 'true' },
  path('M195 60 L195 440 M145 60 L245 60', 'line-accent stand-line'),
  path('M44 40 L44 410 M346 40 L346 410', 'line-track'),
  plane('fill-fg', 'translate(195 222) scale(8)'));

/** @param opens day as Y-m-d, or null. Only used before the opening. */
export function closedScreen(ctx, { landed, opens = null }) {
  const { t, year } = ctx;
  const heading = t(landed ? 'closed.after.heading' : 'closed.before.heading', { year });
  const text = landed
    ? t('closed.after.text', { next_year: year + 1 })
    : [opens && t('closed.before.date', { date: ctx.date(opens) }), t('closed.before.text')].filter(Boolean).join(' ');
  return {
    element: screen(ctx, { tone: 'primary', name: 'closed', back: parked() },
      h('div', { class: 'bottom' },
        h('h1', { class: 'heading-large' }, heading),
        h('p', { class: 'note' }, text))),
  };
}

/** Friendly messages: busy, refused, no_pilot, banned, expired, stopped, too_many, error, no_flights */
export function messageScreen(ctx, id, { onAgain = null, firstName = '', button: extra = null } = {}) {
  const { t, year, va } = ctx;
  const values = { va_name: va.name, year, first_name: firstName };
  const heading = t(`message.${id}.heading`, values);
  return {
    element: screen(ctx, {
      tone: 'primary',
      name: `message-${id}`,
      back: [
        backdrop(path('M0 330 C130 320 270 250 390 110 L390 136 C270 276 130 346 0 356 Z', 'fill-accent', { 'data-band': true })),
        planeOnBand([[0, 343], [130, 333], [270, 263], [390, 123]], 0.68, 150, 'fill-white outline'),
      ],
    },
    h('div', { class: 'bottom' },
      sized('h1', 'heading-sized', fitWords(heading, 46), heading),
      h('p', { class: 'note gap' }, t(`message.${id}.text`, values)),
      h('div', { class: 'actions wide-gap' },
        onAgain && button(t('message.again'), onAgain, 'button is-accent'),
        extra && link(extra.label, extra.url, 'button is-accent')))),
  };
}
