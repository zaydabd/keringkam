// The carved lattice panels at the bottom of the back windows (PLAN.backWindows, window.lattice),
// after the user's photo W1 (research/INTERIOR-NOTES.md; not in the repo): a plaited band at the
// top and the bottom, between rails, and an interlaced field of diamonds, paired scroll rings and
// vase-shaped straps between them. The design is simplified, not traced. Cut from solid straps, so
// it has thickness, casts its own shadow and hides what is behind it. Material: lattice.

import { PLAN } from '../world/plan.js';
import { M } from './builder.js';
import { join, stroke, curl } from './shapes.js';

const BOTTOM = 0.09; // the panel starts above the bottom rail (room.js)
const HEIGHT = PLAN.window.lattice - BOTTOM;
const UNIT = 0.4; // one motif; each window shows a whole number of them
const RAIL = 0.022; // each rail (W1: about 3 px of a 55 px motif)
const BAND = 0.11; // each plaited band between two rails (W1: about 0.27 of a motif)
const STRAP = { half: 0.0165, high: 0.007, back: 0.009 }; // half width (W1: 8% of a motif), and thickness each side
const PLAIT = { half: 0.0098, high: 0.005, back: 0.004, over: 0.0045 }; // the woven strands, and how far one rides over the other

/** One panel `width` wide, its left bottom corner at the origin, facing +z. */
function panel(width) {
  const n = Math.max(1, Math.round(width / UNIT));
  const U = width / n;
  const k = U / UNIT; // the motif squeezed to a whole number
  const parts = [];
  let layer = 0; // each strap a hair higher than the last, so crossing faces never fight
  const strap = (pts, half = STRAP.half) => {
    const lift = (layer++ % 7) * 0.00035;
    parts.push(
      stroke(pts, {
        width: () => half * Math.min(1, k * 1.04),
        height: () => STRAP.high,
        section: 'strap',
        lift: () => lift,
        back: STRAP.back,
      }),
    );
  };
  const field = 2 * RAIL + BAND; // the field starts here, between the bands
  const F = (HEIGHT - 2 * field) / 2; // half the field's height
  const ym = HEIGHT / 2;
  const R = 0.075 * U; // scroll ring radius (centre line)
  const ring = (x, y) => {
    const lift = (layer++ % 7) * 0.00035;
    parts.push(
      stroke(curl([x, y], R, R, 0, Math.PI * 2, 10).slice(0, -1), {
        width: () => STRAP.half * 0.92 * Math.min(1, k * 1.04),
        height: () => STRAP.high * 1.1,
        section: 'strap',
        lift: () => lift,
        back: STRAP.back,
        closed: true,
      }),
    );
  };
  // Rails: at the panel's edges and between the bands and the field.
  for (const y of [RAIL / 2, HEIGHT - RAIL / 2, field - RAIL / 2, HEIGHT - field + RAIL / 2])
    strap(
      [
        [0, y],
        [width, y],
      ],
      RAIL / 2 + 0.003,
    );
  // The plait: two zigzag strands in opposite phase, each over then under the other.
  const p = U / 4; // W1: the weave crosses about twice per quarter motif
  for (const y0 of [RAIL, HEIGHT - RAIL - BAND])
    for (let c = 0; c < 8 * n; c++)
      for (const up of [1, -1]) {
        const x = (c * p) / 2;
        const over = (c % 2 ? up : -up) > 0;
        const pts = [
          [x, up > 0 ? y0 : y0 + BAND],
          [x + p / 2, up > 0 ? y0 + BAND : y0],
        ];
        if (over) pts.splice(1, 0, [x + p / 4, y0 + BAND / 2]); // it bends over the other
        parts.push(
          stroke(pts, {
            width: () => PLAIT.half * Math.min(1, k * 1.04),
            height: () => PLAIT.high,
            section: 'strap',
            lift: (t) => (over ? PLAIT.over : 0) * Math.sin(Math.PI * t),
            back: PLAIT.back,
          }),
        );
      }
  // The motif: a vase (diamond waist, straight sides, a neck ending in two scroll rings by the
  // band) at every unit, half ones at the panel's sides, and between two vases a touching pair of
  // rings with straps that step out to the rails.
  for (let i = 0; i <= n; i++) {
    const cx = i * U;
    for (const t of [1, -1]) {
      if ((i === 0 && t < 0) || (i === n && t > 0)) continue;
      const x = (a) => cx + t * a * U;
      for (const s of [1, -1]) {
        const y = (v) => ym + s * v * F; // v: 0 at the field's middle, 1 at its edge
        strap([
          [x(0.15), ym],
          [cx, y(0.22)],
          [x(0.22), y(0.4)],
          [x(0.22), y(0.6)],
          [x(0.075), y(0.72)],
          [x(0.075), y(0.84) - s * R],
        ]);
        ring(x(0.075), y(0.84));
        strap([
          [x(0.075), y(0.84) + s * R],
          [x(0.075), y(1.02)],
        ]);
        // from the ring of the pair, up, stepping out under the band
        strap([
          [x(0.425), ym + s * R],
          [x(0.425), y(0.45)],
          [x(0.33), y(0.65)],
          [x(0.33), y(1.02)],
        ]);
      }
      strap([
        [x(0.15), ym],
        [x(0.425) - t * R, ym],
      ]);
      ring(x(0.425), ym);
    }
  }
  return join(parts);
}

export function buildLattice(b) {
  for (const w of PLAN.backWindows) b.place('lattice', panel(w.x1 - w.x0), M(w.x0, BOTTOM, PLAN.room.z0 - 0.02), 0.04);
}
