import test from 'node:test';
import assert from 'node:assert/strict';
import { litLook, normaliseLook, pickTime, TIMES } from '../src/lib/three/scene/settings/look.js';

test('snow is off until it is turned on, and stays as saved', () => {
  assert.equal(normaliseLook().snow, false);
  assert.equal(normaliseLook({ snow: true }).snow, true);
  assert.equal(normaliseLook().tones, true); // the other switches still start on
});

test('a look without snow is drawn as it is', () => {
  const look = normaliseLook();
  assert.equal(litLook(look), look);
});

test('a snowy day is cloudy and never brighter than the time of day, and changes no slider', () => {
  for (const name of Object.keys(TIMES)) {
    const look = pickTime(normaliseLook({ snow: true }), name);
    const before = structuredClone(look);
    const lit = litLook(look);
    assert.ok(lit.clouds >= 0.8 && lit.clouds <= 1);
    assert.ok(lit.brightness <= look.brightness && lit.rays <= look.rays && lit.bloom <= look.bloom);
    assert.deepEqual(look, before);
  }
});
