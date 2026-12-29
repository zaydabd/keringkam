import test from 'node:test';
import assert from 'node:assert/strict';
import {
  changesOf,
  fromKept,
  keptForm,
  loadQuality,
  normalise,
  presetSettings,
  sameMirror,
  sameScene,
  GROUPS,
  OPTIONS,
  PRESETS,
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

test("High shares Medium's lists of what shows; less in the river leaves only the river's out", () => {
  const high = presetSettings('high');
  assert.ok(sameScene(high) === 'medium' && sameMirror(high));
  const less = { ...high, reflectDetail: 15 };
  assert.ok(sameScene(less) === 'medium' && !sameMirror(less));
  const barer = { ...high, grassDensity: 5 };
  assert.ok(sameScene(barer) === null && !sameMirror(barer));
});

/** The settings are the preset `name`, with nothing changed. */
const isPreset = (settings, name) => assert.deepEqual(settings, presetSettings(name));

test('a moved slider is a change to its preset; the low preset halves the reflection', () => {
  isPreset(normalise({}), 'veryHigh');
  const moved = normalise({ reflectTrees: 40 });
  assert.deepEqual([moved.preset, changesOf(moved)], ['veryHigh', { reflectTrees: 40 }]);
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

test('reflection detail never goes under 15 (the user, 2026-12-23)', () => {
  const low = presetSettings('low');
  assert.equal(low.reflectDetail, 15);
  // Settings saved on it while it was 5 are still Low.
  isPreset(normalise({ ...low, reflectDetail: 5 }), 'low');
});

test('grass settings: Very High draws all the built grass, Low half, values are clamped', () => {
  const high = normalise({});
  assert.equal(high.grassDetail, 'high');
  assert.equal(high.grassDensity, 100);
  assert.equal(normalise({ grassDensity: -5 }).grassDensity, 0);
  assert.equal(normalise({ grassDetail: 'ultra' }).grassDetail, 'high');
  assert.deepEqual(changesOf(normalise({ ...high, grassDensity: 40 })), { grassDensity: 40 });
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

test('tree settings: Very High draws every group and reflection full; values are clamped', () => {
  const high = normalise({});
  assert.equal(high.treeFurthest, 100);
  assert.equal(high.keptTrees, 100);
  assert.equal(high.bushDetail, 100);
  assert.equal(high.reflectDetail, 100);
  assert.equal(normalise({ treeFurthest: -5 }).treeFurthest, 0);
  assert.equal(normalise({ keptTrees: 9999 }).keptTrees, 100);
  assert.equal(normalise({ bushDetail: 47 }).bushDetail, 45);
  assert.deepEqual(changesOf(normalise({ ...high, treeFurthest: 60 })), { treeFurthest: 60 });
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
  for (const p of Object.keys(PRESETS)) {
    const q = presetSettings(p);
    assert.ok(q.keptTrees >= q.bushDetail && q.bushDetail >= q.treeFurthest, p);
  }
});

test('the redundant settings are gone, and settings saved with them still load (the user, 2026-12-22)', () => {
  const gone = {
    compactPlants: 'on',
    mirrorBranches: 'on',
    blobTrees: 'on',
    inkDetail: 40,
    branchReach: 50,
    branchDetail: 100,
  };
  for (const k of Object.keys(gone)) assert.ok(!(k in OPTIONS) && !(k in SLIDERS), k);
  const old = normalise({ ...presetSettings('low'), ...gone });
  isPreset(old, 'low');
  for (const k of Object.keys(gone)) assert.ok(!(k in old), k);
});

test('each preset is no finer than the one above it (the user, 2026-12-22)', () => {
  const order = ['veryHigh', 'high', 'medium', 'low'].map(presetSettings);
  for (const k of Object.keys(SLIDERS))
    for (let i = 1; i < order.length; i++) assert.ok(order[i][k] <= order[i - 1][k], k);
  assert.deepEqual(
    order.map((q) => q.reflectDetail),
    [100, 50, 50, 15],
  );
  assert.deepEqual(
    order.map((q) => q.clouds),
    ['live', 'baked', 'baked', 'baked'],
  );
});

test('four presets, on every device, Medium with the trees and grass of High (the user, 2026-12-29)', () => {
  assert.deepEqual(
    Object.values(PRESETS).map((p) => p.label),
    ['Low', 'Medium', 'High', 'Very High'],
  );
  const [medium, high] = ['medium', 'high'].map(presetSettings);
  const changed = Object.keys(high).filter((k) => high[k] !== medium[k]);
  assert.deepEqual(changed.sort(), ['aa', 'ao', 'preset', 'reflection', 'resolution', 'textures']);
});

test('a preset saved under its older name keeps its picture (2026-12-29)', () => {
  const today = { lightest: 'low', low: 'low', phone: 'medium', medium: 'high', high: 'veryHigh' };
  for (const [was, now] of Object.entries(today)) {
    isPreset(fromKept({ preset: was }), now);
    assert.deepEqual(changesOf(fromKept({ preset: was, grassDensity: 35 })), { grassDensity: 35 }, was);
  }
  for (const p of Object.keys(PRESETS)) isPreset(fromKept(keptForm(presetSettings(p))), p);
});

/** A save from before 2026-12-27: every value, no preset's name. */
const unnamed = (name, was = {}) => {
  const { preset: _, ...values } = presetSettings(name);
  return { ...values, ...was };
};

test('presets saved before their names were kept are found, as they are now or as they were (the user, 2026-12-27)', () => {
  for (const p of Object.keys(PRESETS)) isPreset(normalise(unnamed(p)), p);
  // As saved on 18 to 21 December.
  isPreset(normalise(unnamed('veryHigh', { reflectDetail: 15 })), 'veryHigh');
  isPreset(normalise(unnamed('medium', { textures: 'high', ao: 'auto' })), 'medium');
  const live = { clouds: 'live', reflection: 'live', reflectDetail: 15 };
  const oldLow = { resolution: '720p', aa: 'auto', reflectDetail: 25, bushDetail: 50, sunRays: 'on' };
  isPreset(normalise(unnamed('low', oldLow)), 'low');
  isPreset(normalise(unnamed('low', { ...oldLow, ...live })), 'low');
  isPreset(normalise(unnamed('high', { ...live, movingShadows: 'on', glowSteps: 'halves', bushDetail: 100 })), 'high');
});

test("the visitor's own values are kept, on the nearest preset", () => {
  const mine = normalise(unnamed('high', { clouds: 'live', grassDensity: 60 }));
  assert.deepEqual([mine.preset, changesOf(mine)], ['high', { clouds: 'live', grassDensity: 60 }]);
  assert.deepEqual(fromKept(keptForm(mine)), mine);
  assert.deepEqual(normalise({ preset: 'none', ...unnamed('low') }), presetSettings('low'));
});

test("what is saved is the preset's name and the changes, and an older save is named when it loads", (t) => {
  const kept = new Map([['keringkam.graphics', JSON.stringify(unnamed('veryHigh', { reflectDetail: 15 }))]]);
  const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) },
  });
  t.after(() => (was ? Object.defineProperty(globalThis, 'localStorage', was) : delete globalThis.localStorage));
  isPreset(loadQuality(), 'veryHigh');
  assert.equal(kept.get('keringkam.graphics'), '{"version":2,"preset":"veryHigh"}');
  // One named before 2026-12-29 is renamed once, and only once.
  kept.set('keringkam.graphics', '{"preset":"medium"}');
  for (let i = 0; i < 2; i++) isPreset(loadQuality(), 'high');
});
