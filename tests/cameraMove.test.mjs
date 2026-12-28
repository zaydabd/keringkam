import test from 'node:test';
import assert from 'node:assert/strict';
import { LEGS, betweenViews, legAt, shotMove } from '../src/lib/three/scene/stage/shotMove.js';

/** The share of the way the camera goes in each frame, at 60 a second. */
function steps({ seconds, along }) {
  const n = Math.round(seconds * 60);
  return Array.from({ length: n }, (_, i) => along((i + 1) / n) - along(i / n));
}

test('between the window and the seat the camera goes slowly, and sets off and stops gently', () => {
  for (const move of [shotMove('window', 'seat'), shotMove('seat', 'window')]) {
    assert.ok(move.seconds >= 4 && move.along(0) === 0 && Math.abs(move.along(1) - 1) < 1e-9);
    const s = steps(move);
    assert.ok(s[0] < 0.0005 && s.at(-1) < 0.0005 && Math.min(...s) >= 0);
    assert.ok(Math.max(...s) < Math.max(...steps(shotMove('seat', 'fabric-window'))) / 2);
  }
});

test('the way from the seat to the window is known leg by leg, its ends too', () => {
  assert.ok(betweenViews('window', 'seat') && !betweenViews('seat', 'fabric-window'));
  assert.deepEqual(
    [0, 0.24, 0.25, 0.6, 0.99, 1].map(legAt),
    [0, 0, 1, 2, 3, 3].map((n) => LEGS[n]),
  );
});

test('a move to or from a fabric stays quick', () => {
  assert.equal(shotMove('seat', 'fabric-window').seconds, 2.2);
  assert.equal(shotMove('fabric-window', 'window').seconds, 2.2);
});
