import test from 'node:test';
import assert from 'node:assert/strict';
import { bankRow } from '../src/lib/three/scene/riverside/bankRow.js';
import { buildFarBank } from '../src/lib/three/scene/riverside/banks.js';
import { SlotWriter } from '../src/lib/three/scene/riverside/contract.js';
import { underBridge, inRiver } from '../src/lib/three/scene/riverside/bridgePlace.js';
import { isBlob, isCut } from '../src/lib/three/scene/riverside/treeView.js';
import { isGone, HIDDEN_FROM_VIEW } from '../src/lib/three/scene/riverside/unseenPlants.js';

test('shore and stair rows stay clear of water, ramps and excluded locations', () => {
  const bank = buildFarBank(new SlotWriter(), { seed: 0 });
  const trees = bankRow(bank);
  assert.deepEqual(trees, bankRow(bank));
  const counts = Object.groupBy(trees, (e) => e.row);
  assert.deepEqual(
    ['front', 'back', 'stair', 'stair-back', 'ramps'].map((key) => counts[key].length),
    [32, 21, 8, 3, 8],
  );
  assert.equal(counts.front.filter((e) => e.group.includes('pedada')).length, 8);
  assert.ok(counts.ramps.every((e) => isBlob(e) === false));
  for (const [i, tree] of trees.entries()) {
    const [x, y, z] = tree.at;
    const id = tree.group.includes('pedada') ? 'pedada' : 'kuchingTree';
    const copy = { at: tree.at, plant: { id } };
    assert.ok(Number.isFinite(y) && z < -60 && !inRiver([x, z]));
    assert.ok(!underBridge([x, z], tree.width / 2, tree.height));
    assert.ok(!isCut(copy) && !isGone(copy));
    assert.ok(
      !HIDDEN_FROM_VIEW.some(([kind, a, b]) => kind === id && Math.abs(a - x) < 0.05 && Math.abs(b - z) < 0.05),
    );
    for (const other of trees.slice(0, i)) assert.ok(Math.hypot(other.at[0] - x, other.at[2] - z) > 6);
  }
});
