import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HYACINTH, planHyacinth, checkHyacinth } from '../src/lib/three/scene/riverside/hyacinth.js';
import { mulberry32 } from '../src/lib/utils/rng.js';

test('the water hyacinth rafts stay on the river and clear of the piers, whatever the seed', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const plan = planHyacinth(mulberry32(seed));
    checkHyacinth(plan); // throws when a raft leaves the river or nears a pier
    for (const k of plan) {
      const lane = HYACINTH.lanes.find(([a, b]) => k.z - k.reach >= a - 1e-6 && k.z + k.reach <= b + 1e-6);
      assert.ok(lane, `seed ${seed}: a plant reaches out of its lane`);
    }
  }
});
