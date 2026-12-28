import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { partCount } from '../src/lib/three/geometry/parts.js';
import { createMirrorTrim } from '../src/lib/three/scene/style/mirrorTrim.js';

const LAYER = 3;
const plant = (n) => {
  const g = new THREE.CylinderGeometry(0.1, 0.1, 5, n).toNonIndexed();
  g.clearGroups();
  const count = g.attributes.position.count;
  g.setAttribute('windRoot', new THREE.BufferAttribute(new Float32Array(count * 4), 4));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
};

test('the lowest reflection detail still keeps the trunks whole', () => {
  const root = new THREE.Group();
  const trunk = plant(8),
    other = plant(40);
  trunk.layers.set(LAYER); // the reflection's own copy
  other.layers.enable(LAYER); // drawn in the view too
  root.add(trunk, other);
  const trim = createMirrorTrim(root, { layer: LAYER, eye: [0, -2, 20] });
  trim.set(0.05);
  trim.update();
  assert.ok(trunk.layers.isEnabled(LAYER) && trunk.children.length === 0);
  assert.ok(!other.layers.isEnabled(LAYER) && other.children.length === 1);
  assert.ok(trim.stats.kept < trim.stats.triangles);
});

/** A trim of one plant and one trunk, and the triangles their mirror draws, as numbers in the plant and the trunk. */
function trimmed({ detail, shows }) {
  const root = new THREE.Group();
  const [trunk, bush] = [plant(8), plant(40)];
  trunk.layers.set(LAYER);
  bush.layers.enable(LAYER);
  root.add(trunk, bush);
  const trim = createMirrorTrim(root, { layer: LAYER, eye: [0, -2, 20] });
  trim.set(detail);
  if (shows)
    trim.setShown(
      new Map([trunk, bush].map((mesh) => [mesh, Uint8Array.from({ length: partCount(mesh) }, (_, i) => shows(i))])),
    );
  trim.update();
  return { trunk: partCount(trunk), bush: trim.copies()[0]?.parts ?? null, whole: bush.layers.isEnabled(LAYER) };
}
const isThird = (i) => (i % 3 ? 0 : 1);

test('what never shows in the river goes after the cut, which stays the same', () => {
  const cut = trimmed({ detail: 0.3 });
  const shown = trimmed({ detail: 0.3, shows: isThird });
  assert.deepEqual(shown.bush, cut.bush.filter(isThird));
  assert.ok(shown.bush.length > 0 && shown.bush.length < cut.bush.length);
  assert.equal(shown.trunk, Math.ceil(cut.trunk / 3)); // the trunks are never cut, but hidden parts of them go
});

test('at full reflection detail only what never shows goes', () => {
  assert.deepEqual(trimmed({ detail: 1 }), { trunk: 32, bush: null, whole: true });
  const { bush, whole } = trimmed({ detail: 1, shows: isThird });
  assert.equal(whole, false);
  assert.ok(bush.every(isThird) && bush.length > 50);
});
