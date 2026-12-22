// Where the house's plants stand, as data. The window ledges stay bare (the user, 2026-12-23).
// vegetation/stylised.js grows the plants at these entries. An entry's `seed` picks the plant's shape; its `fit` keeps its plant off
// what stands round it: `hits(x, y, z)` is true where no leaf or stem may go (m, the room), and
// `mouth` how far from the middle its stems may stand (m), `pot` the rim its vines hang over (vegetation/plants/satinPothos.js).

import { curtainEdge } from '../curtains.js';

const inside = (box) => (x, y, z) => x > box[0] && x < box[1] && y > box[2] && y < box[3] && z > box[4] && z < box[5];

/** What the room's plants keep clear of: the floor, the window wall, its curtains (and their swing), the settee, the left chair. */
function roomAround(PLAN) {
  const { z0 } = PLAN.room;
  const { settee: s, chairs } = PLAN;
  const c = chairs[0];
  const solids = [
    [s.x - s.w / 2 - 0.02, s.x + s.w / 2 + 0.02, 0, s.back + 0.07, s.z - s.d / 2 - 0.09, s.z + s.d / 2 + 0.05],
    [c.x - c.d / 2 - 0.09, c.x + c.d / 2 + 0.05, 0, c.back + 0.07, c.z - c.w / 2 - 0.02, c.z + c.w / 2 + 0.02], // turned to face the settee's side
  ].map(inside);
  const w = PLAN.backWindows[0];
  return (x, y, z) => {
    if (y < 0.03 || solids.some((hit) => hit(x, y, z))) return true;
    if (z > z0 + 0.36) return false; // past the curtains' longest swing (wind/settings.js curtain.most)
    if (x < w.x0 || x > w.x1) return true;
    const reach = curtainEdge(w, y) + 0.045 + (y < PLAN.window.tie ? 0.15 * (1 - y / PLAN.window.tie) : 0);
    return x < w.x0 + reach || x > w.x1 - reach;
  };
}

const JAR = { width: 0.28, height: 0.3 }; // the floor plant's jar
const STAND = { width: 0.3, height: 0.6 }; // the plant stand with its bowl

/** Where the floor plant and the plant stand are: clear of the curtains' swing, the settee, the left chair and each other. */
function floorSpots(PLAN) {
  const { z0 } = PLAN.room;
  const [w0] = PLAN.backWindows;
  return {
    jar: [(w0.x1 + (PLAN.settee.x - PLAN.settee.w / 2)) / 2 - 0.13, 0, z0 + 0.68],
    stand: [(w0.x0 + w0.x1) / 2 - 0.1, 0, z0 + 0.9],
  };
}

/** The pots that stand on the floor, for the painted shadows and the boards' shine (surfaces.js): place, foot radius, width, and what hides the windows' mirror image (from, to: m up). */
export function floorPots(PLAN) {
  const { jar, stand } = floorSpots(PLAN);
  return [
    { at: jar, foot: JAR.width / 2, width: JAR.width, top: [0, 0.75] },
    { at: stand, foot: STAND.width / 2, width: STAND.width, top: [0.3, 0.8] },
  ];
}

/**
 * Placeholder plants inside the room, away from the window ledges. After interior-design guides:
 * mix upright and trailing shapes, let trailers spill down, and keep plants back from the glass. Sizes are guesses.
 */
export function roomPlantsProposal(PLAN) {
  const { z0 } = PLAN.room;
  const [w0] = PLAN.backWindows;
  const table = PLAN.tables[0];
  const out = [];
  const spots = floorSpots(PLAN);
  const around = roomAround(PLAN);
  // Upright floor plant between the left window and the settee, far enough into the room that the
  // curtain swings behind it. Its leaves stay above the jar's lip.
  const [jx, , jz] = spots.jar;
  const lip = (x, y, z) => y < JAR.height + 0.012 && Math.hypot(x - jx, z - jz) > JAR.width * 0.3;
  out.push({
    group: 'proposed: floor pot (upright)',
    kind: 'planter',
    at: spots.jar,
    ...JAR,
    yaw: 0,
  });
  out.push({
    group: 'proposed: Chinese evergreen (floor)',
    kind: 'fern',
    at: [jx, 0.25, jz],
    width: 0.38,
    height: 0.75,
    yaw: 0,
    seed: 5,
    fit: { mouth: JAR.width * 0.19, hits: (x, y, z) => around(x, y, z) || lip(x, y, z) },
  });
  // Tall upright plant in the back-left corner, clear of the window.
  out.push({
    group: 'proposed: floor pot (upright)',
    kind: 'planter',
    at: [w0.x0 - 0.5, 0, z0 + 0.4],
    width: 0.4,
    height: 0.4,
    yaw: 0,
  });
  out.push({
    group: 'proposed: rubber plant (Ficus elastica)',
    kind: 'fern',
    at: [w0.x0 - 0.5, 0.35, z0 + 0.4],
    width: 0.6,
    height: 1.2,
    yaw: 0,
  });
  // A small upright pot on the back low table.
  const tx = table.x0 + 0.3,
    tz = (table.z0 + table.z1) / 2;
  out.push({
    group: 'proposed: table pot (small upright)',
    kind: 'planter',
    at: [tx, table.h, tz],
    width: 0.14,
    height: 0.12,
    yaw: 0,
  });
  out.push({
    group: 'proposed: Chinese evergreen (table)',
    kind: 'bush',
    at: [tx, table.h + 0.1, tz],
    width: 0.18,
    height: 0.18,
    yaw: 0,
    seed: 4,
  });
  // A low plant stand about 0.9 m in front of the left window (below its rail, so the view stays
  // open), its trailer spilling over the bowl. On the right it would hide
  // behind the front armchair.
  const [sx, , sz] = spots.stand;
  const standH = STAND.height;
  out.push({ group: 'proposed: plant stand', kind: 'planter', at: spots.stand, ...STAND, yaw: 0 });
  out.push({
    group: 'proposed: satin pothos (stand)',
    kind: 'bush',
    at: [sx, standH - 0.03, sz],
    width: 0.4,
    height: 0.22,
    yaw: 0,
    seed: 1,
    fit: {
      pot: { radius: STAND.width * 0.49, rim: 0.03, drop: [0.2, 0.44] },
      hits: (x, y, z) =>
        around(x, y, z) || (y < standH + 0.012 && Math.hypot(x - sx, z - sz) < STAND.width / 2 + 0.004),
    },
  });
  out.push({
    group: 'proposed: satin pothos trailing',
    kind: 'vine',
    at: [sx, standH - 0.4, sz + 0.17],
    width: 0.26,
    height: 0.4,
    depth: 0.15,
    yaw: 0,
  });
  return out;
}
