// The lay of the land outside the windows: where the river runs and where things stand.
//
// Every number here is an estimate read off reference R3 (a painting supplied by the user; not
// in the repo), not a surveyed fact. The painting was back-projected from the window shot
// (scene/index.js SHOTS.window: eye then 4.7 m above the water, 5.7 m since the river was lowered in
// pass e13; 54 degree lens, horizon a little below the middle), so a point of the painting gets a
// place in metres. The painting is not to scale
// (its river is far narrower than the real Sarawak River at Kuching); the scene follows the
// painting's composition.

import * as THREE from 'three';

// The window shot's eye (scene/index.js SHOTS.window). Blades and leaf cards are wound to face it.
export const WINDOW_EYE = [-0.475, 1.5, -4.62];

export const SITE = {
  ground: -1.85, // the house stands on 1.85 m stilts; the room's floor is y = 0
  water: -4.2, // pass e13: 1 m lower (was -3.2), the user's choice, so the near boat sits lower behind the railing (ESTIMATED)
  // The far waterline as [x, z], upstream (far left of the view) to downstream (right). The first
  // point only carries the river out of sight. Our side is the waterfront street (`near` below;
  // waterfront.js). Pass e17 (the user's choice, 2026-11-26): left of the Assembly's river front
  // the far bank moved back up to about 40 m (it was [-900, -585], [-420, -360], [-260, -285],
  // [-122, -207], [-27, -147]), so the smaller bridge's piers stand well clear of both banks;
  // from x 3 on it is unchanged (the forecourt starts there).
  farLine: [
    [-900, -625],
    [-420, -400],
    [-260, -325],
    [-122, -247],
    [-50, -195],
    [-15, -140],
    [3, -109],
    [19.6, -83.5],
    [30, -67],
    [34, -57],
    [40, -40],
    [52, -10],
    [70, 30],
    [85, 70],
  ],
  // The far bank, as distances inland from its waterline (metres) and heights (y).
  far: {
    rough: 8, // the waterfront street up to here (pass e11; was mud and rough grass)
    path: 10.5, // a worn path
    foot: 15, // foot of the mown embankment
    crest: 27, // its crest, at about the eye's height: the terrace behind it is seen edge-on
    back: 110, // the terrace behind, as far as the swept part goes
    roughY: -1.7, // the far street's top, 2.5 m above the water (ESTIMATED; banks.js and forecourt.js footY read it)
    crestY: 1.4,
    backY: 1.9,
    meadowY: 0, // left of the embankment the bank is natural: this high at the crest distance
    lawnFrom: [-3, 4], // x of the waterline where the embankment's sloped end starts and is at full height
    wall: { from: 12, offset: 40, height: 3 }, // pale retaining wall on the terrace (x of the waterline it starts at)
  },
  // Our side (pass e11): the Kuching Waterfront's street and railing (waterfront.js), the user's
  // choice. Its waterline runs straight along x; the street is level with the ground the house's
  // stilts stand on. ESTIMATES, tuned in the window shot (no source gives the street's width): the
  // edge 12.5 m out from the house's wall (z -5.5), so the window sees the street below the
  // railing and the near boat clear above it; the street about 7 m wide; grass from it to under
  // the house. x0..x1 reach past every window view.
  near: { waterline: -18, width: 7, house: -4, x0: -160, x1: 160, step: 4 }, // x0..x1: to the ground's ends (house.js), so the street fades into the haze (waterfront plan 2026-12-03; was -40..40)
  extent: { x0: -1100, x1: 900, z0: -1100, z1: 400 }, // the land and the water end here, in the haze

  // Placed for R3's composition as seen from the window shot (eye -0.475, 1.5, -4.62, looking
  // down -z): bearings are degrees right of that view, read off R3.
  lawn: 1.9,
  // The bridge (riverside/bridge.js): where the user's model stands, as a turn and a move of its
  // plan (x, z: where the model's origin goes; yaw in degrees; mirror -1 flips it across its own
  // x axis). At real size it filled this river: its tower pier stood against the far bank. The
  // user asked for both a smaller bridge and a wider river, the piers kept away from the banks
  // (2026-11-26): it is built at 70% (bridgePlace.js BRIDGE.scale) and the river widened on the
  // left (farLine). Placed as the real one is, from our waterfront across to the Assembly's side:
  // a ramp on our bank upstream (about -134, -13), off the left of the frame; the tower in the
  // window about 29 m from the far bank and 60 m from ours, the other about 18 m from our bank;
  // the far ramp behind the far bank's planting, left of the Assembly. Found by a search over
  // turns and moves against the scene's own checks (the far boat clear of the piers, the far
  // railing's gaps).
  // 2026-12-03: the user found it too near. Moved further down the river (research/tools/bridge-search.mjs:
  // the tower in the window about 112 m from the eye, was 74; bearing -4, was -9; both piers at
  // least 12 m from either bank; the far ramp lands on the far terrace, 136 m from the Assembly).
  // Was { x: 26, z: -102, yaw: 140, mirror: -1 }.
  // 2026-12-22: the user saw the railing and the waterfront go inside the bridge: the tower pier's block
  // reached 5.9 m into the far bank (the search measured from its centre). Moved 10 m straight out from
  // that bank, which leaves about 4 m of water between them (banks.js checks it). Was x 18, z -152.
  bridge: { x: 9.3, z: -147.1, yaw: 120, mirror: -1, piersInRiver: 2 },
  assembly: { x: 127, z: -225 }, // bearing +31, 254 m: where R3 has it, at the right edge of the window and about as big; the right curtain may cover part of it (agreed with the user)
  boats: [
    // Both bows head left and away, towards the bridge, seen three-quarter from the window (pass
    // e9, the user's choice): about 40° off the line of sight, so the side and the roof still
    // show (pointing straight at the bridge would be nearly stern-on). Was ry 0.3 and 0.15.
    // Placed by the contract in placement.js (pass e12), solved from its targets, not by eye. The
    // near boat comes in just beyond the railing (about 26 m from the eye, its hull seen through
    // the lattice), so the railing gives it a scale; the far boat
    // sits about mid-river (about 55 m), clear of the bridge pier, turned 10° from the near one so
    // they do not read as a queue. Was (-6.5, -40) and (-19, -72, 2.55). Pass e13 lowered the
    // river 1 m: the near boat moved 1 m out (from z -30) so its waterline still shows past the street's
    // edge, and its roof now sits about at the top rail's line.
    { x: -0.5, z: -31, ry: 2.45, scheme: 'red' }, // the near boat; colours of photo B1
    { x: -14.5, z: -57.5, ry: 2.63, scheme: 'orange' }, // the far boat, left of it; colours of photo B3
  ],
};

