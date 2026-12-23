// The picture on the near pink trumpet trees' cards (plants/treeStudies.js tabebuiaNear): one round
// bunch of a few big open flowers, each five round petals in a flat tone with a small pale throat.
// Drawn plain on purpose, between the dense tree's single petals and real flowers (the user,
// 2026-12-23). An original drawing, sizes by eye. RGB multiplies the tree's tones, A is the cut-out.

import * as THREE from 'three';
import { mulberry32, range } from '../../utils/rng.js';
import { cutoutMips } from './cutoutMips.js';

const { smoothstep, lerp } = THREE.MathUtils;
const LINE = 0.006; // the contour, as a share of the card
const THROAT = [1.0, 0.93, 0.62];

/** An open flower at (x, y), facing along `away` by `tilt` (0 at us .. 1 side on): five round petals in a flat tone. */
function flower({ x, y, r, away, tilt, turn, shade }) {
  const c = Math.cos(away);
  const s = Math.sin(away);
  const flat = 1 - 0.45 * tilt;
  return {
    reach: [x, y, r * 1.05],
    paint(px, py) {
      const u = ((px - x) * c + (py - y) * s) / flat;
      const v = -(px - x) * s + (py - y) * c;
      const a = Math.atan2(v, u) + turn;
      const d = Math.hypot(u, v);
      const R = r * (0.46 + 0.54 * Math.abs(Math.cos(2.5 * a)) ** 0.55);
      if (d > R) return null;
      const td = Math.hypot(u + r * 0.2 * tilt, v) / r;
      const throat = 1 - smoothstep(td, 0.1, 0.15);
      return [(R - d) * flat, THROAT.map((k) => lerp(shade, k, throat))];
    },
  };
}

// [x, y, radius, tilt, shade] of each flower, the back ones first: loosely placed, so a bunch's outline
// is petals with gaps between, not a ball.
const FLOWERS = [
  [-0.2, 0.22, 0.25, 0.3, 0.84],
  [0.24, 0.17, 0.24, 0.35, 0.9],
  [0.16, -0.23, 0.25, 0.3, 0.86],
  [-0.19, -0.15, 0.27, 0.15, 1],
];

const flowers = (rand) =>
  FLOWERS.map(([x, y, r, tilt, shade]) =>
    flower({ x, y, r, tilt, shade, away: Math.atan2(y, x), turn: range(rand, 0, 6.28) }),
  );

export function createTrumpetBunch(size = 256) {
  const px = new Float32Array(size * size * 4);
  for (const { reach, paint } of flowers(mulberry32(12))) {
    const [x, y, r] = reach;
    const at = (v) => Math.min(size - 1, Math.max(0, Math.floor((v + 0.5) * size)));
    for (let j = at(y - r); j <= at(y + r); j++)
      for (let i = at(x - r); i <= at(x + r); i++) {
        const hit = paint((i + 0.5) / size - 0.5, (j + 0.5) / size - 0.5);
        if (!hit) continue;
        const [edge, rgb] = hit;
        const a = Math.min(1, edge * size);
        const line = 0.8 + 0.2 * smoothstep(edge, LINE * 0.4, LINE * 1.3);
        const o = (j * size + i) * 4;
        for (let c = 0; c < 3; c++) px[o + c] = px[o + c] * (1 - a) + rgb[c] * line * a;
        px[o + 3] = px[o + 3] * (1 - a) + a;
      }
  }
  const data = new Uint8Array(px.length);
  for (let o = 0; o < px.length; o += 4) {
    const a = px[o + 3];
    for (let c = 0; c < 3; c++) data[o + c] = a > 0 ? Math.min(255, (255 * px[o + c]) / a) : 0;
    data[o + 3] = Math.min(255, 255 * a);
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.mipmaps = cutoutMips(data, size);
  tex.generateMipmaps = false;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
