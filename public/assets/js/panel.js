// "Keep your Debrief": the panel over the last slide.
import { h, s } from './dom.js';
import { canDraw, canPrint, clearPages, printStory, saveImages, shareImage } from './save.js';

/** Makes everything except the panel unreachable, so the focus stays inside. Returns the way back. */
function keepFocusIn(panel) {
  const changed = [];
  for (let node = panel; node !== document.body; node = node.parentElement) {
    for (const sibling of node.parentElement.children) {
      if (sibling !== node && !sibling.inert && !sibling.contains(panel)) {
        sibling.inert = true;
        changed.push(sibling);
      }
    }
  }
  return () => changed.forEach((element) => { element.inert = false; });
}

/** @param opener the button that gets the focus back */
export function openPanel(stage, story, ctx, opener) {
  const { t } = ctx;
  const named = h('input', { type: 'checkbox', onchange: () => { status.textContent = ''; } });
  named.checked = true;
  const status = h('p', { class: 'panel-status', role: 'status' });
  const buttons = [];
  const action = (label, className, work) => {
    const button = h('button', { class: className, type: 'button', onclick: async () => {
      if (buttons.some((b) => b.getAttribute('aria-disabled') === 'true')) return;
      // Not "disabled": that would drop the focus.
      buttons.forEach((b) => b.setAttribute('aria-disabled', 'true'));
      status.textContent = t('keep.working');
      try {
        const result = await work();
        status.textContent = result === 'saved' ? t('keep.saved') : result === 'printed' ? t('keep.printed') : '';
      } catch {
        status.textContent = t('keep.failed');
      }
      buttons.forEach((b) => b.removeAttribute('aria-disabled'));
    } }, label);
    buttons.push(button);
    return button;
  };
  const progress = (number, total) => { status.textContent = t('keep.progress', { number, total }); };
  const closeButton = h('button', { class: 'panel-close', type: 'button', 'aria-label': t('keep.close'), onclick: () => close() },
    s('svg', { viewBox: '0 0 22 22', 'aria-hidden': 'true' }, s('path', { d: 'M3 3 L19 19 M19 3 L3 19' })));
  const panel = h('section', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'keep-title' },
    h('div', { class: 'panel-head' }, h('h2', { id: 'keep-title', tabindex: '-1' }, t('keep.heading')), closeButton),
    h('label', { class: 'panel-check' }, named, t('keep.name')),
    h('div', { class: 'actions' },
      canDraw() && action(t('keep.image'), 'button', () => shareImage(story, ctx, named.checked)),
      canDraw() && action(t('keep.images'), 'button is-outline', () => saveImages(story, ctx, named.checked, progress)),
      canPrint() && action(t('keep.pdf'), 'button is-outline', () => printStory(story, ctx, named.checked))),
    status,
    h('p', { class: 'panel-note' }, t('keep.note')));
  const layer = h('div', { class: 'canvas panel-layer tone-white' }, h('div', { class: 'panel-shade', onclick: () => close() }), panel);

  const onKey = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };
  let release = () => {};
  function close(returnFocus = true) {
    removeEventListener('keydown', onKey);
    release();
    layer.remove();
    clearPages();
    ctx.hold(false);
    if (returnFocus) opener.focus();
  }

  ctx.hold(true);
  // Taps inside the panel must not turn the page.
  layer.addEventListener('pointerdown', (event) => event.stopPropagation());
  stage.append(layer);
  release = keepFocusIn(layer);
  addEventListener('keydown', onKey);
  panel.querySelector('h2').focus();
  return close;
}
