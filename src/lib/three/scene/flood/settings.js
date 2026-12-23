// The river comes in (the user, 2026-12-23: "lets try something even more crazy", then "go" to the
// river flooding the room): every number of it. The button beside Walk switches it on and off; it
// always starts off. Heights are metres in the room's space (the floor is y = 0).

import { SITE } from '../world/site.js';

export const FLOOD = {
  rise: 17, // s from the river's own level to full
  drain: 9, // s back
  // The water's height along the way (0 .. 1): up the bank, over the floor, past the eye at the seat
  // (0.9), to just over the windows, under the ceiling (2.7).
  way: [
    [0, SITE.water],
    [0.22, -0.12],
    [0.34, 0.12],
    [0.62, 0.95],
    [1, 2.28],
  ],
  front: { from: 0.27, to: 0.45, reach: 7.6 }, // the share of the way over which the first water runs in over the floor, and how far (m from the window wall)
  // The water itself, a metre: how much of each colour is lost, and what it shines back (the river's
  // jade, not its mud, so the room can still be seen).
  loss: [0.2, 0.068, 0.064],
  glow: [0.022, 0.17, 0.165], // times the daylight, far into open water
  indoors: 0.42, // the water's own light deep in the room, against outside
  outward: 2.4, // m from the window wall over which that light falls away
  beams: 0.075, // sunlight caught in the water, a metre
  caustics: { room: 1, ceiling: 0.55 }, // how strongly the ripples of light show on what is under water, and thrown up on what is over it
  tile: 2.2, // m: the wave pattern repeats
  ripple: 0.013, // m: the small waves' height, about
  swell: 0.02, // m: the slow waves'
};

/** The water's height at `p` (0 .. 1) of the way in, eased between the points of FLOOD.way. */
export function levelAt(p) {
  const W = FLOOD.way;
  if (p <= 0) return W[0][1];
  for (let i = 1; i < W.length; i++) {
    const [a, ya] = W[i - 1],
      [b, yb] = W[i];
    if (p > b) continue;
    const slope = (j) => {
      if (j <= 0 || j >= W.length - 1) return 0;
      // the gentler of the two sides, so the water never turns back (monotone)
      const s = (k) => (W[k + 1][1] - W[k][1]) / (W[k + 1][0] - W[k][0]);
      return (2 * s(j - 1) * s(j)) / (s(j - 1) + s(j));
    };
    const h = b - a,
      t = (p - a) / h;
    const t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ya +
      (t3 - 2 * t2 + t) * h * slope(i - 1) +
      (3 * t2 - 2 * t3) * yb +
      (t3 - t2) * h * slope(i)
    );
  }
  return W[W.length - 1][1];
}

/** How far up the way the water stands at `level` m (the other way round, for ?flood=level). */
export function wayTo(level) {
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (levelAt(mid) < level) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
