// Plays the slides: progress bars, tapping, holding, swiping, keys and the pause button.
import { matchBrowser } from './browser-bar.js';
import { h, s, reducedMotion } from './dom.js';
import { brand } from './shapes.js';

/** Chooses a background for every slide, so that two neighbours never match. */
export function chooseTones(modules) {
  const tones = [];
  modules.forEach((module, i) => {
    const next = modules[i + 1]?.tones;
    const free = module.tones.filter((tone) => tone !== tones[i - 1]);
    // Leave the next slide its only colour, if it has just one.
    const best = free.find((tone) => !(next?.length === 1 && next[0] === tone));
    tones.push(best ?? free[0] ?? module.tones[0]);
  });
  return tones;
}

const icon = (name) =>
  s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'icon' },
    s('path', { d: { pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', play: 'M8 4.5 19 12 8 19.5z', next: 'M9 5l7 7-7 7', previous: 'M15 5l-7 7 7 7' }[name] }));

/**
 * @param slides list of { id, data, module }
 * @param ctx    texts, VA and settings, passed on to every slide
 */
export function createStory(slides, ctx, { autoplay = true, onChange = () => {} } = {}) {
  const { t } = ctx;
  const tones = chooseTones(slides.map((slide) => slide.module));
  let index = -1;
  let progress = null;
  let paused = !autoplay;
  let held = false;
  let covered = false;
  let cleanup = null;

  const bars = slides.map(() => h('span', { class: 'bar' }, h('span', { class: 'bar-fill' })));
  const header = h('div', { class: 'header' });
  const holder = h('div', { class: 'holder' });
  const status = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  const pauseButton = h('button', { class: 'pause', type: 'button', onclick: () => setPaused(!paused) });
  const card = h('div', { class: 'stage' },
    h('div', { class: 'canvas' }, holder, h('div', { class: 'chrome' }, h('div', { class: 'bars', 'aria-hidden': 'true' }, bars), header)));
  const previousButton = h('button', { class: 'nav nav-previous', type: 'button', 'aria-label': t('story.previous'), onclick: () => go(index - 1) }, icon('previous'));
  const nextButton = h('button', { class: 'nav nav-next', type: 'button', 'aria-label': t('story.next'), onclick: () => go(index + 1) }, icon('next'));
  const element = h('section', { class: 'story', 'aria-label': t('story.label', { year: ctx.year }) }, previousButton, card, nextButton, status);

  function updatePlayback() {
    const stop = paused || held || covered || document.hidden;
    if (progress) stop ? progress.pause() : progress.play();
    pauseButton.setAttribute('aria-label', t(paused ? 'story.play' : 'story.pause'));
    pauseButton.replaceChildren(icon(paused ? 'play' : 'pause'));
  }
  function setPaused(value) {
    paused = value;
    updatePlayback();
  }

  /** Stops the slides while something lies over them. */
  function hold(value) {
    covered = value;
    updatePlayback();
  }
  /** A slide uses this press for itself, so it is no tap or swipe. */
  function takeOver() {
    start = null;
    held = false;
    updatePlayback();
  }
  /** What can be saved: this slide, or all of them. */
  const saving = {
    current: () => ({ slide: slides[index], tone: tones[index] }),
    all: () => slides.map((slide, i) => ({ slide, tone: tones[i] })),
  };

  function go(target) {
    if (target < 0 || target >= slides.length || target === index) return;
    const first = index === -1;
    const forward = target > index;
    index = target;
    progress?.cancel();
    progress = null;
    cleanup?.();
    cleanup = null;

    const { module, data } = slides[index];
    const tone = tones[index];
    const slide = h('div', { class: `slide tone-${tone}` });
    const seconds = module.seconds;
    const slideCtx = { ...ctx, tone, next: () => go(index + 1), hold, pause: () => setPaused(true), takeOver, story: saving, stage: card };
    cleanup = module.render(slide, data, slideCtx) ?? null;
    const position = t('story.position', { number: index + 1, total: slides.length });
    const spoken = module.describe(data, slideCtx);
    // Screen readers get one clear sentence instead of loose numbers and shapes.
    if (!module.interactive) slide.setAttribute('aria-hidden', 'true');
    holder.replaceChildren(slide);
    slide.layOut?.();
    card.dataset.slide = slides[index].id;
    const chrome = card.querySelector('.chrome');
    chrome.className = `chrome tone-${module.chromeTone ?? tone}`;
    header.replaceChildren(brand(ctx.va, ctx.isDark(module.chromeTone ?? tone)), h('span', { class: 'header-end' }, h('span', null, String(ctx.year)), pauseButton));
    status.textContent = `${position}. ${spoken}`;
    previousButton.disabled = index === 0;
    nextButton.disabled = index === slides.length - 1;

    bars.forEach((bar, i) => bar.classList.toggle('is-done', i < index || (i === index && index === slides.length - 1)));
    if (seconds && index < slides.length - 1) {
      progress = bars[index].firstChild.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: seconds * 1000, fill: 'both' });
      progress.onfinish = () => go(index + 1);
    }
    if (!reducedMotion()) {
      slide.querySelectorAll('.number').forEach((number) => number.flip?.());
      slide.play?.();
      if (!first) slide.animate([{ transform: `translateX(${forward ? 12 : -12}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' });
    }
    updatePlayback();
    if (element.isConnected) matchBrowser();
    onChange(index);
  }

  // Touch and mouse: tap left or right, hold to pause, swipe.
  let start = null;
  card.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button, a') || event.button > 0) return;
    start = { x: event.clientX, y: event.clientY, time: performance.now() };
    held = true;
    updatePlayback();
  });
  const release = (event) => {
    if (!start) return;
    const { x, y, time } = start;
    start = null;
    held = false;
    updatePlayback();
    if (event.type === 'pointercancel') return;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) return go(index + (dx < 0 ? 1 : -1));
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12 || performance.now() - time > 350) return;
    const box = card.getBoundingClientRect();
    go(index + (event.clientX - box.left < box.width * 0.33 ? -1 : 1));
  };
  const onKey = (event) => {
    if (covered || event.target.closest?.('input, select, textarea, dialog') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'ArrowRight') go(index + 1);
    else if (event.key === 'ArrowLeft') go(index - 1);
    else if (event.key === ' ' && !event.target.closest?.('button, a')) {
      event.preventDefault();
      setPaused(!paused);
    }
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', updatePlayback);

  return {
    element,
    go,
    start: (at = 0) => go(at),
    destroy() {
      progress?.cancel();
      cleanup?.();
      removeEventListener('pointerup', release);
      removeEventListener('pointercancel', release);
      removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', updatePlayback);
      element.remove();
    },
  };
}
