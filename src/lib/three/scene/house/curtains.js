// Gathered valances and tied-back curtains at every window (PLAN.window, backWindows, sideWindow),
// with their rods, rings and tie-backs. Materials: valance, sheer (the cloth, which the wind
// moves), frame (rods and rings), ties (the ties and their knobs).

import * as THREE from 'three';
import { INTERIOR_THEME as THEME } from '../themes/index.js';
import { PLAN } from '../world/plan.js';
import { V, M, linear } from './builder.js';
import { ss, flip, loft, turned } from './shapes.js';
import { finialProfile } from './turning.js';

const TAU = Math.PI * 2;

/** The curtains' own sizes (m): what hangs from what. The wind reads the rods (house/index.js). */
export const CURTAIN = {
  rod: 2.31, // the back windows' curtain rod, hidden behind the valance
  valanceRod: 2.435,
  fullness: 1.4, // the print's width against the width it hangs at (real cloth: about 2, but the folds would hide the flowers)
  beforeSettee: 0.13, // how far the cloth behind the settee may swing towards its back
};

/**
 * A cloth grid of (nu + 1) x (nv + 1) points: at(u, v) gives [x, y, z, cloth across, cloth up,
 * pleat], where pleat (0..1) is how deep in a fold the point lies (surfaces.js shadePleats).
 */
