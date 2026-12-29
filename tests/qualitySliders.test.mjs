import test from 'node:test';
import assert from 'node:assert/strict';
import {
  changesOf,
  keptForm,
  loadQuality,
  normalise,
  presetNames,
  presetSettings,
  sameMirror,
  sameScene,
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

test("a phone shares Medium's lists of what shows; less in the river leaves only the river's out", () => {
  const phone = presetSettings('phone');
  assert.ok(sameScene(phone) === 'medium' && sameMirror(phone));
  const less = { ...phone, reflectDetail: 15 };
  assert.ok(sameScene(less) === 'medium' && !sameMirror(less));
  const barer = { ...phone, grassDensity: 5 };
  assert.ok(sameScene(barer) === null && !sameMirror(barer));
});

/** The settings are the preset `name`, with nothing changed. */
const isPreset = (settings, name) => assert.deepEqual(settings, presetSettings(name));

test('a moved slider is a change to its preset; the low preset halves the reflection', () => {
  isPreset(normalise({}), 'high');
  const moved = normalise({ reflectTrees: 40 });
  assert.deepEqual([moved.preset, changesOf(moved)], ['high', { reflectTrees: 40 }]);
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
  const lightest = presetSettings('lightest');
  assert.equal(lightest.reflectDetail, 15);
  // Settings saved on Lightest while it was 5 are still Lightest.
  isPreset(normalise({ ...lightest, reflectDetail: 5 }), 'lightest');
});

test('grass settings: High draws all the built grass, Low half, values are clamped', () => {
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

test('tree settings: High draws every group and reflection full; values are clamped', () => {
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
  for (const p of ['lightest', 'low', 'medium', 'high']) {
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
  const order = ['high', 'medium', 'low', 'lightest'].map(presetSettings);
  for (const k of Object.keys(SLIDERS))
    for (let i = 1; i < order.length; i++) assert.ok(order[i][k] <= order[i - 1][k], k);
  assert.deepEqual(
    order.map((q) => q.reflectDetail),
    [100, 50, 25, 15],
  );
  assert.deepEqual(
    order.map((q) => q.clouds),
    ['live', 'baked', 'baked', 'baked'],
  );
});

test("a phone's Medium keeps Medium's trees and grass, and the panel offers it in Medium's place there (the user, 2026-12-26)", () => {
  const [medium, phone] = ['medium', 'phone'].map(presetSettings);
  const changed = Object.keys(medium).filter((k) => medium[k] !== phone[k]);
  assert.deepEqual(changed.sort(), ['aa', 'ao', 'preset', 'reflection', 'resolution', 'textures']);
  isPreset(normalise(phone), 'phone');
  isPreset(normalise({ ...phone, preset: undefined, textures: 'high', ao: 'auto' }), 'phone'); // as it was until 2026-12-28
  assert.deepEqual(presetNames('high', false), ['lightest', 'low', 'medium', 'high']);
  assert.deepEqual(presetNames('phone', true), ['lightest', 'low', 'phone', 'high']);
  assert.ok(presetNames('medium', true).includes('medium'));
  assert.ok(presetNames('phone', false).includes('phone'));
});

/** A save from before 2026-12-27: every value, no preset's name. */
const unnamed = (name, was = {}) => {
  const { preset: _, ...values } = presetSettings(name);
  return { ...values, ...was };
};

test('presets saved before their names were kept are found, as they are now or as they were (the user, 2026-12-27)', () => {
  for (const p of ['lightest', 'low', 'medium', 'phone', 'high']) isPreset(normalise(unnamed(p)), p);
  // As saved on 18 to 21 December.
  isPreset(normalise(unnamed('high', { reflectDetail: 15 })), 'high');
  const live = { clouds: 'live', reflection: 'live', reflectDetail: 15 };
  isPreset(normalise(unnamed('low', live)), 'low');
  isPreset(
    normalise(unnamed('medium', { ...live, movingShadows: 'on', glowSteps: 'halves', bushDetail: 100 })),
    'medium',
  );
});

test("the visitor's own values are kept, on the nearest preset", () => {
  const mine = normalise(unnamed('medium', { clouds: 'live', grassDensity: 60 }));
  assert.deepEqual([mine.preset, changesOf(mine)], ['medium', { clouds: 'live', grassDensity: 60 }]);
  assert.deepEqual(normalise(keptForm(mine)), mine);
  assert.deepEqual(normalise({ preset: 'none', ...unnamed('low') }), presetSettings('low'));
});

test("what is saved is the preset's name and the changes, and an older save is named when it loads", (t) => {
  const kept = new Map([['keringkam.graphics', JSON.stringify(unnamed('high', { reflectDetail: 15 }))]]);
  const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) },
  });
  t.after(() => (was ? Object.defineProperty(globalThis, 'localStorage', was) : delete globalThis.localStorage));
  isPreset(loadQuality(), 'high');
  assert.equal(kept.get('keringkam.graphics'), '{"preset":"high"}');
});
