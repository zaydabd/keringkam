// The finished scene's vertex data made small before it goes to the graphics card, the picture unchanged:
//
// - each number in its smallest form (vertexFormats.js);
// - a value that is the same all over a mesh is stored once for all of it (sameForAll);
// - vertices that are the same in everything are stored, and worked out by the card, once (weld).
//
// packScene does it for all that is in the scene (stage/loadSteps.js says when), packGeometry for
// one thing that comes later (the bridge). After it a normal or a colour has four numbers and may be
// bytes, and an attribute may hold one vertex: read them with getX and its like, not from `array`.

import * as THREE from 'three';
import { breathe } from '../../utils/breathe.js';
import { packAttribute } from './vertexFormats.js';

const WORTH = 0.9; // welded only if what is left is this share of the bytes or less
const welded = new WeakSet(); // the positions of what weld has been over: not again

/**
 * An attribute with the same `values` at every vertex of `mesh`. A plain mesh is drawn as one instance, so
 * an instance's value is read by all its vertices: it is stored once. A mesh drawn many times, whose
 * instances would run past it, gets it at each vertex.
 */
export function sameForAll(mesh, values) {
  const g = mesh.geometry;
  if (!mesh.isInstancedMesh && !g.isInstancedBufferGeometry) return once(values);
  const corners = Object.values(g.attributes).find((a) => !a.isInstancedBufferAttribute).count;
  const all = new Float32Array(corners * values.length);
  for (let i = 0; i < all.length; i++) all[i] = values[i % values.length];
  return new THREE.BufferAttribute(all, values.length);
}

/** Whether sameForAll (or packing) stored `a` once for the whole of a plain mesh's `geometry`. */
export const isSameForAll = (geometry, a) => !!a.isInstancedBufferAttribute && !geometry.isInstancedBufferGeometry;

/** The first vertex's numbers of `a`, as the shader reads them. */
const valuesOf = (a) =>
  Array.from({ length: a.itemSize }, (_, k) =>
    a.isFloat16BufferAttribute ? THREE.DataUtils.fromHalfFloat(a.array[k]) : a.getComponent(0, k),
  );
const once = (values) => new THREE.InstancedBufferAttribute(new Float32Array(values), values.length);
const repeats = ({ array, itemSize }) => {
  for (let i = itemSize; i < array.length; i++) if (array[i] !== array[i - itemSize]) return false;
  return true;
};

const inWords = (a) => a.array.byteLength % (4 * a.count) === 0;
const wordsOf = ({ array }) => new Uint32Array(array.buffer, array.byteOffset, array.byteLength / 4);

/**
 * Finds the vertices that are the same in all of `attributes`. Returns { from, to }: the vertex each
 * one kept was, and where each old one went.
 */
export function weld(attributes) {
  const { count } = attributes[0];
  const words = attributes.map(wordsOf);
  const steps = words.map((w) => w.length / count);
  const same = (a, b) =>
    words.every((w, k) => {
      for (let i = a * steps[k], j = b * steps[k], end = i + steps[k]; i < end; i++, j++)
        if (w[i] !== w[j]) return false;
      return true;
    });
  const slots = new Int32Array(2 ** Math.ceil(Math.log2(count * 2))).fill(-1); // open addressing: a new vertex's number
  const from = new Uint32Array(count),
    to = new Uint32Array(count);
  let kept = 0;
  for (let i = 0; i < count; i++) {
    let hash = 0;
    for (let k = 0; k < words.length; k++)
      for (let o = i * steps[k], end = o + steps[k]; o < end; o++)
        hash = Math.imul(hash ^ words[k][o], 0x9e3779b1) ^ (hash >>> 15);
    let slot = (hash ^ (hash >>> 16)) & (slots.length - 1);
    while (slots[slot] >= 0 && !same(from[slots[slot]], i)) slot = (slot + 1) & (slots.length - 1);
    if (slots[slot] < 0) from[(slots[slot] = kept++)] = i;
    to[i] = slots[slot];
  }
  return { from: from.slice(0, kept), to };
}

