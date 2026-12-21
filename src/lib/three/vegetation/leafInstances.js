// The tree leaves as one shared card (the user, 2026-12-16: "lets try get leaves to 0.2gb"): a
// leaf card is 4 corners, and every corner carried the whole leaf (its point, clump centre,
// facing, tint, shade, the wind's joints and the copy's base), about 490 bytes a leaf. Here the
// card is stored once (4 corners: uv and the unit corner) and each leaf once, as an instance: its
// own values and `spin` (its size times the cosine and sine of its turn), from which the shaders
// turn the unit corner (vegetation/tree.js SPIN_GLSL). The same leaves, drawn the same.

import * as THREE from 'three';

const CARD_INDEX = [0, 1, 2, 0, 2, 3];

/**
 * A merged leaf geometry (vegetation/tree.js: 4 corners a card, in the same uv order, each card
 * indexed as CARD_INDEX, every attribute but `uv` and `corner` the same at its 4 corners) as one
 * card drawn once a leaf: an InstancedBufferGeometry. `ends`: the copies' ends in the index, given
 * back in leaves. Returns { geometry, ends }, or null for a geometry not laid out so (left as it is).
 */
export function toLeafInstances(g, ends) {
  const index = g.index?.array;
  const n = g.attributes.position?.count ?? 0;
  const uv = g.attributes.uv?.array,
    corner = g.attributes.corner?.array;
  if (!index || !uv || !corner || n === 0 || n % 4 || index.length !== (n / 4) * 6) return null;
  const leaves = n / 4;
  for (let L = 0; L < leaves; L++) {
    const b = L * 4,
      i = L * 6;
    for (let k = 0; k < 6; k++) if (index[i + k] !== b + CARD_INDEX[k]) return null;
    for (let k = 0; k < 8; k++) if (uv[b * 2 + k] !== uv[k]) return null;
  }
  const per = Object.entries(g.attributes).filter(([name]) => name !== 'uv' && name !== 'corner');
  for (const [, a] of per) {
    const s = a.itemSize,
      src = a.array;
    for (let L = 0; L < leaves; L++)
      for (let k = 1; k < 4; k++)
        for (let j = 0; j < s; j++) if (src[(L * 4 + k) * s + j] !== src[L * 4 * s + j]) return null;
  }
  const out = new THREE.InstancedBufferGeometry();
  const cardUv = Float32Array.from(uv.subarray(0, 8));
  out.setAttribute('uv', new THREE.BufferAttribute(cardUv, 2));
  out.setAttribute(
    'corner',
    new THREE.BufferAttribute(
      cardUv.map((v) => v - 0.5),
      2,
    ),
  );
  out.setIndex(CARD_INDEX);
  // spin = corner / (u + i v), as complex numbers, from each leaf's first corner.
  const u0 = cardUv[0] - 0.5,
    v0 = cardUv[1] - 0.5,
    d = u0 * u0 + v0 * v0;
  const spin = new Float32Array(leaves * 2);
  for (let L = 0; L < leaves; L++) {
    const cx = corner[L * 8],
      cy = corner[L * 8 + 1];
    spin[L * 2] = (cx * u0 + cy * v0) / d;
    spin[L * 2 + 1] = (cy * u0 - cx * v0) / d;
  }
  out.setAttribute('spin', new THREE.InstancedBufferAttribute(spin, 2));
  for (const [name, a] of per) {
    const s = a.itemSize,
      src = a.array;
    const arr = new src.constructor(leaves * s);
    for (let L = 0; L < leaves; L++) for (let j = 0; j < s; j++) arr[L * s + j] = src[L * 4 * s + j];
    out.setAttribute(name, new THREE.InstancedBufferAttribute(arr, s, a.normalized));
  }
  out.instanceCount = leaves;
  out.boundingSphere = g.boundingSphere?.clone() ?? null;
  return { geometry: out, ends: ends.map((e) => e / 6) };
}

/**
 * A new instanced geometry with the leaves `list` names (instance numbers, in order): the card is
 * shared with `g` (uv, corner, index), the leaves' values copied. Its page copy goes like `g`'s
 * (`onUpload`: the callback given, if any).
 */
export function sliceInstances(g, list, onUpload = null) {
  const out = new THREE.InstancedBufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    if (!a.isInstancedBufferAttribute) {
      out.setAttribute(name, a);
      continue;
    }
    const s = a.itemSize,
      src = a.array;
    const arr = new src.constructor(Math.max(1, list.length) * s);
    list.forEach((i, k) => {
      for (let j = 0; j < s; j++) arr[k * s + j] = src[i * s + j];
    });
    const copy = new THREE.InstancedBufferAttribute(arr, s, a.normalized);
    if (a.isFloat16BufferAttribute) copy.isFloat16BufferAttribute = true;
    if (onUpload) copy.onUpload(onUpload);
    out.setAttribute(name, copy);
  }
  out.setIndex(g.index);
  out.instanceCount = list.length;
  out.boundingSphere = g.boundingSphere?.clone() ?? null;
  return out;
}

/** Triangles a geometry draws: its index (or vertices) over 3, times its instances. */
export function trianglesOf(g) {
  const per = (g.index ? g.index.count : g.attributes.position.count) / 3;
  return g.isInstancedBufferGeometry ? per * Math.min(g.instanceCount, g._maxInstanceCount ?? Infinity) : per;
}
