// A globe that can be turned by hand. Plain canvas, no library and no map service.
// Land: Natural Earth (public domain), 1:50m, thinned. Tenths of a degree, stored as differences.
const RAD = Math.PI / 180;
const vector = (lon, lat) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const clamp = (x, low, high) => Math.min(high, Math.max(low, x));

const readLand = (text) => text.split(';').map((ring) => {
  let x = 0;
  let y = 0;
  return ring.split(' ').map((pair) => {
    const [dx, dy] = pair.split(',').map(Number);
    x += dx;
    y += dy;
    return vector(x / 10, y / 10);
  });
});

/** Turns a point into screen directions: x to the right, y up, z towards the viewer. */
const turner = (lon, lat) => {
  const [sl, cl, sp, cp] = [Math.sin(lon * RAD), Math.cos(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD)];
  return ([x, y, z]) => {
    const front = x * sl + z * cl;
    return [x * cl - z * sl, y * cp - front * sp, y * sp + front * cp];
  };
};

/**
 * The view that shows the pilot's airports best.
 * The globe is seen at an angle, because great circles look straight from directly above.
 */
function bestView(airports, { box, globe }) {
  const points = airports.map((a) => vector(a.lon, a.lat));
  const middle = unit(points.reduce((sum, p) => sum.map((v, i) => v + p[i]), [0, 0, 0]));
  const lat = Math.asin(clamp(middle[1], -1, 1)) / RAD;
  const lon = Math.atan2(middle[0], middle[2]) / RAD;
  const spread = Math.acos(clamp(Math.min(...points.map((p) => dot(p, middle))), -1, 1)) / RAD;
  const side = lat < 0 ? -1 : 1;
  if (spread > 40) return { lon, lat: side * Math.min(Math.abs(lat), 24), ...globe, whole: true };

  let view;
  for (let tilt = 40; tilt <= 62; tilt += 2) {
    view = { lon: lon - 14, lat: clamp(lat - side * tilt, -80, 80) };
    const seen = points.map(turner(view.lon, view.lat));
    const [xs, ys] = [seen.map((p) => p[0]), seen.map((p) => -p[1])];
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    view.scale = Math.min((box.right - box.left) / (right - left), (box.bottom - box.top) / (bottom - top), 1700);
    view.x = (box.left + box.right) / 2 - ((left + right) / 2) * view.scale;
    view.y = (box.top + box.bottom) / 2 - ((top + bottom) / 2) * view.scale;
    // The edge of the globe must not run through the heading
    const edge = view.y - view.scale;
    if (edge < -6 || edge > 172) break;
  }
  return view;
}

/**
 * @param airports list of { code, lon, lat, flights }; the first one is the main base
 * @param routes   list of [from, to, flights], as positions in the list of airports
 */
