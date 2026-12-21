import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalise,
  presetOf,
  presetSettings,
  GROUPS,
  OPTIONS,
  SLIDERS,
} from '../src/lib/three/scene/settings/quality.js';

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
  assert.equal(
    normalise({
      resolution: '720p',
      ao: 'off',
      shadows: 'low',
      movingShadows: 'off',
      outlines: 'off',
      aa: 'auto',
      textures: 'low',
    }).reflectGrass,
    50,
  );
});

test('grass settings: High draws all the built grass, Low half, values are clamped', () => {
  const high = normalise({});
  assert.equal(high.grassDetail, 'high');
  assert.equal(high.grassDensity, 100);
  assert.equal(normalise({ grassDensity: -5 }).grassDensity, 0);
  assert.equal(normalise({ grassDetail: 'ultra' }).grassDetail, 'high');
  assert.equal(presetOf(normalise({ ...high, grassDensity: 40 })), 'custom');
  const low = normalise({
    resolution: '720p',
    ao: 'off',
    shadows: 'low',
    movingShadows: 'off',
    outlines: 'off',
    aa: 'auto',
    textures: 'low',
  });
  assert.equal(low.grassDetail, 'low');
  assert.equal(low.grassDensity, 50);
});

test('tree settings: High draws every group full, with the blob trees; values are clamped', () => {
  const high = normalise({});
  assert.equal(high.treeFurthest, 100);
  assert.equal(high.blobTrees, 'on');
  assert.equal(high.keptTrees, 100);
  assert.equal(high.bushDetail, 100);
  assert.equal(high.branchDetail, 0); // the Kuching trees' branches by their size on screen (the user, 2026-12-15)
  assert.equal(high.mirrorBranches, 'off'); // no tree branches in the river (the user, 2026-12-15)
  assert.equal(high.reflectDetail, 5); // about 50k triangles in the river (the user, 2026-12-15)
  assert.equal(normalise({ branchDetail: 47 }).branchDetail, 50);
  assert.equal(high.inkDetail, 100);
  assert.equal(normalise({ treeFurthest: -5 }).treeFurthest, 0);
  assert.equal(normalise({ keptTrees: 9999 }).keptTrees, 100);
  assert.equal(normalise({ bushDetail: 47 }).bushDetail, 45);
  assert.equal(normalise({ blobTrees: 'maybe' }).blobTrees, 'on');
  assert.equal(presetOf(normalise({ ...high, treeFurthest: 60 })), 'custom');
});

test('every setting is in exactly one Graphics panel section', () => {
  const listed = GROUPS.flatMap((g) => g.keys);
  assert.deepEqual([...listed].sort(), [...Object.keys(OPTIONS), ...Object.keys(SLIDERS)].sort());
});

test('the map groups are the only tree rule: no distance falloff, tree-groups switch or leaf tightness (the tidy-up, 2026-12-18)', () => {
  for (const k of ['treeFull', 'treeGroups', 'leafTight']) assert.ok(!(k in OPTIONS) && !(k in SLIDERS), k);
  // Settings saved before the tidy-up still load: the old keys are dropped.
  const old = normalise({ treeGroups: 'on', treeFull: 0, leafTight: 100, keptTrees: 70 });
  assert.equal(old.keptTrees, 70);
  assert.ok(!('treeGroups' in old) && !('treeFull' in old));
  // Each preset's groups: a group behind is never set finer than the one in front.
  for (const p of ['lightest', 'low', 'medium', 'high']) {
    const q = presetSettings(p);
    assert.ok(q.keptTrees >= q.bushDetail && q.bushDetail >= q.treeFurthest, p);
  }
});
