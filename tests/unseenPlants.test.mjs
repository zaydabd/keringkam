import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFarBank } from '../src/lib/three/scene/riverside/banks.js';
import { SlotWriter } from '../src/lib/three/scene/riverside/contract.js';
import { farBankPlanting } from '../src/lib/three/scene/riverside/planting.js';
import { UNSEEN_PLANTS, HIDDEN_FROM_VIEW, isGone } from '../src/lib/three/scene/riverside/unseenPlants.js';
import { copiesOf } from '../src/lib/three/vegetation/stylised.js';

const copies = copiesOf(farBankPlanting(buildFarBank(new SlotWriter(), { seed: 0 })), null);
const standsAt = ([id, x, z]) =>
  copies.filter((c) => c.plant.id === id && Math.abs(c.at[0] - x) < 0.05 && Math.abs(c.at[2] - z) < 0.05);

test('every entry of the never-seen list is a plant that stands there', () => {
  const empty = UNSEEN_PLANTS.filter((e) => standsAt(e).length === 0);
  assert.deepEqual(
    empty,
    [],
    'These entries of riverside/unseenPlants.js match no plant. If the plant was moved, it is drawn again: check whether it can be seen from the house, then change or remove its entry.',
  );
});

test('the marks leave out what they say, and no plant is listed twice', () => {
  assert.equal(new Set(UNSEEN_PLANTS.map((e) => e.slice(0, 3).join())).size, UNSEEN_PLANTS.length);
  assert.ok(UNSEEN_PLANTS.every((e) => ['view', 'gone', 'both'].includes(e[3])));
  for (const e of UNSEEN_PLANTS) assert.equal(isGone(standsAt(e)[0]), e[3] !== 'view');
  assert.equal(HIDDEN_FROM_VIEW.length, UNSEEN_PLANTS.filter((e) => e[3] !== 'gone').length);
});
