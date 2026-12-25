// The far bank's planting as the site draws it: the one list of what stands where, for the scene
// (riverside/index.js) and for the tests that check the lists tied to those places
// (tests/unseenPlants.test.mjs).

import { bankRow } from './bankRow.js';
import { farBankPlanFlora, stepPlanting } from './farBankPlan.js';
import { isCut } from './treeView.js';

/**
 * The layout entries in order (the order picks each plant's seed): the beds by
 * the stairs, the bridge planting from the site plan, then the rows of trees along the shore. Only the
 * three existing grove/apron trees east of the bridge stay in place.
 */
export function farBankPlanting(farbank) {
  const fixed = farBankPlanFlora(farbank.groundAt).filter(
    (e) => e.kind !== 'tree' || (e.at[0] > 0 && !isCut({ plant: { id: 'kuchingTree' }, at: e.at })),
  );
  return [...stepPlanting(), ...fixed, ...bankRow(farbank)];
}