function createGlobe(canvas, { land, airports, routes, colours, width, height, box, globe, labels = 7, animate = true, onChange = () => {} }) {
  const pen = canvas.getContext('2d');
  const density = Math.max(2, window.devicePixelRatio || 1);
  canvas.width = width * density;
  canvas.height = height * density;
  const outlines = readLand(land);
  const places = airports.map((a) => ({ ...a, at: vector(a.lon, a.lat) }));
  const most = Math.max(...routes.map((r) => r[2]));
  // Every route is the great circle, the shortest way over the ground. It is raised like a flight, so its curve can be seen.
  const arcs = [...routes].sort((a, b) => a[2] - b[2]).map(([from, to, flights]) => {
    const [a, b] = [places[from].at, places[to].at];
    const angle = Math.acos(clamp(dot(a, b), -1, 1));
    const height = 0.17 * (1 - Math.exp(-1.7 * angle));
    return {
      width: 1.5 + (3.5 * (flights - 1)) / Math.max(1, most - 1),
      points: Array.from({ length: 49 }, (_, i) => {
        const t = i / 48;
        const s = Math.sin(angle) || 1;
        return { at: a.map((v, k) => (v * Math.sin((1 - t) * angle) + b[k] * Math.sin(t * angle)) / s), height: 1 + height * Math.sin(Math.PI * t) };
      }),
    };
  });
  const home = bestView(places, { box, globe });
  const view = { ...home };
  const sides = new Map();
  let drawn = animate ? 0 : 1;
  let frame = 0;
  let moved = false;

  function paint() {
    const turn = turner(view.lon, view.lat);
    const { x: cx, y: cy, scale } = view;
    pen.setTransform(density, 0, 0, density, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.lineCap = 'round';
    pen.lineJoin = 'round';

    pen.beginPath();
    for (const ring of outlines) {
      const seen = ring.map(turn);
      if (!seen.some((p) => p[2] > 0)) continue;
      seen.forEach(([x, y, z], i) => {
        // Points on the far side move to the edge of the globe, so the shape stays closed
        const k = z > 0 ? 1 : 1 / (Math.hypot(x, y) || 1);
        pen[i ? 'lineTo' : 'moveTo'](cx + x * k * scale, cy - y * k * scale);
      });
      pen.closePath();
    }
    pen.fillStyle = colours.land;
    pen.fill('evenodd');

    pen.beginPath();
    pen.arc(cx, cy, scale, 0, 7);
    pen.strokeStyle = colours.text;
    pen.lineWidth = 3;
    pen.stroke();

    pen.strokeStyle = colours.route;
    arcs.forEach((arc, i) => {
      // The lines draw in one after another, the most flown one last
      const part = clamp(drawn * (arcs.length + 6) - i, 0, 6) / 6;
      if (!part) return;
      pen.beginPath();
      let open = false;
      for (const { at, height: up } of arc.points.slice(0, 1 + Math.round(48 * part))) {
        const [x, y, z] = turn(at);
        const visible = z > 0 || Math.hypot(x, y) * up > 1;
        if (visible) pen[open ? 'lineTo' : 'moveTo'](cx + x * up * scale, cy - y * up * scale);
        open = visible;
      }
      pen.lineWidth = arc.width;
      pen.stroke();
    });

    const seen = places.map((p, i) => { const [x, y, z] = turn(p.at); return { ...p, i, x: cx + x * scale, y: cy - y * scale, front: z > 0.04 }; });
    const front = seen.filter((p) => p.front);
    for (const p of front.filter((q) => q.i)) {
      pen.beginPath();
      pen.arc(p.x, p.y, 3.4, 0, 7);
      pen.fillStyle = colours.text;
      pen.fill();
    }
    if (seen[0].front) {
      pen.beginPath();
      pen.arc(seen[0].x, seen[0].y, 9, 0, 7);
      pen.fillStyle = colours.sea;
      pen.fill();
      pen.lineWidth = 5;
      pen.stroke();
      pen.strokeStyle = colours.text;
      pen.stroke();
    }
    label(front, seen[0]);
    const hidden = seen.filter((p) => !p.front).length;
    onChange({ hidden, moved });
  }

  /** The base and the most flown airports, never on top of each other or of another airport. */
  function label(front, base) {
    const used = [];
    for (const p of [...front].sort((a, b) => (a.i ? b.i ? b.flights - a.flights : 1 : -1))) {
      if (used.length >= labels) break;
      const size = p.i ? 16 : 20;
      const gap = p.i ? 9 : 16;
      pen.font = `800 ${size}px Archivo, sans-serif`;
      const w = pen.measureText(p.code).width;
      const [dx, dy] = [p.x - base.x, p.y - base.y];
      const options = [['right', p.x + gap, p.y + size * 0.36, dx], ['left', p.x - gap - w, p.y + size * 0.36, -dx],
        ['below', p.x - w / 2, p.y + gap + size * 0.75, dy], ['above', p.x - w / 2, p.y - gap - 2, -dy - 6]]
        .sort((a, b) => (b[0] === sides.get(p.i)) - (a[0] === sides.get(p.i)) || b[3] - a[3]); // keep the side while turning
      for (const [side, x, y] of options) {
        const r = [x, y - size * 0.8, x + w, y + 2];
        if (r[0] < 12 || r[2] > width - 12 || r[1] < box.labelTop || r[3] > box.labelBottom) continue;
        if (used.some((u) => r[0] < u[2] + 4 && r[2] > u[0] - 4 && r[1] < u[3] + 3 && r[3] > u[1] - 3)) continue;
        if (front.some((q) => q !== p && q.x > r[0] - (q.i ? 4 : 13) && q.x < r[2] + (q.i ? 4 : 13) && q.y > r[1] - (q.i ? 4 : 13) && q.y < r[3] + (q.i ? 4 : 13))) continue;
        used.push(r);
        sides.set(p.i, side);
        pen.strokeStyle = colours.sea;
        pen.lineWidth = 4;
        pen.strokeText(p.code, x, y);
        pen.fillStyle = colours.text;
        pen.fillText(p.code, x, y);
        break;
      }
    }
  }

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  function run(step) {
    cancelAnimationFrame(frame);
    const tick = (now) => { if (step(now)) frame = requestAnimationFrame(tick); paint(); };
    frame = requestAnimationFrame(tick);
  }
  function turnBy(dx, dy) {
    moved = true;
    drawn = 1;
    view.lon -= dx / view.scale / RAD;
    view.lat = clamp(view.lat + dy / view.scale / RAD, -85, 85);
  }
  function reset() {
    const from = { lon: view.lon, lat: view.lat };
    const way = ((home.lon - from.lon + 540) % 360 + 360) % 360 - 180;
    const began = performance.now();
    moved = false;
    run((now) => {
      const t = calm.matches ? 1 : clamp((now - began) / 600, 0, 1);
      const ease = 1 - (1 - t) ** 3;
      view.lon = from.lon + way * ease;
      view.lat = from.lat + (home.lat - from.lat) * ease;
      return t < 1;
    });
  }

  let last = null;
  let speed = [0, 0];
  const down = (event) => {
    if (event.button > 0) return;
    cancelAnimationFrame(frame);
    last = { x: event.clientX, y: event.clientY };
    speed = [0, 0];
    canvas.setPointerCapture?.(event.pointerId);
    canvas.style.cursor = 'grabbing';
  };
  const move = (event) => {
    if (!last) return;
    // The slide may be shown larger or smaller than it was drawn
    const k = width / (canvas.getBoundingClientRect().width || width);
    speed = [(event.clientX - last.x) * k, (event.clientY - last.y) * k];
    last = { x: event.clientX, y: event.clientY };
    turnBy(...speed);
    paint();
  };
  const up = () => {
    if (!last) return;
    last = null;
    canvas.style.cursor = 'grab';
    if (calm.matches) return;
    run(() => { speed = speed.map((v) => v * 0.93); turnBy(...speed); return Math.hypot(...speed) > 0.2; });
  };
  const key = (event) => {
    const step = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation(); // otherwise the story would change the slide
    turnBy(...step);
    paint();
  };
  canvas.style.cursor = 'grab';
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('keydown', key);

  if (drawn < 1 && !calm.matches) {
    const began = performance.now();
    run((now) => { drawn = Math.max(drawn, clamp((now - began) / 2200, 0, 1)); return drawn < 1; });
  } else {
    drawn = 1;
  }
  paint();
  document.fonts?.load('800 16px Archivo').then(paint, () => {});
  return { reset, view, destroy() { cancelAnimationFrame(frame); } };
}
