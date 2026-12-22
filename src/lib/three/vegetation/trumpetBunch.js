// The picture on the near pink trumpet trees' cards (plants/treeStudies.js tabebuiaNear): one round
// bunch of trumpet flowers seen from outside, the outer ones tilted away with their tubes showing,
// the front ones open, five ruffled petals round a pale yellow throat, and a few closed buds.
// Form after the sources in plants/treeStudies.js (Tabebuia rosea: round heads of trumpet flowers);
// an original drawing, sizes by eye. RGB multiplies the tree's tones, A is the cut-out.

import * as THREE from 'three';
import { mulberry32, range } from '../../utils/rng.js';
import { cutoutMips } from './cutoutMips.js';

const { smoothstep, lerp } = THREE.MathUtils;
const LINE = 0.006; // the contour, as a share of the card
const THROAT = [1.0, 0.93, 0.62];

/** The open mouth of a flower at (x, y), facing along `away` by `tilt` (0 at us .. 1 side on). */
function mouth({ x, y, r, away, tilt, turn, shade }) {
  const c = Math.cos(away);
  const s = Math.sin(away);
  const flat = 1 - 0.55 * tilt;
  return {
    reach: [x, y, r * 1.15],
    paint(px, py) {
      const u = ((px - x) * c + (py - y) * s) / flat;
      const v = -(px - x) * s + (py - y) * c;
      const a = Math.atan2(v, u) + turn;
      const d = Math.hypot(u, v);
      const lobe = Math.abs(Math.cos(2.5 * a)) ** 0.7;
      const R = r * (0.6 + 0.42 * lobe + 0.018 * Math.sin(20 * a + turn * 5));
      if (d > R) return null;
      const t = d / R;
      // the throat sits towards the far side of a tilted flower
      const td = Math.hypot(u + r * 0.25 * tilt, v) / r;
      const throat = 1 - smoothstep(td, 0.12, 0.34);
      const ray =
        (1 - smoothstep(Math.abs(Math.sin(2.5 * a)), 0, 0.12)) *
        smoothstep(t, 0.3, 0.5) *
        (1 - smoothstep(t, 0.7, 0.95));
      const seam = (1 - smoothstep(lobe, 0.25, 0.6)) * smoothstep(t, 0.35, 0.7); // between two petals
      const tone = shade * (0.8 + 0.2 * smoothstep(t, 0.2, 0.85)) * (1 - 0.1 * ray - 0.2 * seam);
      const deep = 0.72 + 0.28 * smoothstep(td, 0.02, 0.14); // the hole of the tube
      return [(R - d) * flat, THROAT.map((k) => lerp(tone, k * deep, throat))];
    },
  };
}

/** A tube (or a bud) from (x0, y0) to (x1, y1), widening from r0 to r1. */
function tube({ x0, y0, x1, y1, r0, r1, shade, round = false }) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const L2 = dx * dx + dy * dy;
  return {
    reach: [(x0 + x1) / 2, (y0 + y1) / 2, Math.sqrt(L2) / 2 + Math.max(r0, r1)],
    paint(px, py) {
      const f = ((px - x0) * dx + (py - y0) * dy) / L2;
      const t = Math.min(1, Math.max(0, f));
      if (!round && (f < 0 || f > 1)) return null;
      const d = Math.hypot(px - x0 - dx * t, py - y0 - dy * t);
      const R = round
        ? r1 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.02)) ** 0.8)
        : lerp(r0, r1, t * t);
      if (d > R) return null;
      const tone = shade * (0.94 - 0.2 * (d / R) ** 2) * lerp(0.82, 1, t);
      return [R - d, [tone, tone, tone]];
    },
  };
}

function flowers(rand) {
  const out = [];
  const add = (dist, count, r, tilt, shade, from) => {
    const start = range(rand, 0, Math.PI * 2);
    for (let i = 0; i < count; i++) {
      const away = start + ((i + range(rand, -0.18, 0.18)) / count) * Math.PI * 2;
      const D = dist * range(rand, 0.94, 1.04);
      const x = D * Math.cos(away);
      const y = D * Math.sin(away);
      const s = range(rand, ...shade);
      if (from !== undefined)
        out.push(
          tube({
            x0: from * Math.cos(away),
            y0: from * Math.sin(away),
            x1: x,
            y1: y,
            r0: 0.02,
            r1: r * 0.42,
            shade: s * 0.86,
          }),
        );
      out.push(mouth({ x, y, r: r * range(rand, 0.93, 1.07), away, tilt, turn: range(rand, 0, 6.28), shade: s }));
    }
  };
  for (let i = 0; i < 6; i++) {
    // buds round the edge
    const a = range(rand, 0, Math.PI * 2);
    out.push(
      tube({
        x0: 0.2 * Math.cos(a),
        y0: 0.2 * Math.sin(a),
        x1: 0.44 * Math.cos(a),
        y1: 0.44 * Math.sin(a),
        r0: 0.01,
        r1: 0.032,
        shade: range(rand, 0.68, 0.8),
        round: true,
      }),
    );
  }
  add(0.335, 8, 0.145, 0.75, [0.72, 0.88], 0.08);
  add(0.185, 5, 0.145, 0.4, [0.84, 0.96], 0.03);
  add(0.03, 1, 0.14, 0.1, [1, 1]);
  return out;
}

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
        const line = 0.62 + 0.38 * smoothstep(edge, LINE * 0.4, LINE * 1.3);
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
