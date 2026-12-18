// Our side of the river, laid out as a landscape plan (research/waterfront-plan, approved by the
// user 2026-12-03): data only, so the scene (waterfront.js builds the benches and steps,
// plants.js places the plants) and the plan drawing read the same numbers. From the house down
// to the water:
//   1 planted bank   low shrubs halfway down the grass slope (house.js ground.z0 to bankFoot)
//   2 grass verge    shade trees 12 m apart (the real waterfront's spacing), benches between them
//   3 promenade      the paved street (waterfront.js)
//   4 kerb, railing  unchanged
//   5 lawn           round the house
//   6 street ends    the street runs on to the ground's ends (site.js near.x0, x1), into the haze
//   7 steps          from the house's terrace down the bank to the street
//   - tree belt      far behind the house, so the horizon from the street is not empty
// Nothing tall stands in the middle window's view (VIEW below). Every place and size is a design
// choice, not a survey: ESTIMATES. Since 2026-12-18 the street, kerb, railing, benches and steps
// are not built (waterfront.js buildNearWaterfront: the user had them deleted); the plants stay.

import { SITE } from '../world/site.js';
import { HOUSE } from '../world/house.js';

const N = SITE.near, G = HOUSE.ground;
const zIn = N.waterline + N.width; // the street's inland edge (-11)

/** The middle window's view, as bearings (degrees, + towards +x) from its eye: kept clear of trees. */
export const VIEW = { eye: [-0.475, -4.62], from: -17, to: 58 };

/** True where a crown of `radius` at [x, z] stays out of the window's view wedge. */
export function clearOfView([x, z], radius) {
  const dx = x - VIEW.eye[0], dz = VIEW.eye[1] - z;
  const bearing = (Math.atan2(dx, dz) * 180) / Math.PI;
  const half = (Math.asin(Math.min(1, radius / Math.hypot(dx, dz))) * 180) / Math.PI;
  return bearing + half < VIEW.from || bearing - half > VIEW.to;
}

const along = (from, to, step) => {
  const out = [];
  for (let x = from; x <= to + 1e-9; x += step) out.push(x);
  return out;
};

export const NEAR_LAYOUT = {
  // 2: shade trees on the verge, 12 m apart, every one outside the window's view.
  trees: {
    z: zIn + 0.7, // on the flat verge between the slope's foot and the paving; the crown shades the benches and the walk
    xs: along(-154, 154, 12).map((x) => x + 2).filter((x) => clearOfView([x, zIn + 0.7], 4.5)),
    height: [6.5, 8], // m: grown, a young street tree (the far bank's street trees are 6 to 7.5)
    width: 7,
  },
  // 2: benches on the paving's inland edge, facing the river: one between each pair of trees,
  // and two in the open middle in front of the house.
  bench: {
    z: zIn - 0.45, // the bench's centre: its back 0.2 m off the verge
    length: 1.8,
    seat: { height: 0.45, depth: 0.45, slats: 4, slat: 0.06 },
    back: { height: 0.4, slats: 3, lean: 0.12 }, // above the seat; leans back this far at the top
    leg: 0.06,
    middle: [-0.5, 10.5],
  },
  // 1: low shrubs about 1.1 m tall, in loose threes along the middle of the slope, with a gap at the steps.
  shrubs: { along: 0.5, step: 2.3, height: [0.9, 1.3], width: 1.6 }, // along: how far down the slope (0 top, 1 foot)
  // 7: steps from the terrace down to the street, just right of the house's hedge, then a short
  // paved path across the verge.
  steps: { x: [3.0, 5.0], rise: 0.175, tread: 0.35, lead: 0.25, cheek: 0.25, cap: 0.05, nosing: 0.025 }, // cheek: the low side walls' width; cap: their coping's overhang and height; nosing: each tread's lip
  // - the tree belt behind the house: staggered rows, denser than the verge.
  belt: { z: [38, 62], xs: along(-150, 150, 9), height: [10, 15], width: 9 },
};

/** The bench centres (x): midway between neighbouring trees, plus the middle ones. */
/** The ground on the slope at fraction `t` down it (0 the terrace's edge, 1 the foot): [y, z]. */
export function onSlope(t) {
  return [G.y + (SITE.ground - G.y) * t, G.z0 + (G.bankFoot - G.z0) * t];
}

export function benchXs() {
  const xs = NEAR_LAYOUT.trees.xs, out = [...NEAR_LAYOUT.bench.middle];
  for (let i = 0; i < xs.length - 1; i++) if (xs[i + 1] - xs[i] < 13) out.push((xs[i] + xs[i + 1]) / 2);
  return out.sort((a, b) => a - b);
}
