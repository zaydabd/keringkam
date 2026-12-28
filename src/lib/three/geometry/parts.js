// The parts of a mesh: what can be left out of it one at a time. A part is a triangle or, of something
// drawn many times over, one of the copies: a leaf (vegetation/leafInstances.js) or an instance.

import * as THREE from 'three';

const corner = new THREE.Vector3();
const matrix = new THREE.Matrix4();

const hasCopies = (mesh) => mesh.isInstancedMesh || !!mesh.geometry.isInstancedBufferGeometry;
const cornersOf = (g) => (g.index ?? g.attributes.position).count;

/** How many parts a mesh draws. */
export function partCount(mesh) {
  if (mesh.isInstancedMesh) return mesh.count;
  const g = mesh.geometry;
  return g.isInstancedBufferGeometry ? g.instanceCount : cornersOf(g) / 3;
}

/** The triangles in one part. */
export const trianglesInPart = (mesh) => (hasCopies(mesh) ? cornersOf(mesh.geometry) / 3 : 1);

/** Where part `i` is, in the mesh's own space: a triangle's middle, a leaf's or an instance's point. */
export function partPoint(mesh, i, into) {
  if (mesh.isInstancedMesh) return into.setFromMatrixPosition(mesh.getMatrixAt(i, matrix));
  const g = mesh.geometry,
    position = g.attributes.position;
  if (g.isInstancedBufferGeometry) return into.fromBufferAttribute(position, i);
  into.set(0, 0, 0);
  for (let k = 0; k < 3; k++)
    into.add(corner.fromBufferAttribute(position, g.index ? g.index.getX(i * 3 + k) : i * 3 + k));
  return into.divideScalar(3);
}

/** The corners of a mesh's triangles (nine numbers each, in its own space), or null where the parts are copies. */
export function cornersOfTriangles(mesh) {
  if (hasCopies(mesh)) return null;
  const { index, attributes } = mesh.geometry;
  const corners = new Float32Array(partCount(mesh) * 9);
  for (let i = 0; i < corners.length / 3; i++)
    corner.fromBufferAttribute(attributes.position, index ? index.getX(i) : i).toArray(corners, i * 3);
  return corners;
}

/** Draws only the first `n` parts of a mesh. */
export function drawParts(mesh, n) {
  if (mesh.isInstancedMesh) mesh.count = n;
  else if (mesh.geometry.isInstancedBufferGeometry) mesh.geometry.instanceCount = n;
  else mesh.geometry.setDrawRange(0, n * 3);
}

/** Whether each item of an attribute is whole 32-bit words, and the attribute's data as such words. */
export const inWords = (a) => a.array.byteLength % (4 * a.count) === 0;
export const wordsOf = ({ array }) => new Uint32Array(array.buffer, array.byteOffset, array.byteLength / 4);

/** Copies the items `list` names from one array to another. Fast while it is always given the same kind of array. */
function copyItems(from, to, size, list) {
  for (let i = 0; i < list.length; i++) for (let k = 0; k < size; k++) to[i * size + k] = from[list[i] * size + k];
}

/** A copy of `attribute` with only the items `list` names, in that order. */
export function pickItems(attribute, list) {
  const { array, itemSize: size, normalized } = attribute;
  const picked = new array.constructor(Math.max(1, list.length) * size);
  if (inWords(attribute))
    copyItems(wordsOf(attribute), wordsOf({ array: picked }), array.byteLength / attribute.count / 4, list);
  else copyItems(array, picked, size, list);
  const Kind = attribute.isInstancedBufferAttribute ? THREE.InstancedBufferAttribute : THREE.BufferAttribute;
  const out = new Kind(picked, size, normalized);
  if (attribute.isFloat16BufferAttribute) out.isFloat16BufferAttribute = true;
  return out;
}

/** The index that draws the triangles `list` names of a geometry, in that order. */
export function pickTriangles(geometry, list) {
  const index = geometry.index?.array;
  const picked = new (geometry.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(list.length * 3);
  for (let i = 0; i < picked.length; i++) {
    const at = list[Math.floor(i / 3)] * 3 + (i % 3);
    picked[i] = index ? index[at] : at;
  }
  return new THREE.BufferAttribute(picked, 1);
}

const isPerCopy = (a) => a.isInstancedBufferAttribute;

/** Leaves a mesh only the parts `list` names, in that order. Before it is first drawn. */
export function keepParts(mesh, list) {
  const g = mesh.geometry;
  const swap = (name, items) => {
    const was = g.attributes[name];
    g.setAttribute(name, pickItems(was, items).onUpload(was.onUploadCallback));
  };
  const names = Object.keys(g.attributes);
  if (hasCopies(mesh)) {
    for (const name of names) if (isPerCopy(g.attributes[name])) swap(name, list);
    if (mesh.isInstancedMesh) {
      mesh.instanceMatrix = pickItems(mesh.instanceMatrix, list);
      if (mesh.instanceColor) mesh.instanceColor = pickItems(mesh.instanceColor, list);
    }
  } else {
    // The vertices no triangle uses go too; the rest stand in the order they are drawn.
    const corners = pickTriangles(g, list).array;
    let kept = corners;
    if (g.index) {
      const to = new Int32Array(g.attributes.position.count).fill(-1);
      let n = 0;
      kept = new Uint32Array(Math.min(to.length, corners.length));
      for (let i = 0; i < corners.length; i++) {
        const vertex = corners[i];
        if (to[vertex] < 0) kept[(to[vertex] = n++)] = vertex;
        corners[i] = to[vertex];
      }
      kept = kept.subarray(0, n);
      g.setIndex(new THREE.BufferAttribute(n > 65535 ? corners : new Uint16Array(corners), 1));
    }
    for (const name of names) if (!isPerCopy(g.attributes[name])) swap(name, kept);
  }
  drawParts(mesh, list.length);
}
