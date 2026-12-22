import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TIMES,
  atTime,
  mergeLook,
  normaliseLook,
  timeNear,
  withSetting,
} from '../src/lib/three/scene/settings/look.js';

test('each time of day keeps its own light', () => {
  let look = normaliseLook();
  assert.equal(look.hour, TIMES.noon.hour);
  const noon = look.brightness;
  look = withSetting(atTime(look, 'morning'), 'brightness', -1);
  assert.equal(look.brightness, -1);
  assert.equal(atTime(look, 'noon').brightness, noon);
  assert.equal(atTime(atTime(look, 'late'), 'morning').brightness, -1);
});

test('the wind and switches stay the same all day', () => {
  const look = withSetting(atTime(normaliseLook(), 'morning'), 'lean', 3);
  assert.equal(atTime(look, 'late').lean, 3);
});

test('a look saved with any hour opens at the nearest time', () => {
  assert.equal(normaliseLook({ hour: 9.25 }).hour, TIMES.lateMorning.hour);
  assert.equal(timeNear(14.75), 'afternoon');
});

test('a look from before the times keeps its sliders at every time', () => {
  const look = normaliseLook({ hour: 12, bloom: 0.2 });
  for (const name of Object.keys(TIMES)) assert.equal(look.times[name].bloom, 0.2);
});

test('a saved look comes back the same, and bad values are put right', () => {
  const look = withSetting(atTime(normaliseLook(), 'late'), 'clouds', 0.3);
  assert.deepEqual(normaliseLook(JSON.parse(JSON.stringify({ ...look }))), look);
  assert.equal(normaliseLook({ times: { late: { brightness: 9 } } }).times.late.brightness, 2);
});

test('an import changes only the times it names; an old file changes them all', () => {
  const look = normaliseLook();
  const one = mergeLook(look, { times: { late: { rays: 0.1 } } });
  assert.equal(one.times.late.rays, 0.1);
  assert.equal(one.times.noon.rays, look.times.noon.rays);
  const all = mergeLook(look, { rays: 0.9 });
  assert.equal(all.rays, 0.9);
  assert.equal(all.times.morning.rays, 0.9);
});

test('the slider stops at 8, 10, 12, 2:30 and 5, in order', () => {
  assert.deepEqual(
    Object.values(TIMES).map((t) => t.hour),
    [8, 10, 12, 14.5, 17],
  );
});
