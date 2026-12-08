import test from 'node:test';
import assert from 'node:assert/strict';
import { normalise, presetOf } from '../src/lib/three/scene/settings/quality.js';

test('reflection sliders default to 100 and are kept, clamped and rounded', () => {
  assert.equal(normalise({}).reflectTrees, 100);
  assert.equal(normalise({}).reflectGrass, 100);
  const n = normalise({ reflectTrees: 0, reflectGrass: 47 });
  assert.equal(n.reflectTrees, 0);
  assert.equal(n.reflectGrass, 45);
  assert.equal(normalise({ reflectTrees: 250 }).reflectTrees, 100);
  assert.equal(normalise({ reflectTrees: 'x' }).reflectTrees, 100);
});

test('a moved slider makes the preset custom; the low preset halves the reflection', () => {
  assert.equal(presetOf(normalise({})), 'high');
  assert.equal(presetOf(normalise({ reflectTrees: 40 })), 'custom');
  assert.equal(normalise({ resolution: '720p', ao: 'off', shadows: 'low', movingShadows: 'off', outlines: 'off', aa: 'auto', textures: 'low' }).reflectGrass, 50);
});

test('grass settings: High keeps the grass as designed, Low thins it, values are clamped', () => {
  const high = normalise({});
  assert.equal(high.grassDetail, 'high');
  assert.equal(high.grassDensity, 100);
  assert.equal(high.grassThin, 0);
  assert.equal(normalise({ grassDensity: 0 }).grassDensity, 10);
  assert.equal(normalise({ grassFull: 999 }).grassFull, 300);
  assert.equal(normalise({ grassDetail: 'ultra' }).grassDetail, 'high');
  assert.equal(presetOf(normalise({ ...high, grassThin: 50 })), 'custom');
  const low = normalise({ resolution: '720p', ao: 'off', shadows: 'low', movingShadows: 'off', outlines: 'off', aa: 'auto', textures: 'low' });
  assert.equal(low.grassDetail, 'low');
  assert.ok(low.grassDensity < 100 && low.grassThin > 0);
});