const picked = (a, from) => {
  const size = a.itemSize;
  const array = new a.array.constructor(from.length * size);
  for (let i = 0; i < from.length; i++)
    for (let k = 0; k < size; k++) array[i * size + k] = a.array[from[i] * size + k];
  const out = new THREE.BufferAttribute(array, size, a.normalized);
  if (a.isFloat16BufferAttribute) out.isFloat16BufferAttribute = true;
  return out;
};

const reindexed = (index, to, kept) => {
  const count = index ? index.count : to.length;
  const array = new (kept > 65535 ? Uint32Array : Uint16Array)(count);
  for (let i = 0; i < count; i++) array[i] = to[index ? index.array[i] : i];
  return new THREE.BufferAttribute(array, 1);
};

/**
 * Packs the geometries `family`, which share their vertices (the same position attribute: a mesh and a twin
 * with its own index). `many`: one of them is drawn as many instances. `made`: the attributes already packed.
 */
function packFamily(family, many, made) {
  const all = new Set(family.flatMap((g) => Object.values(g.attributes)));
  // Written each frame, or read by three as pieces of one array: left alone.
  if ([...all].some((a) => !a.array || a.isInterleavedBufferAttribute || a.usage !== THREE.StaticDrawUsage)) return;
  const cards = family.some((g) => g.isInstancedBufferGeometry);
  const plain = !cards && !many;
  const now = new Map(); // attribute -> its packed one
  for (const g of family)
    for (const [name, a] of Object.entries(g.attributes)) {
      if (now.has(a)) continue;
      if (plain && name !== 'position' && a.count > 1 && repeats(a)) {
        now.set(a, once(valuesOf(packAttribute(name, picked(a, [0])))));
        continue;
      }
      if (!made.has(a)) made.set(a, packAttribute(name, a));
      now.set(a, made.get(a));
    }
  const vertices = [...now.values()].filter((a) => !a.isInstancedBufferAttribute);
  const [position] = vertices;
  if (!cards && position.count > 0 && !welded.has(family[0].attributes.position) && vertices.every(inWords)) {
    const { from, to } = weld(vertices);
    const each = vertices.reduce((sum, a) => sum + a.array.byteLength / a.count, 0);
    const indexBytes = (kept, g) => (g.index ? g.index.count : to.length) * (kept > 65535 ? 4 : 2);
    const before = to.length * each + family.reduce((sum, g) => sum + (g.index?.array.byteLength ?? 0), 0);
    const after = from.length * each + family.reduce((sum, g) => sum + indexBytes(from.length, g), 0);
    if (after <= before * WORTH) {
      for (const [a, b] of now) if (vertices.includes(b)) now.set(a, picked(b, from));
      for (const g of family) g.setIndex(reindexed(g.index, to, from.length));
    }
  }
  for (const g of family) {
    for (const [name, a] of Object.entries(g.attributes)) {
      const packed = now.get(a);
      if (packed === a) continue;
      packed.onUpload(a.onUploadCallback);
      g.setAttribute(name, packed);
    }
    welded.add(g.attributes.position);
  }
}

/** Packs one geometry of a plain mesh, before it is first drawn. Returns it. */
export function packGeometry(geometry) {
  packFamily([geometry], false, new Map());
  return geometry;
}

/** Packs the geometries of every mesh under `root`, shown or not. Nothing of it may have been drawn yet. */
export async function packScene(root) {
  const families = new Map(); // position attribute -> { family, many }
  root.traverse((o) => {
    const position = o.isMesh && o.geometry?.attributes.position;
    if (!position) return;
    if (!families.has(position)) families.set(position, { family: new Set(), many: false });
    const f = families.get(position);
    f.family.add(o.geometry);
    f.many ||= !!o.isInstancedMesh;
  });
  const made = new Map();
  for (const { family, many } of families.values()) {
    packFamily([...family], many, made);
    await breathe();
  }
}
