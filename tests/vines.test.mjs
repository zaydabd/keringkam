import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildGarden, gardenChoice } from '../src/lib/three/scene/house/garden/garden.js';
import { SUN_SHADOW_LAYER } from '../src/lib/three/scene/shared/layers.js';
import { createShadows } from '../src/lib/three/scene/stage/shadows.js';
import { joinVines } from '../src/lib/three/vegetation/joinVines.js';
import { createLeafGeometry, HEART_LEAF_SHAPE, LEAF_SHAPE } from '../src/lib/three/vegetation/leaf.js';

test('both leaf shapes have a continuous mesh from the pivot to the blade', (t) => {
  for (const shape of [LEAF_SHAPE, HEART_LEAF_SHAPE]) {
    const g = createLeafGeometry(shape);
    t.after(() => g.dispose());
    const p = g.attributes.position;
    const edges = Array.from({ length: p.count }, () => []);
    for (let i = 0; i < g.index.count; i += 3) {
      const [a, b, c] = g.index.array.subarray(i, i + 3);
      edges[a].push(b, c);
      edges[b].push(a, c);
      edges[c].push(a, b);
    }
    const root = edges.findIndex((_, i) => p.getX(i) === 0 && p.getY(i) === 0 && p.getZ(i) === 0);
    assert.ok(root >= 0);
    const connected = new Set([root]);
    for (const i of connected) for (const j of edges[i]) connected.add(j);
    assert.equal(connected.size, p.count);
  }
});

// The wind identifies the panel by its original frame and the strand by its joint.
function joint({ windOrigin, windLimb }, i) {
  return [windOrigin, windLimb].map((a) => a.array.subarray(i * 4, i * 4 + 4).join()).join('|');
}

// tube.js wraps u from 0 to 1 around each stem ring, repeating the first vertex at the seam.
function stemLines(attributes) {
  const { position, uv } = attributes;
  const lines = new Map();
  let prev;
  for (let i = 0; i < uv.count; i++) {
    if (uv.getX(i) !== 0) continue;
    const centre = new THREE.Vector3();
    let n = 0;
    while (uv.getX(i + n) < 1) centre.add(new THREE.Vector3().fromBufferAttribute(position, i + n++));
    centre.divideScalar(n);
    const key = joint(attributes, i);
    if (!lines.has(key)) lines.set(key, []);
    if (uv.getY(i) > 0) lines.get(key).push(new THREE.Line3(prev, centre));
    prev = centre;
  }
  return lines;
}

test('joined garden vines cast for the sun and each leaf sits on the stem it swings with', (t) => {
  const { layout } = gardenChoice(new URLSearchParams());
  const slots = layout.slots.filter((s) => s.shape === 'hang');
  const garden = buildGarden({ layout: { ...layout, slots } });
  const shadows = createShadows({ shadowMap: { render() {} } }, { sun: new THREE.DirectionalLight() });
  t.after(() => {
    shadows.dispose();
    garden.dispose();
  });
  shadows.add(garden.group);
  const seen = slots.filter((s) => !s.unseen);
  assert.equal(slots.length - seen.length, 1); // the side window's, behind its shut curtain
  assert.equal(shadows.stats.moving.sun, seen.length * 2);
  assert.equal(shadows.stats.moving.sky + shadows.stats.moving.side, 0);
  const { after } = joinVines(garden.group);
  const all = garden.group.children.filter((o) => o.isMesh);
  assert.equal(after, 4); // all vines share one leaf (garland.js); the unseen vine's stems and leaves stay apart, so the view can skip them
  assert.equal(all.length, after);
  const meshes = all.filter((m) => m.castShadow);
  assert.equal(meshes.length, 2);
  for (const m of meshes) {
    t.after(() => {
      m.geometry.dispose();
      m.dispose?.();
    });
    assert.ok(m.castShadow && m.layers.isEnabled(SUN_SHADOW_LAYER) && m.customDepthMaterial);
  }
  const stems = meshes.find((m) => !m.isInstancedMesh);
  const lines = stemLines(stems.geometry.attributes);
  const matrix = new THREE.Matrix4(),
    pivot = new THREE.Vector3(),
    nearest = new THREE.Vector3();
  for (const m of meshes.filter((m) => m.isInstancedMesh)) {
    assert.ok(m.count > 0);
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, matrix);
      pivot.setFromMatrixPosition(matrix);
      const strand = lines.get(joint(m.geometry.attributes, i));
      assert.ok(
        strand?.some((s) => s.closestPointToPoint(pivot, true, nearest).distanceTo(pivot) < 1e-5),
        `${m.name} leaf ${i}`,
      );
    }
  }
});
