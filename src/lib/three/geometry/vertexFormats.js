// How a vertex's numbers are stored on the graphics card: each in the smallest form that draws the same
// picture. Used where the plants are baked (vegetation/bakeCopies.js) and for everything else once the
// scene is built (packGeometry.js).
//
// - directions in -1..1: signed bytes.
// - colours: bytes in 0..1, but half floats where one is brighter than 1 or so dark that a byte's
//   rounding would show.
// - a texture spot in 0..1: 16-bit steps. Beyond it, a repeating texture's: left as it is, half floats
//   would shift the pattern.
// - the cards' corners and turns, and an atlas cell: half floats.
// - points and the wind's joints stay 4 bytes a number: rounded, things would shift. So does a single
//   number: nothing smaller is read faster (below).
//
// Every form fills whole steps of 4 bytes (three numbers get an unused fourth). Metal, so every iPhone
// and iPad, reads vertices in such steps only: of anything else the browser makes a second, padded copy
// (ANGLE's VertexArrayMtl.mm, 2026-12-28).

import * as THREE from 'three';

/** The attributes that are directions: they turn with their mesh (vegetation/bakeCopies.js). */
export const DIRECTIONS = new Set(['normal', 'proxyNormal', 'tanU', 'tanV', 'face', 'tangent']);
const SPOTS = new Set(['uv', 'uv1']);
const HALVES = new Set(['corner', 'spin', 'cell']);

const UNIT = 1.001; // a direction's length at most: 1 but for rounding
const DARK = 0.075; // linear: a darker colour, rounded to a byte, moves a whole step or more on the screen (sRGB is steep there)

const half = THREE.DataUtils.toHalfFloat;
const clamped = (v) => Math.min(1, Math.max(-1, v));
// Array: what holds it. put: a number as it is stored. size: numbers a vertex (none: as many as it had),
// the ones added filled with `rest` (a colour's fourth is its opacity: 1).
const FLOAT = { Array: Float32Array, put: (v) => v };
const DIRECTION = { Array: Int8Array, normalized: true, size: 4, rest: 0, put: (v) => Math.round(clamped(v) * 127) };
const COLOUR = { Array: Uint8Array, normalized: true, size: 4, rest: 255, put: (v) => Math.round(v * 255) };
const WIDE_COLOUR = { Array: Uint16Array, half: true, size: 4, rest: half(1), put: half };
const SPOT = { Array: Uint16Array, normalized: true, put: (v) => Math.round(v * 65535) };
const HALF = { Array: Uint16Array, half: true, put: half };

// Plain loops: there are millions of numbers to look at while the page loads.
const within = (list, lo, hi) =>
  list.every(({ array }) => {
    for (let i = 0; i < array.length; i++) if (array[i] < lo || array[i] > hi) return false;
    return true;
  });
const tooDark = (list) =>
  list.some(({ array }) => {
    for (let i = 0; i < array.length; i++) if (array[i] !== 0 && array[i] < DARK) return true;
    return false;
  });
const unitLength = (list) =>
  list.every(({ array }) => {
    for (let i = 0; i < array.length; i += 3)
      if (array[i] ** 2 + array[i + 1] ** 2 + array[i + 2] ** 2 > UNIT ** 2) return false;
    return true;
  });

/** How the attributes `list`, all called `name`, are stored: one form for them all. One already packed stays as it is. */
export function formatOf(name, list) {
  const [a] = list;
  if (!list.every((x) => x.array instanceof Float32Array))
    return { Array: a.array.constructor, normalized: a.normalized, half: a.isFloat16BufferAttribute, put: (v) => v };
  if (DIRECTIONS.has(name) && a.itemSize === 3 && unitLength(list)) return DIRECTION;
  if (name === 'color') return within(list, 0, 1) && !tooDark(list) ? COLOUR : WIDE_COLOUR;
  if (SPOTS.has(name) && within(list, 0, 1)) return SPOT;
  if (HALVES.has(name)) return HALF;
  return FLOAT;
}

/** Room for `count` vertices of `format` (`itemSize` numbers each before it is packed); `Attribute`: three's class for it. */
export function createPacked(format, count, itemSize, Attribute = THREE.BufferAttribute) {
  const size = format.size ?? itemSize;
  const array = new format.Array(count * size);
  if (format.rest)
    for (let i = itemSize; i < size; i++) for (let o = i; o < array.length; o += size) array[o] = format.rest;
  const packed = new Attribute(array, size, format.normalized);
  if (format.half) packed.isFloat16BufferAttribute = true; // three.js uploads it as half floats (WebGLAttributes)
  return packed;
}

/** The attribute `a`, called `name`, in its smallest form: a new one, or `a` itself where it is that already. */
export function packAttribute(name, a) {
  const format = formatOf(name, [a]);
  if (format.Array === a.array.constructor) return a;
  const Attribute = a.isInstancedBufferAttribute ? THREE.InstancedBufferAttribute : THREE.BufferAttribute;
  const packed = createPacked(format, a.count, a.itemSize, Attribute);
  const size = packed.itemSize;
  for (let i = 0; i < a.count; i++)
    for (let k = 0; k < a.itemSize; k++) packed.array[i * size + k] = format.put(a.array[i * a.itemSize + k]);
  return packed;
}
