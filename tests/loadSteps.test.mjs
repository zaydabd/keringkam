import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { settleScene, warmAndFree } from '../src/lib/three/scene/stage/loadSteps.js';
import { waysDrawn } from '../src/lib/three/scene/stage/warmShaders.js';

/** Runs the load steps on stand-ins that only write down when they are called. */
async function order({ live = false, destroyed = false } = {}) {
  const calls = [];
  const says = (name) => () => void calls.push(name);
  const landscape = { prune: says('join outside'), release: says('free') };
  settleScene({
    live,
    applySettings: says('settings'),
    landscape,
    house: { prunePlants: says('join room') },
    viewCull: { rescan: says('measure') },
    skipInk: says('skip ink'),
    inkTrim: { swap: (on) => calls.push(`outlines ${on}`) },
    wind: { patchOverrides: says('wind') },
    outline: { overrides: [] },
  });
  const drawable = await warmAndFree({
    live,
    landscape,
    isDestroyed: () => destroyed,
    warm: async () => void calls.push('shaders'),
    onWarm: says('warm'),
  });
  return { calls, drawable };
}

const MEASURE = ['measure', 'skip ink', 'outlines true', 'outlines false', 'wind', 'shaders'];

test('the plants are joined after the settings, scored after the join, and freed last', async () => {
  const { calls, drawable } = await order();
  assert.deepEqual(calls, ['settings', 'join outside', 'join room', ...MEASURE, 'warm', 'free']);
  assert.equal(drawable, true);
});

test('with Debug on nothing is joined or freed, so the settings can still change', async () => {
  const { calls } = await order({ live: true });
  assert.deepEqual(calls, ['settings', ...MEASURE, 'warm']);
});

test('a scene destroyed while its shaders build is not freed or drawn', async () => {
  const { calls, drawable } = await order({ destroyed: true });
  assert.equal(drawable, false);
  assert.ok(!calls.includes('free'));
});

test('a mesh is made ready in every way it is drawn, and left as it was', () => {
  const [own, twin, ink, mask] = Array.from({ length: 4 }, () => new THREE.MeshBasicMaterial());
  const [chair, sign] = [new THREE.Mesh(undefined, own), new THREE.Mesh(undefined, own)];
  chair.castShadow = true;
  chair.customDepthMaterial = twin;
  sign.layers.set(1); // the ink's lines leave it out
  const lit = new THREE.Scene();
  lit.fog = new THREE.Fog('#fff');
  const haze = lit.fog;
  const eye = new THREE.PerspectiveCamera();
  const overrides = [
    { material: ink, layer: 0 },
    { material: mask, layer: 1 },
  ];
  const seen = [];
  for (const run of waysDrawn([chair, sign], eye, { overrides, lit }))
    run((objects) => seen.push([objects, objects[0].material, eye.layers.mask, !!lit.fog]));
  assert.deepEqual(seen, [
    [[chair, sign], own, -1, true],
    [[chair], ink, 1, true],
    [[sign], mask, 2, true],
    [[chair], twin, -1, false],
  ]);
  assert.deepEqual([chair.material, sign.material, lit.fog], [own, own, haze]);
  assert.equal(twin.side, THREE.BackSide); // as three casts a front side
});
