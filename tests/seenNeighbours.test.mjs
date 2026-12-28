// The thin triangles beside those that show (scripts/seen/neighbours.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { weld } from '../src/lib/three/geometry/packGeometry.js';
import { markNeighbours } from '../scripts/seen/neighbours.mjs';

/** The front of a board (two triangles that show) and its four sides and back, as a list of corners. */
function board(depth) {
  const box = new THREE.BoxGeometry(2, 1, depth).toNonIndexed();
  const corners = box.attributes.position.array;
  const marks = new Uint8Array(corners.length / 9);
  for (let t = 0; t < marks.length; t++) if ([0, 1, 2].every((k) => corners[t * 9 + k * 3 + 2] > 0)) marks[t] = 1;
  return { corners, marks, spots: weld([{ array: corners, count: corners.length / 3 }]).to };
}
const marked = (marks) => marks.reduce((n, bits) => n + (bits & 1), 0);
const EYE = [0, 3, 10]; // before the board and above it: its top faces the eye

test('a side seen as a hairline is kept, both of its triangles; the sides turned away are not', () => {
  const { corners, marks, spots } = board(0.02);
  assert.equal(marked(marks), 2);
  markNeighbours({ marks, corners, spots, bit: 1, eyes: [EYE], bothSides: false });
  assert.equal(marked(marks), 4);
  for (let t = 0; t < marks.length; t++)
    if (marks[t]) assert.ok([0, 1, 2].every((k) => corners[t * 9 + k * 3 + 2] > 0 || corners[t * 9 + k * 3 + 1] > 0));
});

test('a side wide enough to be in every picture is left to the pictures', () => {
  const { corners, marks, spots } = board(1);
  markNeighbours({ marks, corners, spots, bit: 1, eyes: [EYE], bothSides: false });
  assert.equal(marked(marks), 2);
});