function cloth(nu, nv, at) {
  const position = [];
  const uv = [];
  const pleat = [];
  const index = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const [x, y, z, a, b, deep] = at(i / nu, j / nv);
      position.push(x, y, z);
      uv.push(a, b);
      pleat.push(deep);
      if (i < nu && j < nv) {
        const k = j * (nu + 1) + i;
        index.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('pleat', new THREE.Float32BufferAttribute(pleat, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const PANEL = 0.37; // m: the widest a back window's curtain hangs, each side
const WAIST = 0.082; // at its tie
const panelOf = (w) => Math.min(PANEL, (w.x1 - w.x0) * 0.36);
// Its width a share `above` or `below` the tie (the band itself holds a little of both).
const past = (t) => Math.max(0, (t - 0.036) / 0.964);
const spread = (width, above, below) =>
  WAIST + (above > 0 ? (width - WAIST) * past(above) ** 0.56 : 0.115 * past(below) ** 0.62);

/** How far a back window's tied curtain reaches in from its jamb at height y (m), at rest. */
export function curtainEdge(w, y) {
  const tie = PLAN.window.tie;
  return spread(
    panelOf(w),
    Math.min(1, Math.max(0, (y - tie) / (CURTAIN.rod - tie))),
    Math.min(1, Math.max(0, (tie - y) / tie)),
  );
}

/** The fold a cloth makes at u (0..1): rounded crests, tighter hollows, no two folds quite alike. */
function fold(u, folds, seed) {
  const s = u * folds + 0.16 * Math.sin(u * folds * 1.7 + seed) + 0.1 * Math.sin(u * folds * 0.61 + seed * 2.3);
  const c = 0.5 - 0.5 * Math.cos(s * TAU);
  return Math.pow(c, 0.8) * (0.84 + 0.16 * Math.sin(Math.floor(s) * 2.4 + seed));
}

/**
 * A valance gathered on its rod: a small ruffle stands up above it, the cloth is pinched round it
 * and opens into deep folds below, with a waved hem. Its ends turn back to the wall. Local frame:
 * centred on x = 0, the rod at y = 0, z = 0 the wall side of the cloth. The print's bottom edge
 * (its border) lies on the hem.
 */
function valance(width, drop, reach, seed) {
  const head = 0.036;
  const folds = Math.round(width / 0.062);
  const nv = 9;
  const rows = [head, head * 0.45, 0.009, -0.009, -0.03, -0.075, -0.14, -0.21, -0.28, -drop];
  return cloth(folds * 5, nv, (u, v) => {
    const y = rows[Math.round(v * nv)];
    const f = fold(u, folds, seed);
    const open = y > 0 ? ss(y, 0.005, head) * 0.55 : ss(-y, 0.008, drop) * 0.9 + 0.1;
    const end = Math.min(u, 1 - u) * width;
    const turn = 1 - ss(end, 0, 0.05); // the ends curve back to the wall
    const flare = 0.018 * ss(-y, 0, drop);
    const z = 0.024 + (0.004 + 0.036 * f) * open + flare; // in front of the rod in its pocket
    const hem = y === -drop ? 0.014 * Math.cos(u * folds * TAU * 0.5) - 0.006 * f : 0;
    return [
      (u - 0.5) * width,
      y + hem,
      z * (1 - turn) - reach * turn,
      u * width * 1.35,
      y + drop,
      (1 - f) ** 2 * open * 0.8,
    ];
  });
}

/**
 * A curtain hanging from `top` to `bottom`, from x = 0 towards +x, facing +z. With a `tie` height
 * its leading edge falls straight, then sweeps in to the tie, where the folds bunch; below it the
 * tail opens again and its hem hangs a little higher where the cloth went the longer way.
 */
function curtain({ width, top, bottom, tie = null, folds, depth, seed }) {
  const nv = tie == null ? 9 : 20;
  // Rows closer together round the tie.
  const row = (v) => {
    if (tie == null) return top + (bottom - top) * v;
    const at = (top - tie) / (top - bottom);
    return v < 0.62
      ? top + (tie - top) * (1 - (1 - v / 0.62) ** 1.35)
      : tie + (bottom - tie) * ((v - 0.62) / 0.38) ** (1.1 + at * 0.2);
  };
  return cloth(folds * 6, nv, (u, v) => {
    let y = row(v);
    let w = width;
    let deep = depth * (0.55 + 0.45 * ss(v, 0, 0.25));
    let out = 0;
    if (tie != null) {
      const above = Math.max(0, (y - tie) / (top - tie));
      const below = Math.max(0, (tie - y) / (tie - bottom));
      w = spread(width, above, below);
      const bunch = Math.exp(-(((y - tie) / 0.1) ** 2));
      // over the tie the cloth blouses out a little
      const blouse = Math.exp(-(((y - tie - 0.13) / 0.09) ** 2));
      deep *= 1 - 0.4 * bunch;
      out = 0.026 * Math.sin(Math.PI * u) * (bunch + 0.9 * blouse) + 0.03 * bunch * u;
      y += 0.075 * u * u * ss(below, 0.45, 1); // the hem, higher at the leading edge
    }
    const lean = 0.03 * Math.sin(v * 5 + seed) * (tie == null ? 0.2 : 0.12); // folds wander a little
    const f = fold(u + lean * u * (1 - u), folds, seed);
    const hem = v === 1 ? -0.006 * f : 0;
    return [
      u * w,
      y + hem,
      deep * f + out,
      u * width * CURTAIN.fullness,
      y,
      (1 - f) ** 2 * (0.45 + 0.55 * ss(v, 0, 0.3)),
    ];
  });
}

/** A rod along x, `length` long about x = 0, with an onion finial at each end. */
function rod(b, length, r, m) {
  const pole = turned(
    [
      [0, -length / 2],
      [r, -length / 2],
      [r, length / 2],
      [0, length / 2],
    ],
    8,
  );
  b.place('frame', pole, M(0, 0, 0, 0, 0, Math.PI / 2).premultiply(m), 0.06);
  for (const s of [-1, 1])
    b.place(
      'frame',
      turned(finialProfile(r * 1.9, r * 6), 8),
      M(s * (length / 2 - 0.002), 0, 0, 0, 0, (-s * Math.PI) / 2).premultiply(m),
      0.06,
    );
}

const HOOK = [-0.04, 0]; // where the tie is held, on the window's frame beside the cloth: x, z in the curtain's space
// The tie from the hook to the curtain's leading edge: it widens as it goes round the cloth, and hangs down from the hook.
const tieHalf = (x) => 0.007 + 0.016 * ss(x, HOOK[0], 0.03);
const tieRise = (x) => 0.036 * (1 - ss(x, HOOK[0] - 0.02, 0.1));

/**
 * The tie round the curtain `g` (in its own space, gathered at height `tie`): a sash drawn close
 * round the folds and back to a brass hook on the window's frame, with a gold cord along its edges.
 */
function tieBack(b, g, tie, m, mirrored) {
  const C = THEME.materials.trimmings;
  // Points all over the cloth near the tie.
  const p = g.attributes.position;
  const across = p.array.findIndex((v, i) => i % 3 === 0 && i > 0 && v === p.array[0]) / 3; // points in a row
  const near = [];
  for (let k = 0; k + across < p.count; k++)
    for (let t = 0; t < 1; t += 0.1) {
      const [x, y, z] = ['getX', 'getY', 'getZ'].map((get) => p[get](k) * (1 - t) + p[get](k + across) * t);
      if (Math.abs(y - tie) < 0.1) near.push([x, y, z]);
    }
  const turns = Array.from({ length: 32 }, (_, i) => [Math.cos((i / 32) * TAU), Math.sin((i / 32) * TAU)]);
  // The line round the cloth and the hook, pulled tight, `off` m outside them, at `s` (-1..1) of the tie's width.
  const ring = (s, off, dy = 0) => {
    const height = (x) => tie + tieRise(x) + s * tieHalf(x) + dy;
    const held = near.filter(([x, y]) => Math.abs(y - height(x)) < 0.009).map(([x, , z]) => [x, z]);
    held.push(HOOK);
    return turns.map(([c, d]) => {
      const [x, z] = held.reduce((far, q) => (q[0] * c + q[1] * d > far[0] * c + far[1] * d ? q : far));
      return [x + c * off, height(x + c * off), z + d * off];
    });
  };
  const place = (shape, colour, at = M(0, 0, 0)) => {
    if (mirrored) flip(shape);
    b.place('ties', shape, at.premultiply(m), 0.04, false, linear(colour));
  };
  place(
    loft([
      ring(-1, 0.002),
      ring(-1, 0.006),
      ring(-0.5, 0.0085),
      ring(0, 0.009),
      ring(0.5, 0.0085),
      ring(1, 0.006),
      ring(1, 0.002),
      ring(0.5, 0.0035), // and back down inside
      ring(0, 0.0035),
      ring(-0.5, 0.0035),
      ring(-1, 0.002),
    ]),
    C.tie,
  );
  const cord = Array.from({ length: 7 }, (_, i) => (i / 6) * TAU);
  for (const s of [-1, 1])
    place(loft(cord.map((a) => ring(s, 0.0062 + 0.0026 * Math.cos(a), 0.0026 * Math.sin(a)))), C.brass);
  // The hook: a rose on the frame, its stem through the tie's loop, and a knob that keeps the tie on.
  const hook = turned(
    [
      [0, -0.03],
      [0.016, -0.03],
      [0.016, -0.018],
      [0.005, -0.014],
      [0.004, 0.013],
      [0.011, 0.015],
      [0.013, 0.021],
      [0.008, 0.027],
      [0, 0.028],
    ],
    12,
  );
  place(hook, C.brass, M(HOOK[0], tie + tieRise(HOOK[0]), HOOK[1], Math.PI / 2, 0, 0));
}

export function buildCurtains(b) {
  const { z0, x1 } = PLAN.room;
  const W = PLAN.window;
  const drop = CURTAIN.valanceRod - W.valance[0];
  PLAN.backWindows.forEach((w, i) => {
    const ww = w.x1 - w.x0;
    const cx = (w.x0 + w.x1) / 2;
    const zv = z0 + 0.118; // in front of the curtains
    b.place('valance', valance(ww + 0.22, drop, 0.074, i * 1.9), M(cx, CURTAIN.valanceRod, zv), 0.04, false);
    rod(b, ww + 0.25, 0.0105, M(cx, CURTAIN.valanceRod, zv + 0.012));
    rod(b, ww + 0.06, 0.009, M(cx, CURTAIN.rod, z0 + 0.075));
    const panel = panelOf(w);
    for (const side of [1, -1]) {
      const g = curtain({
        width: panel,
        top: CURTAIN.rod + 0.012,
        bottom: 0.045,
        tie: W.tie,
        folds: Math.max(4, Math.round(panel / 0.055)),
        depth: 0.034,
        seed: i * 3.1 + side,
      });
      // The left panel hangs from the left jamb towards +x; the right one is mirrored.
      const m = new THREE.Matrix4()
        .makeScale(side, 1, 1)
        .premultiply(M(side > 0 ? w.x0 + 0.005 : w.x1 - 0.005, 0, z0 + 0.058));
      tieBack(b, g, W.tie, m, side < 0);
      b.place('sheer', side > 0 ? g : flip(g), m.clone(), 0.05, false);
    }
  });
  // Right-wall window: a long curtain drawn across, in the same pattern as the others (the user, 2026-12-04), on a rod with rings.
  const s = PLAN.sideWindow;
  const length = s.z1 - s.z0 + 0.16;
  const mid = (s.z0 + s.z1) / 2;
  const top = W.y1 + 0.05;
  const turn = M(x1 - 0.062, 0, mid, 0, -Math.PI / 2, 0);
  const folds = 13;
  const g = curtain({ width: length - 0.06, top, bottom: s.y0 + 0.03, folds, depth: 0.05, seed: 4.2 });
  b.place('sheer', g, M(-(length - 0.06) / 2, 0, 0).premultiply(turn), 0.03, false);
  const yr = top + 0.024;
  rod(b, length + 0.1, 0.0125, M(0, yr, 0.026).premultiply(turn));
  for (let k = 0; k < folds; k++) {
    const x = ((k + 0.5) / folds - 0.5) * (length - 0.1);
    b.place(
      'frame',
      new THREE.TorusGeometry(0.0195, 0.0042, 4, 12),
      M(x, yr - 0.006, 0.026, 0, Math.PI / 2, 0).premultiply(turn),
      0.1,
    );
  }
  // Two brackets hold it to the wall.
  for (const e of [-1, 1]) {
    const at = (z) => V(e * (length / 2 + 0.02), yr - 0.004, z).applyMatrix4(turn);
    b.pole('frame', at(0.026), at(-0.06), 0.008, 0.06, 8);
  }
}
