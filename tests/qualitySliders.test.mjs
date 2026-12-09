import test from 'node:test';
import assert from 'node:assert/strict';
import { normalise, presetOf, TREE_REACH } from '../src/lib/three/scene/settings/quality.js';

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

test('grass settings: High draws all the built grass, Low half, values are clamped', () => {
  const high = normalise({});
  assert.equal(high.grassDetail, 'high');
  assert.equal(high.grassDensity, 100);
  assert.equal(normalise({ grassDensity: -5 }).grassDensity, 0);
  assert.equal(normalise({ grassDetail: 'ultra' }).grassDetail, 'high');
  assert.equal(presetOf(normalise({ ...high, grassDensity: 40 })), 'custom');
  const low = normalise({ resolution: '720p', ao: 'off', shadows: 'low', movingShadows: 'off', outlines: 'off', aa: 'auto', textures: 'low' });
  assert.equal(low.grassDetail, 'low');
  assert.equal(low.grassDensity, 50);
});

test('tree settings: High draws every tree full with all its leaves; values are clamped', () => {
  const high = normalise({});
  assert.equal(high.treeDetail, TREE_REACH);
  assert.equal(high.treeLeaves, 100);
  assert.equal(normalise({ treeLeaves: 5 }).treeLeaves, 25);
  assert.equal(normalise({ treeDetail: 9999 }).treeDetail, TREE_REACH);
  assert.equal(normalise({ treeDetail: 123 }).treeDetail, 120);
  assert.equal(presetOf(normalise({ ...high, treeLeaves: 60 })), 'custom');
});

test('blob trees are off in every preset and kept when switched on', () => {
  assert.equal(normalise({}).blobTrees, 'off');
  assert.equal(normalise({ blobTrees: 'on' }).blobTrees, 'on');
  assert.equal(normalise({ blobTrees: 'maybe' }).blobTrees, 'off');
  assert.equal(presetOf(normalise({ blobTrees: 'on' })), 'custom');
});
