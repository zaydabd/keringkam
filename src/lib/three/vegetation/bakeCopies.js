// Copies of a plant's part, baked into one geometry in its small form from the start (the user,
// 2026-12-22: "Dont make the full size number just keep the small ones"): each copy's values are
// worked out one at a time and written straight into the packed arrays the graphics card gets, so no
// full-size copy of a plant is ever made. Only the one model a design is baked from is full size.
//
// How each value is packed: geometry/vertexFormats.js.

import * as THREE from 'three';
import { DIRECTIONS, createPacked, formatOf } from '../geometry/vertexFormats.js';
import { toLeafInstances } from './leafInstances.js';

// How each vertex attribute moves with a copy: points, directions, or view-space card offsets
// (`corner`, and a leaf's `spin`, in metres, which the model matrix does not scale); the wind's
// branch joints (a point and a length: scene/wind/).
const POINTS = new Set(['position', 'centre']);
const SCALED = new Set(['corner', 'spin']);
const JOINTS = new Set(['windLimb', 'windTwig']);

const v = new THREE.Vector3();
/** Writes the attribute `a` of one copy into `out` (`size` numbers a vertex) from `o` on. `copy`: { matrix, rotation, scale }. */
function writeCopy(name, a, { matrix, rotation, scale }, out, size, o, put) {
  const src = a.array,
    s = a.itemSize;
  const point = POINTS.has(name),
    joint = JOINTS.has(name),
    turned = DIRECTIONS.has(name);
  if (!point && !joint && !turned) {
    const k = SCALED.has(name) ? scale : 1;
    for (let i = 0; i < src.length; i += s, o += size) for (let j = 0; j < s; j++) out[o + j] = put(src[i + j] * k);
    return;
  }
  for (let i = 0; i < src.length; i += s, o += size) {
    v.set(src[i], src[i + 1], src[i + 2]);
    // The joint moves with the copy; a length grows with it. No branch (length 0) stays none.
    if (joint && src[i + 3] === 0) v.set(0, 0, 0);
    else if (turned) v.applyMatrix3(rotation);
    else v.applyMatrix4(matrix);
    out[o] = put(v.x);
    out[o + 1] = put(v.y);
    out[o + 2] = put(v.z);
    for (let k = 3; k < s; k++) out[o + k] = put(joint ? src[i + k] * scale : src[i + k]);
  }
}

const leafModels = new WeakMap();
/** A leaf model with each leaf once (leafInstances.js), or null for one not laid out so. */
function leafModel(g) {
  if (!leafModels.has(g)) leafModels.set(g, toLeafInstances(g, [])?.geometry ?? null);
  return leafModels.get(g);
}
const sameCard = (a, b) => a.attributes.uv.array.every((x, i) => x === b.attributes.uv.array[i]);

/**
 * `copies` ([{ geometry, matrix, rotation, scale, root }]: the model's part, the copy's place, turn
 * and size, and its base and height [x, y, z, h] for the wind) in one geometry. `cards`: the tree
 * leaves (vegetation/tree.js), one shared card drawn once a leaf where the model allows it. Returns
 * { geometry, ends }: `ends`, each copy's end in the index, or in leaves.
 */
export function bakeCopies(copies, cards = false) {
  let models = copies.map((c) => c.geometry);
  let leaves = false;
  if (cards) {
    const each = models.map(leafModel);
    leaves = each.every((g) => g && sameCard(g, each[0]));
    if (leaves) models = each;
  }
  const [first] = models;
  const kinds = [...new Set(models)];
  const names = Object.keys(first.attributes);
  for (const g of kinds)
    if (!g.index !== !first.index || Object.keys(g.attributes).length !== names.length)
      throw new Error('bakeCopies: the copies are not laid out the same');
  const counts = models.map((g) => (leaves ? g.instanceCount : g.attributes.position.count));
  const total = counts.reduce((a, b) => a + b, 0);
  const geometry = leaves ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
  const Attribute = leaves ? THREE.InstancedBufferAttribute : THREE.BufferAttribute;
  for (const name of names) {
    const a0 = first.attributes[name];
    if (leaves && !a0.isInstancedBufferAttribute) {
      geometry.setAttribute(name, a0.clone()); // the shared card
      continue;
    }
    const format = formatOf(
      name,
      kinds.map((g) => g.attributes[name]),
    );
    const packed = createPacked(format, total, a0.itemSize, Attribute);
    const size = packed.itemSize;
    let o = 0;
    copies.forEach((copy, i) => {
      writeCopy(name, models[i].attributes[name], copy, packed.array, size, o, format.put);
      o += counts[i] * size;
    });
    geometry.setAttribute(name, packed);
  }
  // Each copy's base and height, for the wind (scene/wind/): copies in one mesh each bend from their
  // own base, and a copy's stems and leaves bend as one.
  const roots = new Float32Array(total * 4);
  let r = 0;
  copies.forEach((copy, i) => {
    for (let k = 0; k < counts[i]; k++, r += 4) roots.set(copy.root, r);
  });
  geometry.setAttribute('windRoot', new Attribute(roots, 4));

  const ends = [];
  if (leaves) {
    geometry.setIndex(first.index.clone());
    geometry.instanceCount = total;
    for (const n of counts) ends.push((ends.at(-1) ?? 0) + n);
  } else {
    for (const [i, g] of models.entries()) ends.push((ends.at(-1) ?? 0) + (g.index ? g.index.count : counts[i]));
    if (first.index) {
      const index = new (total > 65535 ? Uint32Array : Uint16Array)(ends.at(-1));
      let o = 0,
        base = 0;
      models.forEach((g, i) => {
        for (const k of g.index.array) index[o++] = k + base;
        base += counts[i];
      });
      geometry.setIndex(new THREE.BufferAttribute(index, 1));
    }
  }
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += cardReach(copies, models, leaves);
  return { geometry, ends };
}

/** How far a camera-facing card reaches past its point (m), at most: the bounding sphere holds the points only. */
function cardReach(copies, models, leaves) {
  const longest = new Map();
  for (const g of new Set(models)) {
    const a = leaves ? g.attributes.spin : g.attributes.corner;
    let most = 0;
    if (a) for (let i = 0; i < a.count; i++) most = Math.max(most, Math.hypot(a.getX(i), a.getY(i)));
    longest.set(g, leaves ? most * Math.SQRT1_2 : most); // the unit card's corner is √½ from its middle
  }
  return copies.reduce((m, c, i) => Math.max(m, longest.get(models[i]) * c.scale), 0);
}
