// Where the Darul Hana Bridge stands (bridge.js builds and paints it): its size and the model's
// measured points, kept apart from the model file so the far bank (and Node)
// can use them without loading it.

import * as THREE from 'three';
import { SITE } from '../world/site.js';

export const BRIDGE = {
  real: 2.65, // metres per model unit at real size: towers about 49 m above the water, about 318 m long (bridge.js sources)
  scale: 1.85, // metres per model unit as built: 70% of real size, so the bridge stands well inside the river and reads further away (the user's choice, 2026-11-26: the river is too narrow for it at real size; a stylisation)
  // Measured on the model (its own units, y up): where the ramps meet the ground, the tops of the
  // tower piers, and the plan positions [x, z] of the two tower piers and the two ramp feet.
  model: {
    ground: -3.05,
    pierTop: -1.98,
    pierBottom: -2.9,
    piers: [
      [24, -3.15],
      [73.8, -15.45],
    ],
    pierHalf: [5, 5.15], // half a tower pier's block, along the model's x and z (measured 2026-12-22)
    ends: [
      [0.7, 0],
      [97.1, -18.8],
    ],
  },
  // The far landing's low decks and ramps, for the trees to keep clear of: [x, z, height above
  // the ground] in model units, the lowest body, walk or roof point in each 4-unit plan cell
  // within 45 units of the far end and under 9 units up (read from the model file, 2026-11-26).
  lowDeck: [
    [-12, -24, 5.4],
    [-12, -20, 4.7],
    [-12, -16, 4.9],
    [-8, -24, 4],
    [-8, -20, 0.7],
    [-8, -16, 0],
    [-8, -12, 4.7],
    [-4, -24, 3.4],
    [-4, -20, 0.7],
    [-4, -16, 0.7],
    [-4, -12, 4.7],
    [-4, -8, 6.1],
    [-4, 0, 0],
    [0, -24, 3.3],
    [0, -20, 0],
    [0, -16, 3.5],
    [0, -12, 3.1],
    [0, -8, 2.5],
    [0, -4, 2.1],
    [0, 0, 0],
    [4, -8, 2.5],
    [4, -4, 2.1],
    [4, 0, 0],
    [8, -8, 4.7],
    [8, -4, 4.7],
    [12, -16, 5.6],
    [12, -12, 5.6],
    [12, -8, 5.6],
    [12, -4, 4.7],
    [16, -16, 4.6],
    [16, -12, 5.1],
    [16, -8, 4.6],
    [16, -4, 4.7],
    [16, 0, 4.7],
    [20, -16, 4.4],
    [20, -12, 4.5],
    [20, -8, 1],
    [20, -4, 1.3],
    [20, 0, 1],
    [24, -16, 4.3],
    [24, -12, 4.4],
    [24, -8, 4.3],
    [24, -4, 6.3],
    [24, 0, 4.8],
    [28, -16, 4.4],
    [28, -12, 4.5],
    [28, -8, 1],
    [28, -4, 1.3],
    [28, 0, 1],
    [32, -16, 4.6],
    [32, -12, 5.1],
    [32, -8, 4.6],
    [32, 0, 4.7],
    [36, -16, 5.6],
    [36, -12, 5.6],
    [36, -8, 5.6],
    [36, 0, 4.7],
    [40, -4, 4.7],
    [40, 0, 4.7],
    [44, -8, 6.1],
    [44, -4, 4.7],
    [44, 0, 6.2],
  ],
  pierFoot: 2, // the piers go this far under the water
  // The tower piers sit this much lower than the model has them (metres), so the blocks stand about
  // 2.2 m out of the water, not 4.3 (the user found them "real tall", 2026-12-03). The tower legs
  // and the piers' caps stretch down to meet them, to nothing at `drop.under` (model y, the truss's foot).
  drop: { by: 2.1, under: 1.0 },
  crease: 40, // degrees: smooth normals round the tubes, hard edges on the boxes
  // The painted albedo (a stylisation, judged in test renders): brush-stroke lightening, warm and
  // cool dabs, painted light, worn edges, world-scale colour drift.
  // The banners on the railings (bridge.js flagGeometry), metres: one every `spacing` along the deck's
  // edges, `width` wide, from `from` to `to` above the walk (the rail's top is about 1.35 m).
  // Design choices: slim and hung down to the deck (the user, 2026-12-23: at 1.1 m wide and 0.45 m up
  // they read as floating blocks, the railing being too thin to see from the window).
  flags: { spacing: 2.6, width: 0.7, from: 0, to: 1, deck: 3.0 }, // deck: model y above which the walk counts as the deck (not the ramps' lower turns)
  // The stay cables' ribbons (bridge.js cableMaterial): metres wide, the least width in pixels, and
  // metres towards the eye.
  cable: { width: 0.24, pixels: 1.5, lift: 0.4, late: 2 }, // late: brighter by this under a low sun
  paint: {
    stroke: 0.9,
    hue: 0.45,
    bake: 0.85,
    edge: 0.5,
    vary: 0.6,
    rim: 0.06,
    shine: 0.35,
    wet: 1.3,
    tower: { low: [0.25, 0.6], shade: [0.74, 0.8, 0.9], lateShade: [2.15, 2.05, 2.05], lateSun: [2.7, 2.15, 1.5] },
  }, // rim: brighter where the sun is square on; shine: the gold roofs' glint; wet: metres of dark wet pier above the water
};

