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
