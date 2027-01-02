// The maths of the globe: no drawing and no browser, so it can be tested on its own.
// Places are unit vectors: x to the right (90° east), y to the north pole, z to 0°, 0°.

const RAD = Math.PI / 180;
export const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => {
  const length = Math.hypot(...v) || 1;
  return v.map((x) => x / length);
};
const angleBetween = (a, b) => Math.acos(clamp(dot(a, b), -1, 1));

export const place = (lon, lat) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
const degrees = ([x, y, z]) => ({ lon: Math.atan2(x, z) / RAD, lat: Math.asin(clamp(y, -1, 1)) / RAD });

export const readLand = (text) => text.split(';').map((ring) => {
  let x = 0;
  let y = 0;
  return ring.split(' ').map((pair) => {
    const [dx, dy] = pair.split(',').map(Number);
    x += dx;
    y += dy;
    return place(x / 10, y / 10);
  });
});

/** Turns a place into screen directions: x to the right, y up, z towards the viewer. */
export function turner(lon, lat) {
  const [sl, cl, sp, cp] = [Math.sin(lon * RAD), Math.cos(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD)];
  return ([x, y, z]) => {
    const front = x * sl + z * cl;
    return [x * cl - z * sl, y * cp - front * sp, y * sp + front * cp];
  };
}

/** The same, for a distance dragged on the screen. */
export const turnedBy = (view, dx, dy) => ({
  ...view,
  lon: view.lon - dx / view.scale / RAD,
  lat: clamp(view.lat + dy / view.scale / RAD, -85, 85),
});

const LIMB = 78; // how far from the middle of the globe the main base may be, in degrees

/** With airports all over the world, the main base could be on the far side. Turn just far enough. */
function withBase(view, base) {
  const middle = place(view.lon, view.lat);
  const away = angleBetween(middle, base) / RAD;
  if (away <= LIMB) return view;
  const part = (away - LIMB) / away;
  const turned = arc(middle, base)(part);
  const { lon, lat } = degrees(turned);
  return { ...view, lon, lat: clamp(lat, -85, 85) };
}

/**
 * The view that shows the pilot's airports best.
 * The globe is seen at an angle, because great circles look straight from directly above.
 *
 * @param places the airports, the main base first
 * @param box    the free space for them on the screen
 */
export function bestView(places, box) {
  const middle = unit(places.reduce((sum, p) => sum.map((v, i) => v + p[i]), [0, 0, 0]));
  const { lon, lat } = degrees(middle);
  const spread = Math.max(...places.map((p) => angleBetween(p, middle))) / RAD;
  const side = lat < 0 ? -1 : 1;
  const [centreX, centreY] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
  if (spread > 40) {
    const scale = Math.min((box.bottom - box.top) / 2 + 14, (box.right - box.left) / 2 + 25);
    return withBase({ lon, lat: side * Math.min(Math.abs(lat), 24), x: centreX, y: centreY - 1, scale, whole: true }, places[0]);
  }

  let view;
  for (let tilt = 40; tilt <= 62; tilt += 2) {
    view = { lon: lon - 14, lat: clamp(lat - side * tilt, -80, 80), whole: false };
    const seen = places.map(turner(view.lon, view.lat));
    const [xs, ys] = [seen.map((p) => p[0]), seen.map((p) => -p[1])];
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    view.scale = Math.min((box.right - box.left) / (right - left), (box.bottom - box.top) / (bottom - top), 1700);
    view.x = centreX - ((left + right) / 2) * view.scale;
    view.y = centreY - ((top + bottom) / 2) * view.scale;
    // The edge of the globe must not run through the heading.
    const edge = view.y - view.scale;
    if (edge < -6 || edge > box.top - 33) break;
  }
  return view;
}

/** The great circle from a to b, as a function of the part flown, from 0 to 1. */
function arc(a, b) {
  const angle = angleBetween(a, b);
  if (Math.PI - angle < 1e-4) {
    // Exactly opposite: every direction is equally short. Always take the one over the north.
    const up = Math.abs(a[1]) > 0.999 ? [0, 0, 1] : [0, 1, 0];
    const over = unit(up.map((v, i) => v - a[i] * dot(up, a)));
    return (part) => a.map((v, i) => v * Math.cos(part * Math.PI) + over[i] * Math.sin(part * Math.PI));
  }
  const s = Math.sin(angle) || 1;
  return (part) => (angle === 0 ? a : a.map((v, i) => (v * Math.sin((1 - part) * angle) + b[i] * Math.sin(part * angle)) / s));
}