/**
 * Only the half of the bridge by the Assembly is built (the user, 2026-12-18: "delete that half of
 * the bridge fully.. why is it half like that"): the half on our side was mostly behind the room's
 * left wall and curtain, so the cut to what is seen (bridgeSeen.js) left only scraps of it. Every
 * part (the deck, the tower and its pier, the cables, the flags, the splashes, the mirror's copy)
 * is cut where the model's x passes KEEP_TO: KEEP_MORE metres past midway between the two tower piers,
 * towards ours (the user, 2026-12-18: "you took out too much bridge.. add a few meters more", then
 * "more", "moree"). That added stretch is drawn whole, also where the house never sees it.
 */
const KEEP_MORE = 25;
export const KEEP_FROM = (BRIDGE.model.piers[0][0] + BRIDGE.model.piers[1][0]) / 2; // model x, midway between the tower piers
export const KEEP_TO = KEEP_FROM + KEEP_MORE / BRIDGE.scale; // model x; the far end is at 0.7, ours at 97.1

/**
 * World position [x, z] of a model plan point [x, z] for a placement { x, z, yaw (degrees),
 * mirror (1 or -1) }: scaled, mirrored across the model's x axis if asked, turned, moved.
 */
export function bridgePoint([mx, mz], place, scale = BRIDGE.scale) {
  const a = THREE.MathUtils.degToRad(place.yaw),
    c = Math.cos(a),
    s = Math.sin(a);
  const x = mx * scale,
    z = mz * scale * place.mirror;
  return [x * c - z * s + place.x, x * s + z * c + place.z];
}

/** The two tower piers' centres [x, z] in the world, for the banks to keep clear of. */
export const bridgePiers = (place = SITE.bridge) => BRIDGE.model.piers.map((p) => bridgePoint(p, place));

/** The centres [x, z] of the tower piers that are built (the kept half's, KEEP_TO). */
export const builtPiers = (place = SITE.bridge) =>
  BRIDGE.model.piers.filter(([x]) => x < KEEP_TO).map((p) => bridgePoint(p, place));

/**
 * Points [x, z] round the edge of each built tower pier's block (BRIDGE.model.pierHalf), about a
 * metre apart: what must stand clear of the far bank, not only the pier's centre.
 */
export function pierEdges(place = SITE.bridge) {
  const [hx, hz] = BRIDGE.model.pierHalf,
    out = [];
  for (const [x, z] of BRIDGE.model.piers.filter(([px]) => px < KEEP_TO))
    for (let t = -1; t <= 1; t += 0.1)
      for (const [dx, dz] of [
        [t * hx, -hz],
        [t * hx, hz],
        [-hx, t * hz],
        [hx, t * hz],
      ])
        out.push(bridgePoint([x + dx, z + dz], place));
  return out;
}

/**
 * True where a tree standing at [x, z] (world), with a crown `radius` m round and `height` m
 * tall, would reach into the bridge's far landing (BRIDGE.lowDeck): a deck cell within the
 * radius (plus half a cell) and lower than the tree.
 */
export function underBridge(at, radius, height, place = SITE.bridge) {
  return bridgeClash(at, radius, height, place) !== null;
}

/** The world [x, z] of the low deck cell nearest a tree at [x, z] that its crown reaches (see underBridge), or null. */
export function bridgeClash([x, z], radius, height, place = SITE.bridge) {
  const half = 2 * BRIDGE.scale * Math.SQRT2;
  let best = null,
    bd = Infinity;
  for (const [mx, mz, h] of BRIDGE.lowDeck) {
    const [wx, wz] = bridgePoint([mx, mz], place);
    const d = Math.hypot(wx - x, wz - z);
    if (h * BRIDGE.scale < height && d < radius + half && d < bd) [best, bd] = [[wx, wz], d];
  }
  return best;
}

/** True where [x, z] is on the river: beyond our waterline and short of the far one (SITE.farLine). */
export function inRiver([x, z]) {
  const L = SITE.farLine;
  let far = L[0][1];
  for (let i = 1; i < L.length; i++) {
    if (x <= L[i][0]) {
      far = L[i - 1][1] + ((L[i][1] - L[i - 1][1]) * (x - L[i - 1][0])) / (L[i][0] - L[i - 1][0]);
      break;
    }
    far = L[i][1];
  }
  return z < SITE.near.waterline && z > far;
}
