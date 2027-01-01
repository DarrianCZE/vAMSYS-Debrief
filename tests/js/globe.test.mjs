import assert from 'node:assert/strict';
import test from 'node:test';
import { bestView, place, readLand, routePoints, turnedBy, turner } from '../../public/assets/js/globe-maths.js';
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
