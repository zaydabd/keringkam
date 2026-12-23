// The picture on the far bank trees' and bushes' cards (tree.js foliage `tuft`): one loose, rounded
// spray of flat leaves. A crown of sprays reads as soft painted masses from across the river, where
// single leaves broke up into dark and light specks, and it takes far fewer cards. No lines inside the
// leaves (the user, 2026-12-23). An original drawing, sizes by eye. RGB multiplies the tree's tones, A is
// the cut-out.

import * as THREE from 'three';
import { mulberry32, range } from '../../utils/rng.js';
import { cutoutMips } from './cutoutMips.js';

// Rings of leaves from the rim in, so the middle ones lie on top: [leaves, distance out, leaf length].
const RINGS = [
  [11, 0.31, 0.27],
  [7, 0.19, 0.26],
  [4, 0.07, 0.24],
];
const WIDTH = 0.54; // a leaf's width, of its length
const SHADE = [0.86, 1]; // each leaf one flat tone between these

export function createLeafTuft(size = 128) {
  const rand = mulberry32(29);
  const leaves = RINGS.flatMap(([n, out, length]) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + range(rand, -0.25, 0.25)) / n) * Math.PI * 2 + out * 9;
      const d = out * range(rand, 0.85, 1.12);
      const turn = a + range(rand, -0.5, 0.5); // pointing outwards, loosely
      return {
        x: Math.cos(a) * d,
        y: Math.sin(a) * d,
        c: Math.cos(turn),
        s: Math.sin(turn),
        half: (length / 2) * range(rand, 0.88, 1.1),
        shade: range(rand, ...SHADE),
      };
    }),
  );
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / size - 0.5;
      const y = (j + 0.5) / size - 0.5;
      const o = (j * size + i) * 4;
      data[o] = data[o + 1] = data[o + 2] = 235; // off the leaves: their own tone, so the edges take no dark rim
      for (const f of leaves) {
        const u = ((x - f.x) * f.c + (y - f.y) * f.s) / f.half; // -1 at the stalk .. 1 at the tip
        const v = ((y - f.y) * f.c - (x - f.x) * f.s) / f.half;
        if (Math.abs(u) > 1 || Math.abs(v) > WIDTH * Math.sqrt(1 - u * u) * (1 - 0.35 * u)) continue;
        data[o] = data[o + 1] = data[o + 2] = Math.round(255 * f.shade);
        data[o + 3] = 255;
      }
    }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.mipmaps = cutoutMips(data, size);
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
