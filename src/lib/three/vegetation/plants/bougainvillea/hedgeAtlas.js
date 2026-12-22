// The cards of the hedge under the windows, painted for a look from half a metre away: sprigs of
// pointed leaves on a stem and bunches of three-bract flowers, each shape with a thin dark
// contour, veins and a lighter side, painted from the back of the sprig to its front.
// Four cells side by side, as materials.js createAtlas (odd cells take the magenta ramp):
//   0, 2 two sprigs of leaves;  1, 3 two bunches of flowers.
// R = tone, G = the small cream flowers, B = how young (yellower and lighter) the leaf or how pale
// the vein is, A = cut-out. Original shapes; the leaf (ovate, tapering to a point) and the three
// papery bracts round slim cream tubes follow the sources in ../bougainvillea.js. Sizes are by eye.

import * as THREE from 'three';
import { mulberry32, range } from '../../../../utils/rng.js';
import { CELLS } from './materials.js';

const CONTOUR = 0.0055; // the contour's width, as a share of a cell
const { smoothstep, clamp } = THREE.MathUtils;

/** Half the width of a pointed leaf (length 1) at `t` along it, `w` at its widest: broad below the middle, drawn out to a point. */
const ovate = (t, w) => w * Math.sin(Math.PI * t ** 0.68) ** 0.8 * (1 - 0.5 * t ** 2);

/** A leaf from (x, y) along `rot`, `len` long: { box, paint(u, v) -> [inside distance, tone, flower, young] }. */
function leaf({ x, y, rot, len, tone, young, curl = 0 }) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return {
    box: [x - len, y - len, x + len, y + len],
    paint(px, py) {
      const t = ((px - x) * c + (py - y) * s) / len;
      if (t <= 0 || t >= 1) return null;
      const d = (-(px - x) * s + (py - y) * c) / len - curl * t * t; // the blade bends to one side
      const half = ovate(t, 0.31);
      const a = Math.abs(d);
      if (a > half) return null;
      const edge = Math.min(half - a, t * 0.5, (1 - t) * 0.35) * len;
      const rib = 1 - smoothstep(a, 0.004, 0.016 * (1.15 - t));
      // side veins: they leave the midrib towards the tip
      const k = (t - a * 0.9) * 6.5;
      const vein = (1 - smoothstep(Math.abs(k - Math.round(k)), 0.03, 0.12)) * (1 - smoothstep(a / half, 0.55, 0.9));
      const fold = d > 0 ? 1 : 0.86; // one half turns from the light
      const round = 1 - 0.1 * (a / half) ** 2;
      return [
        edge,
        Math.min(1, tone * fold * round * (1 + 0.1 * vein + 0.3 * rib)),
        0,
        young + 0.35 * rib + 0.1 * vein,
      ];
    },
  };
}

/** One papery bract: a broad pointed leaf, its veins darker than its blade. */
function bract({ x, y, rot, len, tone }) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return {
    box: [x - len, y - len, x + len, y + len],
    paint(px, py) {
      const t = ((px - x) * c + (py - y) * s) / len;
      if (t <= 0 || t >= 1) return null;
      const d = (-(px - x) * s + (py - y) * c) / len;
      const half = ovate(t, 0.43);
      const a = Math.abs(d);
      if (a > half) return null;
      const rib = 1 - smoothstep(a, 0.006, 0.02);
      const k = (t - a * 0.7) * 5;
      const vein = (1 - smoothstep(Math.abs(k - Math.round(k)), 0.03, 0.12)) * (1 - smoothstep(a / half, 0.5, 0.95));
      const deep = smoothstep(t, 0, 0.55); // darker in the flower's throat
      const edge = Math.min(half - a, t, (1 - t) * 0.4) * len;
      return [
        edge,
        tone * (0.72 + 0.28 * deep) * (d > 0 ? 1 : 0.92) * (1 - 0.14 * rib - 0.07 * vein),
        0,
        0.25 * smoothstep(t, 0.6, 1),
      ];
    },
  };
}

/** A round spot: a cream flower's star, or a stem's piece. */
const spot = ({ x, y, r, tone = 1, flower = 1, young = 0 }) => ({
  box: [x - r, y - r, x + r, y + r],
  paint(px, py) {
    const a = Math.atan2(py - y, px - x);
    const R = flower ? r * (0.8 + 0.2 * Math.cos(5 * a)) : r;
    const d = R - Math.hypot(px - x, py - y);
    return d <= 0 ? null : [d + CONTOUR * (flower ? 0.6 : 1), tone, flower, young];
  },
});

