// Where the river gets into the house, and where each stream of it starts (metres, room space):
// over the windows' lattice rails and the side window's sill, through the lattice, through the
// joints between the wall boards, and up between the floor boards (the house stands on stilts).
// pour.js draws them; which of them run follows the two water heights.

import { mulberry32 } from '../../../utils/rng.js';
import { PLAN } from '../world/plan.js';
import { boardSeams } from '../house/room.js';

export const WALL = 0,
  FLOOR = 1,
  SILL = 2;

const SILLS = {
  back: PLAN.window.lattice + 0.06, // the top of the rail (house/room.js)
  side: PLAN.sideWindow.y0 + 0.016,
};
const WELLS = 16;
const CLEAR = 0.05; // m a well keeps from the furniture

/** Whether the floor at (x, z) is open: nothing stands over it, and the seat (at the origin) has it in view. */
function open(x, z) {
  const near = (cx, cz, w, d) => Math.abs(x - cx) < w / 2 + CLEAR && Math.abs(z - cz) < d / 2 + CLEAR;
  const seats = [...PLAN.chairs, PLAN.settee].some((s) => near(s.x, s.z, Math.max(s.w, s.d), Math.max(s.w, s.d)));
  const tables = PLAN.tables.some((t) => near((t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2, t.x1 - t.x0, t.z1 - t.z0));
  return !seats && !tables && Math.abs(x) < 0.72 * -z;
}

/**
 * Returns { pours, jets, wells }. A pour: { from (the middle of the sill), along (half its length),
 * dir, kind, size (the thickest it runs, m), gain }; a jet the same with `along` 0 and `size` its
 * width; a well: [x, z], a place on a floor joint, with its own jets among `jets`.
 */
export function findLeaks() {
  const { x0, x1, z0, z1 } = PLAN.room;
  const rand = mulberry32(23);
  const within = (a, b) => a + (b - a) * rand();
  const seams = boardSeams();
  const none = [0, 0, 0];

  const pours = PLAN.backWindows.map((w) => ({
    from: [(w.x0 + w.x1) / 2, SILLS.back, z0 + 0.015],
    along: [(w.x1 - w.x0) / 2 - 0.015, 0, 0],
    dir: [0, 0, 1],
    kind: SILL,
    size: 0.26,
    gain: 1,
  }));
  const s = PLAN.sideWindow;
  pours.push({
    from: [x1 - 0.1, SILLS.side, (s.z0 + s.z1) / 2],
    along: [0, 0, (s.z1 - s.z0) / 2 - 0.02],
    dir: [-1, 0, 0],
    kind: SILL,
    size: 0.17,
    gain: 0.8,
  });

  const jets = [];
  const jet = (from, dir, kind, size, gain) => {
    const l = Math.hypot(...dir);
    jets.push({ from, along: none, dir: dir.map((v) => v / l), kind, size, gain });
  };
  // The lattice's holes: in rows, a little out of line, each its own way.
  for (const w of PLAN.backWindows) {
    const n = Math.round((w.x1 - w.x0) / 0.125);
    for (const y of [0.15, 0.27, 0.42, 0.56, 0.7, 0.84, 0.97, 1.05])
      for (let i = 0; i < n; i++)
        jet(
          [w.x0 + ((i + 0.5 + within(-0.3, 0.3)) / n) * (w.x1 - w.x0), y + within(-0.04, 0.04), z0 + 0.002],
          [within(-0.16, 0.16), within(-0.05, 0.2), 1],
          WALL,
          within(0.011, 0.026),
          within(0.7, 1.05),
        );
  }
  // The joints between the wall boards: thin and hard, a few to each.
  const wall = (a, at, dir) => {
    for (let y = within(0.12, 0.5); y < 1.95; y += within(0.3, 0.75))
      jet(at(a, y), dir(), WALL, within(0.005, 0.012), within(0.75, 1.25));
  };
  for (const x of seams.back)
    wall(
      x,
      (a, y) => [a, y, z0 + 0.004],
      () => [within(-0.12, 0.12), within(0, 0.35), 1],
    );
  for (const [list, x, way] of [
    [seams.side, x1 - 0.004, -1],
    [seams.left, x0 + 0.004, 1],
  ])
    for (const z of list)
      if (z < z1 - 1.6)
        wall(
          z,
          (a, y) => [x, y, a],
          () => [way, within(0, 0.35), within(-0.12, 0.12)],
        );
  // The floor: at a few places on its joints, a fan of water along the joint.
  const wells = [];
  for (let tries = 0; wells.length < WELLS && tries < 4000; tries++) {
    const x = seams.floor[Math.floor(rand() * seams.floor.length)],
      z = within(z0 + 0.7, -0.75);
    if (!open(x, z) || wells.some((w) => Math.hypot(w[0] - x, w[1] - z) < 0.55)) continue;
    wells.push([x, z]);
    const strong = within(0.6, 1);
    for (let k = -3; k <= 3; k++)
      jet(
        [x, 0, z + k * 0.022],
        [within(-0.1, 0.1), 1, k * 0.085 + within(-0.05, 0.05)],
        FLOOR,
        within(0.007, 0.014),
        strong * (1 - 0.07 * k * k) * within(0.8, 1.1),
      );
  }
  return { pours, jets, wells };
}