const STEPS = 48;
/** A route as points over the ground, raised like a flight, so that its curve can be seen. */
export function routePoints(a, b) {
  const at = arc(a, b);
  const height = 0.17 * (1 - Math.exp(-1.7 * angleBetween(a, b)));
  return Array.from({ length: STEPS + 1 }, (_, i) => ({ at: at(i / STEPS), height: 1 + height * Math.sin((Math.PI * i) / STEPS) }));
}

/** Whether a point on the screen is on the globe. */
export const isOnGlobe = (view, x, y) => Math.hypot(x - view.x, y - view.y) <= view.scale;

// --- Zooming ----------------------------------------------------------------------------------

const NAUTICAL_MILE = Math.PI / 10800; // as an angle
const CLOSEST = 500; // nautical miles from the left to the right edge
export const STEP = 1.6; // about how much closer one press of a button goes

/** The place under a point of the screen. Beside the globe, the nearest one on its edge. */
export function placeAt(view, x, y) {
  let [u, v] = [(x - view.x) / view.scale, (view.y - y) / view.scale];
  const away = Math.hypot(u, v);
  if (away > 0.98) [u, v] = [(u / away) * 0.98, (v / away) * 0.98];
  const z = Math.sqrt(1 - u * u - v * v);
  const [sp, cp, sl, cl] = [Math.sin(view.lat * RAD), Math.cos(view.lat * RAD), Math.sin(view.lon * RAD), Math.cos(view.lon * RAD)];
  const front = z * cp - v * sp;
  return [u * cl + front * sl, v * cp + z * sp, front * cl - u * sl];
}

/**
 * The view at another scale, turned so that a place is at a point of the screen.
 * lie() says where the middle of the globe is at that scale.
 */
export function zoomedTo(view, scale, at, x, y, lie) {
  view = { ...view, ...lie(scale) };
  let [u, v] = [(x - view.x) / scale, (view.y - y) / scale];
  const away = Math.hypot(u, v);
  if (away > 0.98) [u, v] = [(u / away) * 0.98, (v / away) * 0.98];
  const { lon, lat } = degrees(at);
  const across = Math.asin(clamp(u / Math.max(0.02, Math.cos(lat * RAD)), -1, 1));
  const [up, front] = [Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(across)];
  const turn = Math.acos(clamp(v / Math.hypot(up, front), -1, 1));
  const lean = Math.atan2(front, up);
  const facing = [turn - lean, -turn - lean].map((a) => Math.atan2(Math.sin(a), Math.cos(a)));
  const depth = (a) => up * Math.sin(a) + front * Math.cos(a);
  const tilt = depth(facing[0]) > depth(facing[1]) ? facing[0] : facing[1];
  return { ...view, scale, lon: lon - across / RAD, lat: clamp(tilt / RAD, -85, 85) };
}

/**
 * Where the middle of the globe is, as a function of the scale. Seen from directly above, great circles look straight.
 * So while zooming in, the globe stays tilted like in the first view, or leans over when that showed the whole globe.
 */
export function leaning(home, [x, y]) {
  const [across, down] = [(home.x - x) / home.scale, (home.y - y) / home.scale];
  const side = down < -0.1 ? -1 : 1;
  const [toAcross, toDown] = [Math.abs(across) < 0.2 ? -0.25 : clamp(across, -0.4, 0.4), side * clamp(Math.abs(down), 0.68, 0.8)];
  return (scale) => {
    const part = clamp(Math.log(scale / home.scale) / Math.log(STEP ** 2), 0, 1);
    return { x: x + (across + (toAcross - across) * part) * scale, y: y + (down + (toDown - down) * part) * scale };
  };
}

/** From the first view to the closest one, in equal steps, so that the last press isn't a tiny one. */
export function zoomRange(home, width) {
  const closest = Math.max(home.scale * 1.25, width / (CLOSEST * NAUTICAL_MILE));
  const steps = Math.max(1, Math.round(Math.log(closest / home.scale) / Math.log(STEP)));
  return { furthest: home.scale, closest, step: (closest / home.scale) ** (1 / steps) };
}

/** The first view. Airports under the zoom buttons couldn't be seen, so the map then makes room for them. */
export function firstView(places, box, buttons) {
  const view = bestView(places, box);
  if (!buttons || view.whole) return view;
  const covers = (v) => places.map(turner(v.lon, v.lat)).some(([x, y]) => v.x + x * v.scale > buttons.left - 12 && v.y - y * v.scale > buttons.top - 12);
  if (!covers(view)) return view;
  const options = [{ ...box, right: buttons.left - 14 }, { ...box, bottom: buttons.top - 14 }].map((b) => bestView(places, b)).filter((v) => !covers(v));
  return options.sort((a, b) => b.scale - a.scale)[0] ?? view;
}
