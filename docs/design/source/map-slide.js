// Connects the globe with the sign, the text and the buttons around it.
const SIGN = { from: 800, sway: 1200, times: 2, hand: 10, globe: 26 }; // milliseconds and design pixels

function createMap(root, { airports, routes, land, colours, still = false, calm = still || matchMedia('(prefers-reduced-motion: reduce)').matches, mouse = matchMedia('(hover: hover) and (pointer: fine)').matches, preset = null, onPause = () => {}, onTakeOver = () => {} }) {
  const part = (name) => root.querySelector(`[data-part="${name}"]`);
  const [canvas, sign, hand, text, reset, zoom, zoomIn, zoomOut, ruler] = ['globe', 'sign', 'hand', 'text', 'reset', 'zoom', 'in', 'out', 'ruler'].map(part);
  const unit = () => ruler.getBoundingClientRect().width / 100 || 1;
  const quiet = calm || preset !== null;
  let touched = still;
  let frame = 0;
  zoom.hidden = still;
  hand.hidden = still;

  /** The sign has done its work with the first touch, and doesn't come back. */
  function endSign() {
    if (touched) return;
    touched = true;
    cancelAnimationFrame(frame);
    hand.style.transform = 'none';
    hand.hidden = true;
  }
  const bounds = root.getBoundingClientRect();
  const around = zoom.getBoundingClientRect();
  reset.hidden = false; // to measure it
  const corner = reset.getBoundingClientRect();
  reset.hidden = true;
  const globe = createGlobe(canvas, {
    land, airports, routes, colours, still, calm: quiet,
    buttons: still ? null : { left: (around.left - bounds.left) / unit(), top: (around.top - bounds.top) / unit() },
    corner: still ? null : { right: (corner.right - bounds.left) / unit(), top: (corner.top - bounds.top) / unit() },
    onTurn() { endSign(); onPause(); },
    onChange({ hidden, moved, canZoomIn, canZoomOut }) {
      reset.hidden = !moved;
      const airportsAway = hidden === 1 ? '1 airport' : `${hidden} airports`;
      text.textContent = still ? `${airportsAway} beyond the horizon`
        : hidden ? `Drag to see ${hidden}\u00a0more airport${hidden === 1 ? '' : 's'}`
          : mouse ? 'Drag to look around, scroll to zoom' : 'Drag to look around, pinch to zoom';
      // After the first touch, only the airports on the far side are worth a text
      sign.hidden = moved || (touched && hidden === 0);
      for (const [button, can] of [[zoomIn, canZoomIn], [zoomOut, canZoomOut]]) {
        button.setAttribute('aria-disabled', String(!can));
        button.style.borderStyle = can ? 'solid' : 'dashed';
      }
    },
  });
  const layOut = () => globe.layOut(canvas.clientWidth, canvas.clientHeight, unit());
  layOut();
  const observer = new ResizeObserver(layOut);
  observer.observe(root);
  document.fonts?.load('800 16px Archivo').then(globe.paint, () => {});

  if (!quiet) {
    globe.start();
    const began = performance.now();
    const move = (now) => {
      const turns = (now - began - SIGN.from) / SIGN.sway;
      if (turns < SIGN.times) frame = requestAnimationFrame(move);
      // Slows down at both ends and stops where it began
      const way = turns > 0 && turns < SIGN.times ? Math.sin(2 * Math.PI * turns) : 0;
      hand.style.transform = `translateX(${way * SIGN.hand * unit()}px)`;
      globe.rock(way * SIGN.globe);
    };
    frame = requestAnimationFrame(move);
  }

  const press = (button, can, action) => () => { if (button.getAttribute('aria-disabled') !== 'true') action(); };
  zoomIn.onclick = press(zoomIn, true, globe.zoomIn);
  zoomOut.onclick = press(zoomOut, true, globe.zoomOut);
  reset.onclick = () => {
    const keyboard = reset.matches(':focus-visible');
    globe.reset();
    if (keyboard) canvas.focus(); // the button disappears
  };
  const on = (target, name, action, options) => { target.addEventListener(name, action, options); return () => target.removeEventListener(name, action, options); };
  const off = still ? [] : [
    on(canvas, 'keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !globe.key(event.key)) return;
      event.preventDefault();
      event.stopPropagation(); // otherwise the story would change the slide
    }),
    on(canvas, 'mousedown', (event) => event.preventDefault()), // a mouse must not focus the globe
    on(root, 'wheel', (event) => { if (globe.wheel(event)) event.preventDefault(); }, { passive: false }),
    on(root, 'pointerdown', (event) => { if (!event.target.closest('button')) globe.press(event); }),
    on(window, 'pointermove', (event) => { if (globe.move(event) === 'started') onTakeOver(); }),
    on(window, 'pointerup', (event) => globe.release(event)),
    on(window, 'pointercancel', (event) => globe.release(event)),
  ];

  // For the pictures of states
  if (preset) {
    for (let i = 0; i < (preset.zoom ?? 0); i++) zoomIn.onclick();
    if (preset.drag) { const [x, y] = [bounds.left + bounds.width / 2, bounds.top + bounds.height * 0.4];
      const event = (dx, dy) => ({ pointerId: 1, button: 0, clientX: x + dx * unit(), clientY: y + dy * unit() });
      globe.press(event(0, 0)); globe.move(event(...preset.drag)); globe.release(event(0, 0)); }
    for (let i = 0; i < (preset.out ?? 0); i++) zoomOut.onclick();
    if (preset.reset) globe.reset();
  }
  return { globe, destroy() { cancelAnimationFrame(frame); observer.disconnect(); globe.destroy(); off.forEach((stop) => stop()); } };
}
