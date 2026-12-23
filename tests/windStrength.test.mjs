import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWindClock } from '../src/lib/three/scene/wind/clock.js';

function strongestPush(sine, strength) {
  const river = { uWind: { value: new THREE.Vector2(1, 0) }, uWindStrength: { value: 0.5 } };
  const clock = createWindClock({
    river,
    setRiver: (s) => (river.uWindStrength.value = s),
    on: true,
    control: { sine, strength: 0.5, lean: 1, pickup: 0.5, curtains: 1 },
  });
  clock.setControl({ sine, strength });
  let most = 0;
  for (let t = 0; t < 30; t += 1 / 30) {
    clock.update(t);
    if (t > 20) most = Math.max(most, clock.strengthAt(0, 0));
  }
  clock.dispose();
  return most;
}

test('the wind strength sets how hard the sine breeze pushes', () => {
  const [calm, middle, strong] = [0.2, 0.5, 0.85].map((s) => strongestPush(true, s));
  assert.ok(Math.abs(middle - 1) < 0.01); // as the sine was before
  assert.ok(calm < 0.6 && strong > 1.5);
});

test('the steady wind holds the strength it is given', () => {
  for (const s of [0.2, 0.85]) assert.ok(Math.abs(strongestPush(false, s) - s) < 0.01);
});
