import assert from 'node:assert/strict';
import test from 'node:test';
import { bestView, firstView, leaning, place, placeAt, readLand, routePoints, turnedBy, turner, zoomRange, zoomedTo } from '../../public/assets/js/globe-maths.js';
import { LAND } from '../../public/assets/js/globe-land.js';

const BOX = { left: 36, right: 354, top: 205, bottom: 545 };
const view = (...airports) => bestView(airports.map(([lon, lat]) => place(lon, lat)), BOX);
const onScreen = (v, [lon, lat]) => {
  const [x, y, z] = turner(v.lon, v.lat)(place(lon, lat));
  return { x: v.x + x * v.scale, y: v.y - y * v.scale, z };
};
const RAD = Math.PI / 180;

const PILOTS = {
  'one short route': [[12, 55], [9, 56]],
  'two airports at the same place': [[12, 55], [12, 55]],
  'short haul': [[12.65, 55.6], [0.1, 51.5], [25.2, 35.3], [18.9, 69.7]],
  'south of the equator': [[151, -34], [145, -38], [153, -27]],
  'across 180 degrees': [[174, -37], [-172, -14], [178, -18]],
  'near the north pole': [[15, 78], [-68, 76], [25, 70]],
  'near the south pole': [[166, -78], [0, -71], [-68, -67]],
};
for (const [name, airports] of Object.entries(PILOTS)) {
  test(`first view, zoomed in: ${name}`, () => {
    const v = view(...airports);
    assert.ok(!v.whole && v.scale <= 1700, 'never closer than the limit');
    assert.ok([v.lon, v.lat, v.x, v.y, v.scale].every(Number.isFinite));
    for (const airport of airports) {
      const p = onScreen(v, airport);
      assert.ok(p.z > 0.04 && p.x >= 35 && p.x <= 355 && p.y >= 204 && p.y <= 546, `${airport} is at ${JSON.stringify(p)}`);
    }
  });
}
const BUTTONS = { left: 322, top: 472 };
const ISLANDS = [[23.9, 37.9], [22.9, 40.5], [25.1, 37.4], [25.5, 36.4], [27.1, 36.8], [28.1, 36.4], [26.9, 37.7], [26.6, 39.1], [25.2, 35.3], [24.1, 35.5], [0.1, 51.5], [2.7, 39.6], [12.2, 41.8], [10, 53.6]];
const covered = (v, airports) => airports.map((a) => onScreen(v, a)).filter((p) => p.x > BUTTONS.left - 12 && p.y > BUTTONS.top - 12);
test('the first view makes room for the zoom buttons, and only if it has to', () => {
  const south = [[24, -34], [10, 50], [28, -26], [31, -30]];
  let [moved, seed] = [0, 11];
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pilots = [...Object.values(PILOTS), ISLANDS, south];
  for (let i = 0; i < 2000; i++) {
    const [lon, lat, wide] = [random() * 360 - 180, random() * 120 - 60, 3 + random() * 40];
    pilots.push(Array.from({ length: 2 + Math.floor(random() * 12) }, () => [lon + (random() - 0.5) * wide, lat + (random() - 0.5) * wide]));
  }
  for (const airports of pilots) {
    const places = airports.map(([lon, lat]) => place(lon, lat));
    const [before, after] = [bestView(places, BOX), firstView(places, BOX, BUTTONS)];
    assert.deepEqual(firstView(places, BOX, null), before, 'without buttons');
    if (before.whole || covered(before, airports).length === 0) assert.deepEqual(after, before);
    else {
      moved++;
      assert.deepEqual(covered(after, airports), [], JSON.stringify(airports));
      for (const airport of airports) { const p = onScreen(after, airport); assert.ok(p.x >= 35 && p.x <= 355 && p.y >= 204 && p.y <= 546); }
    }
  }
  assert.ok(moved > 50, `${moved} views had to move`);
});
test('zooming: from the first view to 500 nautical miles, in equal steps', () => {
  for (const airports of [...Object.values(PILOTS), ISLANDS, [[0, 0], [90, 0], [180, 0], [-90, 0]]]) {
    const home = view(...airports);
    const { furthest, closest, step } = zoomRange(home, 390);
    const presses = Math.log(closest / furthest) / Math.log(step);
    assert.equal(furthest, home.scale, 'never smaller than the first view');
    assert.ok(Math.abs(presses - Math.round(presses)) < 1e-9 && presses > 0.5, 'whole steps');
    if (closest > home.scale * 1.2501) assert.ok(Math.abs(390 / closest / RAD * 60 - 500) < 1e-6);
  }
});
test('zooming keeps the place under the fingers, and the globe stays tilted', () => {
  const middle = [195, 366];
  for (const airports of [PILOTS['short haul'], PILOTS['south of the equator'], ISLANDS, [[0, 0], [90, 0], [180, 0], [-90, 0]]]) {
    const home = view(...airports);
    const lie = leaning(home, middle);
    const { closest } = zoomRange(home, 390);
    for (const [x, y] of [middle, [120, 420], [280, 300]]) {
      const at = placeAt(home, x, y);
      let v = home;
      for (let scale = home.scale; scale <= closest; scale *= 1.1) {
        v = zoomedTo(v, scale, at, x, y, lie);
        const turn = turner(v.lon, v.lat)(at);
        assert.ok(turn[2] > 0 && [v.lon, v.lat, v.x, v.y].every(Number.isFinite));
        if (Math.abs(v.lat) < 84.9) assert.ok(Math.hypot(v.x + turn[0] * scale - x, v.y - turn[1] * scale - y) < 0.5, `${JSON.stringify(airports[0])} moved away from the finger`);
      }
      // Seen from directly above, the middle of the globe would be in the middle of the screen.
      assert.ok(Math.hypot(v.x - middle[0], v.y - middle[1]) / v.scale > 0.6, 'great circles would look straight');
    }
  }
});
test('first view of worldwide pilots: the whole globe, always with the main base', () => {
  const far = [[0, 40], [180, -40]];
  const worlds = [far, [...far].reverse(), [[0, 90], [0, -90]], [[0, 0], [90, 0], [180, 0], [-90, 0]], [[-100, 30], [100, 10], [110, 20], [120, 0], [130, 30]]];
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 3000; i++) worlds.push(Array.from({ length: 2 + Math.floor(random() * 8) }, () => [random() * 360 - 180, random() * 180 - 90]));
  for (const airports of worlds) {
    const v = view(...airports);
    if (!v.whole) continue;
    assert.ok(onScreen(v, airports[0]).z > 0.1, `${JSON.stringify(airports)} hides the main base`);
    assert.ok(v.x - v.scale > 0 && v.x + v.scale < 390 && Math.abs(v.lat) <= 85);
  }
});
test('routes are great circles: the shortest way, all on one plane, and raised in the middle', () => {
  const pairs = [[[12, 55], [-74, 41]], [[170, 60], [-160, 65]], [[0, 89], [180, 89]], [[0, 40], [180, -40]], [[0, 90], [0, -90]], [[12, 55], [12.0001, 55]], [[5, 5], [5, 5]]];
  for (const [from, to] of pairs) {
    const [a, b] = [place(...from), place(...to)];
    const points = routePoints(a, b);
    const gap = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
    assert.ok(gap(points[0].at, a) < 1e-6 && gap(points.at(-1).at, b) < 2e-4, `${from} to ${to} has the wrong ends`);
    for (const { at, height } of points) assert.ok(Math.abs(Math.hypot(...at) - 1) < 1e-6 && height >= 1 && height < 1.18);
    const steps = points.slice(1).map((p, i) => gap(p.at, points[i].at));
    assert.ok(Math.max(...steps) - Math.min(...steps) < 1e-6, 'the same pace all the way');
    const angle = Math.acos(Math.max(-1, Math.min(1, a.reduce((sum, v, i) => sum + v * b[i], 0))));
    assert.ok(Math.abs(2 * Math.asin(steps[0] / 2) * 48 - angle) < 1e-3, 'the shortest way');
    assert.deepEqual(routePoints(a, b), points, 'always the same');
  }
  assert.ok(routePoints(place(0, 0), place(90, 0))[24].height > 1.15);
});
test('turning follows the finger and never goes over a pole', () => {
  const start = { lon: 0, lat: 0, scale: 100, x: 0, y: 0 };
  assert.ok(Math.abs(turnedBy(start, 100 * RAD, 0).lon + 1) < 1e-9);
  assert.equal(turnedBy(start, 0, 9999).lat, 85);
  assert.equal(turnedBy(start, 0, -9999).lat, -85);
});
test('the land is complete', () => {
  const land = readLand(LAND);
  assert.ok(land.length > 100 && land.every((ring) => ring.length > 2 && ring.flat().every(Number.isFinite)));
});
