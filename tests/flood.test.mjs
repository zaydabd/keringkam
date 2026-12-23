import test from 'node:test';
import assert from 'node:assert/strict';
import { findLeaks } from '../src/lib/three/scene/flood/leaks.js';
import { FLOOD, heldAt, levelAt, wayTo } from '../src/lib/three/scene/flood/settings.js';
import { boardSeams } from '../src/lib/three/scene/house/room.js';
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

test('the river stands over the rails while the room is still shallow, and level with it at the end', () => {
  let last = -Infinity;
  for (let i = 1; i <= 500; i++) {
    const river = levelAt(i / 500, FLOOD.river);
    assert.ok(river >= last - 1e-9, `the river falls back at ${i / 500}`);
    if (levelAt(i / 500) > 0.03) assert.ok(river >= levelAt(i / 500) - 1e-9, `the room is ahead at ${i / 500}`);
    last = river;
  }
  assert.ok(levelAt(wayTo(0.25), FLOOD.river) > PLAN.window.lattice + 0.1);
  assert.equal(levelAt(1, FLOOD.river), levelAt(1));
});

test('water comes in only where the house is open: the windows and the joints of its boards', () => {
  const { pours, jets, wells } = findLeaks();
  const seams = boardSeams();
  const { x0, x1, z0 } = PLAN.room;
  const near = (list, v) => list.some((s) => Math.abs(s - v) < 1e-6);
  assert.equal(pours.length, PLAN.backWindows.length + 1);
  assert.ok(wells.length > 8);
  for (const [x] of wells) assert.ok(near(seams.floor, x));
  for (const { from, dir } of jets) {
    const [x, y, z] = from;
    if (dir[1] > 0.9) assert.ok(near(seams.floor, x) && y === 0);
    else if (Math.abs(z - z0) < 0.01)
      assert.ok(near(seams.back, x) || PLAN.backWindows.some((w) => x > w.x0 && x < w.x1 && y < PLAN.window.lattice));
    else assert.ok(near(Math.abs(x - x1) < 0.01 ? seams.side : seams.left, z) && x > x0 && x < x1);
  }
});

test('?flood= holds one height, or the room and the river apart', () => {
  assert.deepEqual(heldAt('2.28'), { room: 2.28, river: 2.28 });
  assert.deepEqual(heldAt('0.2,1.3'), { room: 0.2, river: 1.3 });
  for (const none of [null, 'on', 'off']) assert.equal(heldAt(none), null);
});

test('a height held by ?flood= is found again on the way', () => {
  for (const y of [-2, 0.3, 0.95, 1.6]) assert.ok(Math.abs(levelAt(wayTo(y)) - y) < 1e-4);
});

test('the first water has run right through the room before it is deep', () => {
  const { reach, to } = FLOOD.front;
  assert.ok(reach > PLAN.room.z1 - PLAN.room.z0 + 0.5);
  assert.ok(levelAt(to) < 0.5);
});
