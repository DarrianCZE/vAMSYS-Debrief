// A globe that can be turned by hand. Plain canvas, no library and no map service.
import { reducedMotion } from './dom.js';
import { bestView, clamp, isOnGlobe, place, readLand, routePoints, turnedBy, turner } from './globe-maths.js';

const DRAG = 6; // pixels before a tap becomes a drag
const LABELS = 7;
const DRAWING_TIME = 2200;

/**
 * @param canvas   fills the slide from the top to the curve
 * @param airports list of { code, lon, lat, flights }, the main base first
 * @param routes   list of [from, to, flights], as positions in the list of airports
 * @param still    draws the finished first view for a saved file
 * @param onChange gets { hidden, moved } after every change
 * @param onTurn   is called once when a drag or key starts to turn the globe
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
  let home;
  let view;

  /** Design pixels keep the globe in step with the text, which also shrinks on small screens. */
  function layOut(width, height, unit) {
    const next = { width: width / unit, height: height / unit, unit };
    if (size && next.width === size.width && next.height === size.height && unit === size.unit) return;
    size = next;
    const density = still ? 3 : clamp(window.devicePixelRatio || 1, 2, 3);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    size.density = canvas.width / size.width;
    box = { left: 36, right: size.width - 36, top: 205, bottom: size.height - 107, labelTop: 165, labelBottom: size.height - 80 };
    home = bestView(places.map((p) => p.at), box);
    view = moved ? { ...home, lon: view.lon, lat: view.lat } : home;
    paint();
  }

  function paint() {
    if (!size) return; // not on the page yet
    const turn = turner(view.lon, view.lat);
    const { x: cx, y: cy, scale } = view;
    pen.setTransform(size.density, 0, 0, size.density, 0, 0);
    pen.clearRect(0, 0, size.width, size.height);
    pen.lineCap = 'round';
    pen.lineJoin = 'round';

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
    paintLabels(front, base);
    onChange({ hidden: seen.length - front.length, moved });
  }

  /** The base and the most flown airports, never on top of each other or of another airport. */
  function paintLabels(front, base) {
    const used = [];
    const order = [...front].sort((a, b) => (a.i === 0 ? -1 : b.i === 0 ? 1 : b.flights - a.flights));
    for (const p of order) {
      if (used.length >= LABELS) break;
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
    if (!moved) onTurn();
    moved = true;
    drawn = 1;
    view = turnedBy(view, dx, dy);
  }

  function reset() {
    const from = view;
    const way = ((((home.lon - from.lon + 540) % 360) + 360) % 360) - 180;
    const began = performance.now();
    moved = false;
    run((now) => {
      const t = calm ? 1 : clamp((now - began) / 600, 0, 1);
      const ease = 1 - (1 - t) ** 3;
      if (t === 1) labelSides.clear(); // exactly the first view, labels included
      view = t === 1 ? home : { ...home, lon: from.lon + way * ease, lat: from.lat + (home.lat - from.lat) * ease };
      return t < 1;
    });
  }

  // --- Dragging ---------------------------------------------------------------------------

  let drag = null;
  const pointIn = (event) => {
    const area = canvas.getBoundingClientRect();
    return [(event.clientX - area.left) / size.unit, (event.clientY - area.top) / size.unit];
  };
  /** Only on the globe itself. The heading, the corners and the bottom belong to the story. */
  const isForGlobe = (event) => {
    const [x, y] = pointIn(event);
    return y > box.labelTop && y < size.height - 24 && isOnGlobe(view, x, y);
  };

  return {
    layOut,
    paint,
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
    /** @returns true if the key turned the globe */
    key(name) {
      const step = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[name];
      if (!step) return false;
      cancelAnimationFrame(frame);
      turnBy(...step);
      paint();
      return true;
    },
    press(event) {
      if (!size || event.button > 0 || !isForGlobe(event)) return;
      drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, speed: [0, 0], turning: false };
    },
    /** @returns 'started' when a press has just become a drag, 'turning' during one, otherwise null */
    move(event) {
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
    release() {
      const last = drag;
      drag = null;
      if (!last?.turning || calm) return;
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
