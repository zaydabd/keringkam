import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { isSameForAll, packGeometry, packScene, sameForAll, weld } from '../src/lib/three/geometry/packGeometry.js';

/** A geometry of plain numbers from { name: [numbers a vertex, ...the numbers] }. */
const made = (attributes, index = null) => {
  const g = new THREE.BufferGeometry();
  for (const [name, [size, ...values]] of Object.entries(attributes))
    g.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  return g.setIndex(index);
};
/** Two triangles that share an edge, each with its own three corners; `more`: other attributes. */
const twoTriangles = (more = {}) =>
  made({ position: [3, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0], ...more });
const each = (values) => (n) => Array.from({ length: n }, (_, i) => values[i % values.length]);
const triangles = ({ attributes: { position }, index }) =>
  Array.from({ length: index ? index.count : position.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).toArray(),
  );

test('each number is stored small, in whole steps of 4 bytes, and reads back the same', () => {
  const normal = [0, 0.6, 0.8, 1, 0, 0, 0, 0, -1, 0, 1, 0, 0, 0, 1, -1, 0, 0];
  const uv = [0, 0, 0.25, 1, 0.5, 0.5, 1, 1, 0.1, 0.2, 0.3, 0.4];
  const color = [0.5, 1, 0, 0.2, 0.3, 0.4, 1, 1, 1, 0.1, 0.2, 0.3, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4];
  const { attributes } = packGeometry(twoTriangles({ normal: [3, ...normal], uv: [2, ...uv], color: [3, ...color] }));
  assert.deepEqual(
    ['position', 'normal', 'uv', 'color'].map((k) => attributes[k].array.constructor),
    [Float32Array, Int8Array, Uint16Array, Uint8Array],
  );
  for (const a of Object.values(attributes)) assert.equal((a.itemSize * a.array.BYTES_PER_ELEMENT) % 4, 0);
  for (let i = 0; i < 6; i++) {
    assert.ok(Math.abs(attributes.normal.getY(i) - normal[i * 3 + 1]) < 0.005);
    assert.ok(Math.abs(attributes.uv.getY(i) - uv[i * 2 + 1]) < 1e-4);
    assert.ok(Math.abs(attributes.color.getZ(i) - color[i * 3 + 2]) < 0.003);
    assert.equal(attributes.color.getW(i), 1); // its opacity
  }
});

test('a colour too dark or too bright for bytes keeps its shade', () => {
  for (const c of [0.01, 1.4]) {
    const color = packGeometry(twoTriangles({ color: [3, ...each([c, 0.5, 0.2, 0.3])(18)] })).attributes.color;
    assert.ok(color.isFloat16BufferAttribute);
    assert.ok(Math.abs(THREE.DataUtils.fromHalfFloat(color.array[0]) - c) < c / 1000);
  }
});

test('a value the same all over a mesh is stored once', () => {
  const g = packGeometry(twoTriangles({ windRoot: [4, ...each([3, 0, -50, 2])(24)] }));
  const root = g.attributes.windRoot;
  assert.deepEqual([...root.array], [3, 0, -50, 2]);
  assert.ok(isSameForAll(g, root)); // read as an instance's: by every vertex of the one instance
});

test('a mesh drawn many times keeps its values at each vertex', async () => {
  const g = twoTriangles({ windRoot: [4, ...each([3, 0, -50, 2])(24)] });
  const many = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), 5);
  await packScene(new THREE.Group().add(many));
  assert.ok(!isSameForAll(g, g.attributes.windRoot));
  assert.equal(sameForAll(many, [1, 0]).count, g.attributes.position.count);
  assert.equal(sameForAll(new THREE.Mesh(g), [1, 0]).count, 1);
});

test('vertices the same in everything become one, and the triangles stay', () => {
  const g = twoTriangles();
  const before = triangles(g);
  packGeometry(g);
  assert.equal(g.attributes.position.count, 4);
  assert.deepEqual(triangles(g), before);
  // but not two that differ in anything, here the side they face
  const crease = twoTriangles({ normal: [3, ...each([0, 0, 1])(9), ...each([0, 1, 0])(9)] });
  assert.equal(packGeometry(crease).attributes.position.count, 6);
  assert.deepEqual([...weld([new THREE.Float32BufferAttribute([1, 2, 1, 2], 1)]).to], [0, 1, 0, 1]);
});

test('a mesh and its twin go on sharing their vertices, each with its own triangles', async () => {
  const [whole, part] = [twoTriangles({ uv: [2, ...each([0, 0.5])(12)] }), new THREE.BufferGeometry()];
  for (const [name, a] of Object.entries(whole.attributes)) part.setAttribute(name, a);
  part.setIndex([3, 4, 5]);
  const [all, second] = [triangles(whole), triangles(part)];
  await packScene(new THREE.Group().add(new THREE.Mesh(whole), new THREE.Mesh(part)));
  for (const name of ['position', 'uv']) assert.equal(whole.attributes[name], part.attributes[name]);
  assert.deepEqual([triangles(whole), triangles(part)], [all, second]);
});

test('what is written each frame is left alone', () => {
  const g = twoTriangles({ normal: [3, ...each([0, 1, 0])(18)] });
  g.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const { position, normal } = g.attributes;
  packGeometry(g);
  assert.deepEqual([g.attributes.position, g.attributes.normal, g.index], [position, normal, null]);
});
