// How the outside trees are drawn, from where each stands in the window view (the user, 2026-12-18:
// "make a graph where it goes deep and one goes to the side ... important is in the middle where it is
// most detailed ... then deeper less detailed, to the side less detailed"; then, on that graph,
// research/tree-view/graph-user.png: "everything ahead of the red line are blobs and then the trees
// behind circled delete them ... get rid of every other blobs"). One rule for every tree and bush:
//   - `depth`: metres ahead of the window shot's eye, straight out (the shot looks along -z);
//     `side`: degrees to the right of straight ahead (left negative);
//   - inside the user's circle (CUT) the trees are left out of the scene;
//   - the rest by their place on the graph: detail bands round the middle of the view, nearest
//     first (BANDS), the Graphics panel's sliders setting each band's detail (scene/index.js applyTrees).
// Replaces the map groups (treeZones.js, the user's loops of 2026-12-16). The simple blob trees that stood
// behind the user's red line are gone, their model too (the user, 2026-12-22): every Kuching tree is the
// detailed one.

import { WINDOW_EYE } from '../world/site.js';

/** Where a point stands in the window view: { depth (m), side (degrees, right positive) }. */
export function viewOf(at) {
  const depth = WINDOW_EYE[2] - at[2];
  const across = at[0] - WINDOW_EYE[0];
  return { depth, side: (Math.atan2(across, depth) * 180) / Math.PI };
}

// The user's circle: 8 rain trees of the far bank plan, 260 to 320 m out, 10 to 21° right.
export const CUT = { side: 15.5, depth: 291, rSide: 5.9, rDepth: 30 };

// The detail bands round the middle of the view (a design choice, the graph's rings): a copy's
// distance from the nearest middle point, in units of the far bank's depth (70 to 350 m) and the
// view's half width (31°). Under 0.35 the best band, then second, third; the rest the worst.
const NEAREST = 70,
  DEEP = 280,
  HALF_VIEW = 31;
export const BANDS = [
  [0.35, 'best'],
  [0.5, 'second'],
  [0.8, 'third'],
];
const score = ({ depth, side }) => Math.hypot(Math.max(0, depth - NEAREST) / DEEP, side / HALF_VIEW);

/** In front of the window (not behind the house: those keep their old rules). */
const ahead = (c) => viewOf(c.at).depth > 0;

/** Whether a copy (vegetation/stylised.js copiesOf) is left out of the scene: inside the user's circle. */
export function isCut(c) {
  if (c.plant.id !== 'kuchingTree' || !ahead(c)) return false;
  const v = viewOf(c.at);
  return ((v.side - CUT.side) / CUT.rSide) ** 2 + ((v.depth - CUT.depth) / CUT.rDepth) ** 2 <= 1;
}

/** A tuned copy's detail group (vegetation/stylised.js setTrees): `kept` the hero's, else its band. */
export function groupOf(c, { kept = false } = {}) {
  if (kept) return 'hero';
  const s = score(viewOf(c.at));
  return BANDS.find(([under]) => s < under)?.[1] ?? 'worst';
}
