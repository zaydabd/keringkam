import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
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