/** A sprig: a bent stem with stalked leaves on both sides, turned every way, the youngest at the tip. */
function sprig(rand) {
  const bend = range(rand, 0.1, 0.2) * (rand() < 0.5 ? -1 : 1);
  const at = (t) => [bend * (Math.sin(Math.PI * t) - 0.5), -0.42 + 0.62 * t];
  const line = (from, to, r0, r1, young) =>
    Array.from({ length: 40 }, (_, k) => {
      const t = k / 39;
      return spot({
        x: from[0] + (to[0] - from[0]) * t,
        y: from[1] + (to[1] - from[1]) * t,
        r: r0 + (r1 - r0) * t,
        tone: 0.85,
        flower: 0,
        young,
      });
    });
  const n = 6;
  let side = rand() < 0.5 ? -1 : 1;
  const leaves = [];
  for (let i = 0; i < n; i++) {
    const t = (i + range(rand, 0, 0.4)) / n;
    const from = at(t);
    side = -side;
    const rot = Math.PI / 2 - side * range(rand, 0.55, 1.75) * (1 - 0.35 * t);
    const stalk = range(rand, 0.05, 0.09);
    const [x, y] = [from[0] + stalk * Math.cos(rot), from[1] + stalk * Math.sin(rot)];
    // each leaf reaches no further than the cell's edge
    const reach = Math.min(
      Math.abs((Math.sign(Math.cos(rot)) * 0.485 - x) / (Math.cos(rot) || 1e-6)),
      Math.abs((Math.sign(Math.sin(rot)) * 0.485 - y) / (Math.sin(rot) || 1e-6)),
    );
    const len = Math.min(range(rand, 0.3, 0.44) * (1 - 0.25 * t), reach);
    leaves.push([
      ...line(from, [x, y], 0.007, 0.006, 0.4),
      leaf({
        x,
        y,
        rot,
        len,
        tone: range(rand, 0.68, 1),
        young: 0.45 * t * t + range(rand, 0, 0.12),
        curl: -side * range(rand, 0, 0.2),
      }),
    ]);
  }
  const stem = Array.from({ length: 12 }, (_, k) =>
    line(at(k / 12), at((k + 1) / 12), 0.011 - 0.0005 * k, 0.0105 - 0.0005 * k, 0.3),
  ).flat();
  const [x, y] = at(1);
  return [
    ...leaves.filter((_, i) => i % 2 === 0).flat(),
    ...stem,
    ...leaves.filter((_, i) => i % 2).flat(),
    leaf({ x, y, rot: Math.PI / 2 - bend * 2, len: 0.24, tone: 1, young: 0.6 }),
  ];
}

/** A bunch: flowers of three bracts round two or three cream stars, the outer ones behind. */
function bunch(rand) {
  const out = [];
  const spots = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + range(rand, -0.25, 0.25);
    const r = range(rand, 0.24, 0.29);
    spots.push([r * Math.cos(a), r * Math.sin(a), range(rand, 0.6, 0.86)]);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + range(rand, 0, 0.8);
    spots.push([0.1 * Math.cos(a), 0.1 * Math.sin(a), range(rand, 0.92, 1)]);
  }
  for (const [x, y, tone] of spots) {
    const turn = range(rand, 0, Math.PI * 2);
    for (let k = 0; k < 3; k++)
      out.push(
        bract({
          x,
          y,
          rot: turn + (k * 2 * Math.PI) / 3 + range(rand, -0.15, 0.15),
          len: range(rand, 0.17, 0.2),
          tone: tone * range(rand, 0.93, 1),
        }),
      );
    for (let k = 0; k < 2; k++) {
      const a = turn + 1 + k * 2.6;
      out.push(spot({ x: x + 0.022 * Math.cos(a), y: y + 0.022 * Math.sin(a), r: 0.026 }));
    }
  }
  return out;
}

export function createHedgeAtlas(size = 512) {
  const W = size * CELLS;
  const px = new Float32Array(W * size * 4); // premultiplied, as shapes are painted over each other
  const cells = [sprig(mulberry32(5)), bunch(mulberry32(8)), sprig(mulberry32(21)), bunch(mulberry32(34))];
  const soft = 1 / size; // the shapes' edges are about a texel soft
  cells.forEach((shapes, cell) => {
    for (const { box, paint } of shapes) {
      const [x0, y0, x1, y1] = box.map((v) => clamp(Math.floor((v + 0.5) * size), 0, size - 1));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const hit = paint((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5);
          if (!hit) continue;
          const [edge, tone, flower, young] = hit;
          const a = Math.min(1, edge / soft);
          const line = flower ? 1 : 0.45 + 0.55 * smoothstep(edge, CONTOUR * 0.5, CONTOUR * 1.3);
          const i = (y * W + cell * size + x) * 4;
          for (const [c, v] of [
            [0, tone * line],
            [1, flower],
            [2, clamp(young, 0, 1) * line],
            [3, 1],
          ])
            px[i + c] = px[i + c] * (1 - a) + v * a;
        }
    }
  });
  const data = new Uint8Array(px.length);
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    for (let c = 0; c < 3; c++) data[i + c] = a > 0 ? Math.min(255, (255 * px[i + c]) / a) : 0;
    data[i + 3] = Math.min(255, 255 * a);
  }
  const tex = new THREE.DataTexture(data, W, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
