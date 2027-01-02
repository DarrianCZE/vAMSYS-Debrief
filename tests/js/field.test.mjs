// "You and the airline": the field of aircraft, and the sentence around its number.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrangeField } from '../../public/assets/js/field.js';
import { curveHeight } from '../../public/assets/js/layout.js';
import { createTexts } from '../../public/assets/js/texts.js';

const rise = curveHeight([0, 130, 270, 390], [0, -6, -32, -90]);

test('the field has exactly as many aircraft as the sentence says, and none covers another', () => {
  for (const height of [150, 170, 220, 400]) {
    for (let number = 2; number <= 200; number++) {
      const bottom = 480 + height;
      const field = arrangeField(number, { width: 390, top: (x) => 480 + rise(x), bottom, zoom: 1 });
      const where = `${number} aircraft, ${height} high`;
      assert.ok(field, where);
      assert.equal(field.others.length, number - 1, where);
      const size = field.scale / 0.0237;
      const all = [...field.others, field.own];
      for (const [x, y] of all) assert.ok(x - size * 0.4 > 0 && x + size * 0.4 < 390 && y > 480 + rise(x) && y < bottom, `${where}: ${x}, ${y} is outside`);
      for (const [x, y] of field.others) assert.ok(Math.hypot(x - field.own[0], y - field.own[1]) > size * 1.19, `${where}: too close to the pilot's own one`);
      for (let i = 0; i < field.others.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(field.others[i][0] - field.others[j][0], field.others[i][1] - field.others[j][1]) > size * 0.9, `${where}: two at the same place`);
      if (number < 8) assert.ok(field.others.every(([x, y]) => Math.abs(y - rise(x) - (field.own[1] - rise(field.own[0]))) < 0.1), `${where}: one row`);
    }
  }
  assert.equal(arrangeField(200, { width: 390, top: () => 480, bottom: 490, zoom: 1 }), null, 'no room at all');
});

test('a sentence can be split at its number, wherever it stands', () => {
  const texts = { end: 'Of all {year} flights at {va_name}, yours were 1 in {count}', start: '{count} at {va_name}', none: 'No number', many: { one: 'one {count} x', other: 'more {count} y' } };
  const { around } = createTexts(texts, 'en');
  const values = { count: 84, year: 2026, va_name: 'Air 84 {count}' };
  assert.deepEqual(around('end', 'count', values), ['Of all 2026 flights at Air 84 {count}, yours were 1 in ', '']);
  assert.deepEqual(around('start', 'count', values), ['', ' at Air 84 {count}'], 'a name with digits or brackets changes nothing');
  assert.deepEqual(around('none', 'count', values), ['No number', '']);
  assert.deepEqual([around('many', 'count', { count: 1 }), around('many', 'count', { count: 2 })], [['one ', ' x'], ['more ', ' y']]);
});