/**
 * Samples a waterline, finely near the house and coarsely far away: the step is the distance to
 * `focus` times `rate`, kept between `min` and `max` metres. Returns stations
 * { x, z, tx, tz, nx, nz, s }: position, unit tangent, unit normal pointing inland, distance
 * along the line. `landOnLeft`: the land lies to the left of the direction of travel (our bank)
 * or to the right (the far bank). `fine` is the finest step (m); `step(station)`, if given,
 * replaces the rule above and returns the step (m) after that station.
 */
export function sampleLine(
  points,
  { landOnLeft, focus = [0, -5], rate = 0.05, min = 2, max = 40, fine = 0.25, step: stepAt = null },
) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const length = curve.getLength();
  const n = Math.ceil(length / fine);
  const pts = curve.getSpacedPoints(n);
  const sign = landOnLeft ? 1 : -1;
  const at = (i) => {
    const p = pts[i],
      a = pts[Math.max(0, i - 2)],
      b = pts[Math.min(n, i + 2)];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const tx = (b.x - a.x) / l,
      tz = (b.z - a.z) / l;
    return { x: p.x, z: p.z, tx, tz, nx: -tz * sign, nz: tx * sign, s: (length * i) / n };
  };
  const out = [];
  let i = 0;
  while (i < n) {
    const here = at(i);
    out.push(here);
    const p = pts[i];
    const step = stepAt
      ? stepAt(here)
      : Math.min(max, Math.max(min, Math.hypot(p.x - focus[0], p.z - focus[1]) * rate));
    i += Math.max(1, Math.round(step / (length / n)));
  }
  if (n - (out.length ? Math.round((out[out.length - 1].s / length) * n) : 0) < 4) out.pop(); // no sliver at the end
  out.push(at(n));
  return out;
}

// Value noise in 2D, deterministic, in -1..1; fbm adds two finer octaves (utils/noise.js).
export { latticeNoise as vnoise, latticeFbm as fbm } from '../../../utils/noise.js';

export const rgb = (hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

/** A theme's paint table as vertex colours: each hex (or list of hexes) through rgb. */
export const rgbTable = (table) =>
  Object.fromEntries(Object.entries(table).map(([k, v]) => [k, Array.isArray(v) ? v.map(rgb) : rgb(v)]));
