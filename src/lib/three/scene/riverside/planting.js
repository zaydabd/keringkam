// The far bank's planting as the site draws it: the one list of what stands where, for the scene
// (riverside/index.js) and for the tests that check the lists tied to those places
// (tests/unseenPlants.test.mjs). ?layout=plan and the marker-only flora keep the older layout,
// which riverside/index.js works out itself.

import { mulberry32 } from '../../../utils/rng.js';
import { bankRow } from './bankRow.js';
import { farBankPlanFlora } from './farBankPlan.js';
import { forecourtFrame } from './forecourt.js';
import { SHORE_ROW, farBankProposal } from './plants.js';
import { isCut } from './treeView.js';

/** The seeded proposal: beds, step planting and its own trees. `farbank`: banks.js buildFarBank's report. */
export const proposal = (farbank, { seed = 0, stepPlanting = true } = {}) =>
  farBankProposal({
    place: farbank.place,
    forecourt: forecourtFrame().xRange,
    rand: mulberry32(613 + seed),
    stepPlanting,
  });

/**
 * The layout entries in order (the order picks each plant's seed): the beds from the seeded
 * proposal, the bridge planting from the site plan, then the rows of trees along the shore. Only the
 * three existing grove/apron trees east of the bridge stay in place.
 */
export function farBankPlanting(farbank, { seed = 0 } = {}) {
  const beds = proposal(farbank, { seed }).filter((e) => e.kind !== 'tree');
  const fixed = farBankPlanFlora(farbank.groundAt, { leaves: SHORE_ROW.leaves }).filter(
    (e) => e.kind !== 'tree' || (e.at[0] > 0 && !isCut({ plant: { id: 'kuchingTree' }, at: e.at })),
  );
  return [...beds, ...fixed, ...bankRow(farbank)];
}
