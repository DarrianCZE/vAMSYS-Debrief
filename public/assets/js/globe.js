// A globe that can be turned and zoomed by hand. Plain canvas, no library and no map service.
import { reducedMotion } from './dom.js';
import { STEP, clamp, firstView, isOnGlobe, leaning, place, placeAt, readLand, routePoints, turnedBy, turner, zoomRange, zoomedTo } from './globe-maths.js';

const RAD = Math.PI / 180;
const DRAG = 6; // pixels before a tap becomes a drag
const LABELS = 7; // in the first view, and more when zoomed in
const HORIZON = 172; // zoomed in, the globe ends here, below the heading
const DRAWING_TIME = 2200;

/**
 * @param canvas   fills the slide from the top to the curve
 * @param airports list of { code, lon, lat, flights }, the main base first
 * @param routes   list of [from, to, flights], as positions in the list of airports
 * @param still    draws the finished first view for a saved file
 * @param onChange gets { hidden, moved, canZoomIn, canZoomOut } after every change
 * @param onTurn   is called once when the pilot starts to turn or zoom the globe
 */
export function createGlobe(canvas, { land, airports, routes, colours, still = false, onChange, onTurn = () => {} }) {
  const pen = canvas.getContext('2d');
  const outlines = readLand(land);
  const places = airports.map((a) => ({ ...a, at: place(a.lon, a.lat) }));
  const most = Math.max(...routes.map((r) => r[2]));
  // The most flown routes are drawn last, on top of the others.
  const arcs = [...routes].sort((a, b) => a[2] - b[2]).map(([from, to, flights]) => ({
    width: 1.5 + (3.5 * (flights - 1)) / Math.max(1, most - 1),
    points: routePoints(places[from].at, places[to].at),
  }));
  const labelSides = new Map();
  const calm = still || reducedMotion();
  let drawn = calm ? 1 : 0;
  let moved = false;
  let frame = 0;
  let size = null; // in design pixels, like everything that is drawn
  let box;
  let buttons = null;
  let corner = null;
  let home;
  let view;
  let range;
  let lie;
  let goal = null; // where the zoom buttons are going
  let rock = 0; // the sign moves the globe a little, in design pixels

  /**
   * Design pixels keep the globe in step with the text, which also shrinks on small screens.
   * @param taken in design pixels: buttons, the area of the zoom buttons as { left, top }, and corner, the area of "Reset view" as { right, top }
   */
  function layOut(width, height, unit, taken = {}) {
    ({ buttons = null, corner = null } = taken);
    const next = { width: width / unit, height: height / unit, unit };
    if (size && next.width === size.width && next.height === size.height && unit === size.unit) return;
    size = next;
    const density = still ? 3 : clamp(window.devicePixelRatio || 1, 2, 3);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    size.density = canvas.width / size.width;
    box = { left: 36, right: size.width - 36, top: 205, bottom: size.height - 107, labelTop: 165, labelBottom: size.height - 80 };
    const closer = moved ? view.scale / home.scale : 1;
    home = firstView(places.map((p) => p.at), box, buttons);
    range = zoomRange(home, size.width);
    lie = leaning(home, middle());
    const scale = clamp(home.scale * closer, range.furthest, range.closest);
    view = moved ? { ...home, lon: view.lon, lat: view.lat, scale, ...lie(scale) } : home;
    paint();
  }

  function paint() {
    if (!size) return; // not on the page yet
    const { x: cx, y: cy, scale } = view;
    const turn = turner(view.lon - rock / scale / RAD, view.lat);
    const closer = scale / home.scale;
    pen.setTransform(size.density, 0, 0, size.density, 0, 0);
    pen.clearRect(0, 0, size.width, size.height);
    pen.lineCap = 'round';
    pen.lineJoin = 'round';

    // Zoomed in, the real horizon is far above the heading. Draw one below it instead, so that nothing runs through the text.
    const first = clamp(home.y - home.scale, -60, HORIZON);
    const top = first + (HORIZON - first) * clamp(Math.log(closer) / Math.log(STEP), 0, 1);
    const drift = Math.max(60, Math.abs(home.x - size.width / 2)); // the real middle is soon far to the side
    const sky = cy - scale < top - 0.5 && closer > 1.001 ? { x: size.width / 2 + clamp(cx - size.width / 2, -drift, drift), r: Math.min(scale, 900), top } : null;
    const inSight = (x, y) => !sky || Math.hypot(x - sky.x, y - sky.top - sky.r) < sky.r - 2;
    pen.save();
    if (sky) {
      pen.beginPath();
      pen.arc(sky.x, sky.top + sky.r, sky.r, Math.PI, 0);
      pen.lineTo(sky.x + sky.r, size.height);
      pen.lineTo(sky.x - sky.r, size.height);
      pen.clip();
    }

    pen.beginPath();
    for (const ring of outlines) {
      const seen = ring.map(turn);
      if (!seen.some((p) => p[2] > 0)) continue;
      seen.forEach(([x, y, z], i) => {
        // Points on the far side move to the edge of the globe, so the shape stays closed.
        const k = z > 0 ? 1 : 1 / (Math.hypot(x, y) || 1);
        pen[i ? 'lineTo' : 'moveTo'](cx + x * k * scale, cy - y * k * scale);
      });
      pen.closePath();
    }
    pen.fillStyle = colours.land;
    pen.fill('evenodd');

    pen.beginPath();
    pen.arc(cx, cy, scale, 0, 2 * Math.PI);
    pen.strokeStyle = colours.text;
    pen.lineWidth = 3;
    pen.stroke();

    pen.strokeStyle = colours.route;
    arcs.forEach(({ points, width }, i) => {
      // The lines draw in one after another.
      const part = clamp(drawn * (arcs.length + 6) - i, 0, 6) / 6;
      if (part === 0) return;
      pen.beginPath();
      let open = false;
      for (const { at, height } of points.slice(0, 1 + Math.round((points.length - 1) * part))) {
        const [x, y, z] = turn(at);
        const visible = z > 0 || Math.hypot(x, y) * height > 1;
        if (visible) pen[open ? 'lineTo' : 'moveTo'](cx + x * height * scale, cy - y * height * scale);
        open = visible;
      }
      pen.lineWidth = width;
      pen.stroke();
    });

    const seen = places.map((p, i) => {
      const [x, y, z] = turn(p.at);
      return { ...p, i, x: cx + x * scale, y: cy - y * scale, front: z > 0.04 };
    });
    const front = seen.filter((p) => p.front);
    for (const p of front) {
      if (p.i === 0) continue;
      pen.beginPath();
      pen.arc(p.x, p.y, 3.4, 0, 2 * Math.PI);
      pen.fillStyle = colours.text;
      pen.fill();
    }
    const base = seen[0];
    if (base.front) {
      pen.beginPath();
      pen.arc(base.x, base.y, 9, 0, 2 * Math.PI);
      pen.fillStyle = colours.sea;
      pen.fill();
      pen.lineWidth = 5;
      pen.strokeStyle = colours.text;
      pen.stroke();
    }
    paintLabels(front, base, Math.round(LABELS * closer), inSight);
    pen.restore();
    if (sky) {
      pen.beginPath();
      pen.arc(sky.x, sky.top + sky.r, sky.r, Math.PI, 0);
      pen.lineWidth = 3;
      pen.strokeStyle = colours.text;
      pen.stroke();
    }
    if (rock) return; // nothing really changed
    const to = goal?.scale ?? scale;
    onChange({ hidden: seen.length - front.length, moved, canZoomIn: to < range.closest * 0.999, canZoomOut: to > range.furthest * 1.001 });
  }

  /** The base and the most flown airports, never on top of each other or of another airport. */
  function paintLabels(front, base, most, inSight) {
    const used = [];
    const order = [...front].sort((a, b) => (a.i === 0 ? -1 : b.i === 0 ? 1 : b.flights - a.flights));
    for (const p of order) {
      if (used.length >= most) break;
      if (rock && !labelSides.has(p.i)) continue; // no code comes or goes while the sign moves the globe
      const fontSize = p.i ? 16 : 20;
      const gap = p.i ? 9 : 16;
      pen.font = `800 ${fontSize}px Archivo, sans-serif`;
      const width = pen.measureText(p.code).width;
      const [dx, dy] = [p.x - base.x, p.y - base.y];
      // Best on the side that faces away from the base. Keep the side while turning.
      const sides = [
        ['right', p.x + gap, p.y + fontSize * 0.36, dx],
        ['left', p.x - gap - width, p.y + fontSize * 0.36, -dx],
        ['below', p.x - width / 2, p.y + gap + fontSize * 0.75, dy],
        ['above', p.x - width / 2, p.y - gap - 2, -dy - 6],
      ].sort((a, b) => (b[0] === labelSides.get(p.i)) - (a[0] === labelSides.get(p.i)) || b[3] - a[3]);
      const free = sides.find(([, x, y]) => {
        const [left, top, right, bottom] = [x, y - fontSize * 0.8, x + width, y + 2];
        return left >= 12 && right <= size.width - 12 && top >= box.labelTop && bottom <= box.labelBottom
          // A saved file has no buttons, so its codes may use their place.
          && !(!still && buttons && right > buttons.left - 6 && bottom > buttons.top - 6)
          && !(!still && corner && left < corner.right + 6 && bottom > corner.top - 4)
          && inSight(left, top) && inSight(right, top)
          && !used.some((u) => left < u.right + 4 && right > u.left - 4 && top < u.bottom + 3 && bottom > u.top - 3)
          && !front.some((q) => {
            const room = q.i ? 4 : 13;
            return q !== p && q.x > left - room && q.x < right + room && q.y > top - room && q.y < bottom + room;
          });
      });
      if (!free) continue;
      const [side, x, y] = free;
      used.push({ left: x, top: y - fontSize * 0.8, right: x + width, bottom: y + 2 });
      labelSides.set(p.i, side);
      pen.strokeStyle = colours.sea;
      pen.lineWidth = 4;
      pen.strokeText(p.code, x, y);
      pen.fillStyle = colours.text;
      pen.fillText(p.code, x, y);
    }
  }

  /** Draws until step returns false. Nothing runs while nothing moves. */
  function run(step) {
    cancelAnimationFrame(frame);
    const tick = (now) => {
      const more = step(now);
      paint();
      if (more) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  function turnBy(dx, dy) {
    begin();
    goal = null;
    const [x, y] = middle();
    // Zoomed in, the ground in the middle follows the finger exactly.
    view = view.scale > home.scale * 1.05 ? zoomedTo(view, view.scale, placeAt(view, x, y), x + dx, y + dy, lie) : turnedBy(view, dx, dy);
  }
  function begin() {
    rock = 0;
    if (!moved) onTurn();
    moved = true;
    drawn = 1;
  }

  // --- Zooming ------------------------------------------------------------------------------

  const middle = () => [size.width / 2, (HORIZON + size.height - 92) / 2];
  /** Keeps the place under a point where it is. For two fingers and the wheel. */
  function zoomAt(scale, at, x, y) {
    begin();
    goal = null;
    view = zoomedTo(view, clamp(scale, range.furthest, range.closest), at, x, y, lie);
  }
  /**
   * For the buttons and keys, which have no point of their own: goes to the main base, or after turning
   * to the airport nearest to the middle, and brings it closer to the middle. So it never ends in an empty sea.
   */
  function zoomBy(direction) {
    cancelAnimationFrame(frame);
    const [mx, my] = middle();
    if (!goal) {
      const turn = turner(view.lon, view.lat);
      const spots = places.map((p) => { const [x, y, z] = turn(p.at); return { at: p.at, x: view.x + x * view.scale, y: view.y - y * view.scale, z }; }).filter((p) => p.z > 0.04);
      const near = moved || spots.length === 0 || turn(places[0].at)[2] <= 0.04
        ? spots.sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my))[0] : spots[0];
      const inside = near && near.x > 0 && near.x < size.width && near.y > HORIZON && near.y < size.height;
      goal = inside ? { ...near, scale: view.scale } : { at: placeAt(view, mx, my), x: mx, y: my, scale: view.scale };
    }
    begin();
    const scale = clamp(goal.scale * range.step ** direction, range.furthest, range.closest);
    const closer = direction > 0 ? 0.4 : 0;
    goal = { at: goal.at, scale, x: goal.x + (mx - goal.x) * closer, y: goal.y + (my - goal.y) * closer };
    const to = goal;
    const from = { scale: view.scale, at: turner(view.lon, view.lat)(to.at) };
    const [fromX, fromY] = [view.x + from.at[0] * view.scale, view.y - from.at[1] * view.scale];
    const began = performance.now();
    const step = (now) => {
      const t = calm ? 1 : clamp((now - began) / 300, 0, 1);
      const ease = 1 - (1 - t) ** 3;
      view = zoomedTo(view, from.scale * (scale / from.scale) ** ease, to.at, fromX + (to.x - fromX) * ease, fromY + (to.y - fromY) * ease, lie);
      return t < 1;
    };
    if (calm) { step(0); paint(); } else run(step);
  }

  function reset() {
    const from = view;
    const way = ((((home.lon - from.lon + 540) % 360) + 360) % 360) - 180;
    const began = performance.now();
    moved = false;
    goal = null;
    const finish = (now) => {
      const t = calm ? 1 : clamp((now - began) / 600, 0, 1);
      const ease = 1 - (1 - t) ** 3;
      if (t === 1) labelSides.clear(); // exactly the first view, labels included
      const scale = from.scale * (home.scale / from.scale) ** ease;
      view = t === 1 ? home : { ...home, ...lie(scale), lon: from.lon + way * ease, lat: from.lat + (home.lat - from.lat) * ease, scale };
      return t < 1;
    };
    if (calm) { finish(0); paint(); } else run(finish);
  }

  // --- Dragging ---------------------------------------------------------------------------

  let drag = null;
  let pinch = null; // two fingers: { ids, points, apart, scale, at }
  let beside = null; // a finger that isn't on the globe. A second one on the globe makes it a pinch
  const pointIn = (event) => {
    const area = canvas.getBoundingClientRect();
    return [(event.clientX - area.left) / size.unit, (event.clientY - area.top) / size.unit];
  };
  /** Only on the globe itself. The heading, the corners and the bottom belong to the story. */
  const isForGlobe = (event) => {
    const [x, y] = pointIn(event);
    return y > box.labelTop && y < size.height - 24 && isOnGlobe(view, x, y);
  };

  const apartAndBetween = ([a, b]) => [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  function startPinch(...fingers) {
    if (drawn === 1) cancelAnimationFrame(frame); // otherwise the lines are still drawing
    const points = fingers.map(({ x, y }) => pointIn({ clientX: x, clientY: y }));
    const [apart, x, y] = apartAndBetween(points);
    pinch = { ids: fingers.map(({ id }) => id), points, apart: Math.max(20, apart), scale: view.scale, at: placeAt(view, x, y) };
    beside = null;
  }

  return {
    layOut,
    zoomIn: () => zoomBy(1),
    zoomOut: () => zoomBy(-1),
    /** One wheel event. @returns true if it was for the globe */
    wheel(event) {
      if (!size || !isForGlobe(event)) return false;
      const lines = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1);
      // Two fingers on a touchpad arrive as a wheel with Ctrl, in much smaller steps.
      const scale = clamp(view.scale * Math.exp(-clamp(lines, -240, 240) * (event.ctrlKey ? 0.01 : 0.002)), range.furthest, range.closest);
      if (scale === view.scale) return true;
      cancelAnimationFrame(frame);
      const [x, y] = pointIn(event);
      zoomAt(scale, placeAt(view, x, y), x, y);
      paint();
      return true;
    },
    /** Moves the globe a little with the hand of the sign. 0 puts it back. */
    rock(distance) {
      if (moved || !size) return;
      rock = distance;
      if (drawn === 1) paint(); // otherwise the lines are still drawing, and paint anyway
    },
    /** Once the font is there: the codes have another width, so they may fit in better places. */
    fontReady() {
      if (!moved) labelSides.clear();
      paint();
    },
    reset,
    get view() { return view; },
    start() {
      if (drawn === 1) return;
      const began = performance.now();
      run((now) => {
        drawn = Math.max(drawn, clamp((now - began) / DRAWING_TIME, 0, 1));
        return drawn < 1;
      });
    },
    /** @returns true if the key was for the globe */
    key(name) {
      if (['+', '=', '-'].includes(name)) {
        zoomBy(name === '-' ? -1 : 1);
        return true;
      }
      const step = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[name];
      if (!step) return false;
      cancelAnimationFrame(frame);
      turnBy(...step);
      paint();
      return true;
    },
    /** @returns true if there are two fingers, so that this is no tap or swipe */
    press(event) {
      if (!size || event.button > 0) return false;
      if (pinch) return true;
      const finger = { id: event.pointerId, x: event.clientX, y: event.clientY };
      if (drag && drag.id !== finger.id) {
        startPinch(drag, finger);
        return true;
      }
      if (!isForGlobe(event)) {
        beside = finger;
        return false;
      }
      drag = { ...finger, startX: finger.x, startY: finger.y, speed: [0, 0], turning: false };
      if (!beside || beside.id === finger.id) return false;
      startPinch(beside, finger);
      return true;
    },
    /** @returns 'started' when a press has just become a drag, 'turning' during one, otherwise null */
    move(event) {
      if (pinch) {
        const finger = pinch.ids.indexOf(event.pointerId);
        if (finger < 0) return null;
        pinch.points[finger] = pointIn(event);
        const [apart, x, y] = apartAndBetween(pinch.points);
        zoomAt((pinch.scale * Math.max(20, apart)) / pinch.apart, pinch.at, x, y);
        paint();
        const starts = !drag.turning;
        drag.turning = true;
        drag.speed = [0, 0];
        return starts ? 'started' : 'turning';
      }
      if (beside?.id === event.pointerId) [beside.x, beside.y] = [event.clientX, event.clientY];
      if (!drag || event.pointerId !== drag.id) return null;
      const starts = !drag.turning && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > DRAG;
      if (!drag.turning && !starts) return null;
      if (starts) cancelAnimationFrame(frame);
      drag.turning = true;
      drag.speed = [(event.clientX - drag.x) / size.unit, (event.clientY - drag.y) / size.unit];
      [drag.x, drag.y] = [event.clientX, event.clientY];
      turnBy(...drag.speed);
      paint();
      return starts ? 'started' : 'turning';
    },
    release(event) {
      if (beside?.id === event.pointerId) beside = null;
      if (pinch) {
        // The finger that is left goes on turning the globe.
        const left = 1 - pinch.ids.indexOf(event.pointerId);
        if (left > 1) return;
        const area = canvas.getBoundingClientRect();
        const [x, y] = [area.left + pinch.points[left][0] * size.unit, area.top + pinch.points[left][1] * size.unit];
        drag = { ...drag, id: pinch.ids[left], x, y, startX: x, startY: y, speed: [0, 0] };
        pinch = null;
        return;
      }
      if (!drag || event.pointerId !== drag.id) return;
      const last = drag;
      drag = null;
      if (!last.turning || calm) return;
      let { speed } = last;
      run(() => {
        speed = speed.map((v) => v * 0.93);
        turnBy(...speed);
        return Math.hypot(...speed) > 0.2;
      });
    },
    destroy() {
      cancelAnimationFrame(frame);
    },
  };
}
