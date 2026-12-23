import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOOD, levelAt, wayTo } from '../src/lib/three/scene/flood/settings.js';
import { PLAN } from '../src/lib/three/scene/world/plan.js';

test('the water only ever rises on its way in, from the river to under the ceiling', () => {
  let last = levelAt(0);
  assert.equal(last, FLOOD.way[0][1]);
  for (let i = 1; i <= 500; i++) {
    const y = levelAt(i / 500);
    assert.ok(y >= last - 1e-9, `falls back at ${i / 500}`);
    last = y;
  }
  assert.equal(last, FLOOD.way.at(-1)[1]);
  assert.ok(last > PLAN.window.y1 && last < PLAN.room.top);
});

test('a height held by ?flood= is found again on the way', () => {
  for (const y of [-2, 0.3, 0.95, 1.6]) assert.ok(Math.abs(levelAt(wayTo(y)) - y) < 1e-4);
});

test('the first water has run right through the room before it is deep', () => {
  const { reach, to } = FLOOD.front;
  assert.ok(reach > PLAN.room.z1 - PLAN.room.z0 + 0.5);
  assert.ok(levelAt(to) < 0.5);
});
