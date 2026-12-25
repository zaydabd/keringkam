import test from 'node:test';
import assert from 'node:assert/strict';
import { litLook, normaliseLook, pickTime, TIMES } from '../src/lib/three/scene/settings/look.js';
import { bank, drift, WINDOW_SNOW } from '../src/lib/three/scene/house/windowSnow.js';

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

const points = (g) => {
  const p = g.attributes.position;
  return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]);
};
const top = (list) => Math.max(...list.map(([, y]) => y));

test('the snow on a window rail is heaped up in its corners and covers the rail all along', () => {
  const all = points(bank(1.1, WINDOW_SNOW.rail, 1));
  assert.ok(top(all.filter(([x]) => x < 0.02)) > 0.12);
  for (let x = 0.05; x < 1.1; x += 0.1) assert.ok(top(all.filter((p) => Math.abs(p[0] - x) < 0.03)) > 0.04);
});

test('the drift inside a window faces up and ends under the floor', () => {
  const g = drift(1.1, WINDOW_SNOW.floor, 2);
  const all = points(g);
  const far = Math.max(...all.map(([, , z]) => z));
  assert.ok(top(all) < 0.2);
  assert.ok(top(all.filter(([, , z]) => z === far)) < 0);
  assert.ok(g.attributes.normal.getY(Math.floor(all.length / 2)) > 0);
});
