// The view's culling (src/lib/three/scene/stage/viewCull.js): from inside the room, the outside's
// plants are drawn only when their box reaches into a window opening as seen from the eye.
// Run with `npm test`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { roomOpenings, portalFrustum, insideRoom } from '../src/lib/three/scene/stage/viewCull.js';

const box = (x, z, r = 2) => new THREE.Box3(new THREE.Vector3(x - r, -2, z - r), new THREE.Vector3(x + r, 14, z + r));
const seenFrom = (eye) => {
  const portals = roomOpenings().map((q) => portalFrustum(eye, q));
  return (b) => portals.some((p) => p.intersectsBox(b));
};

test('from the seat, trees through the back windows show and those behind the walls do not', () => {
  const eye = new THREE.Vector3(0, 0.9, 0); // PLAN.camera
  assert.ok(insideRoom(eye));
  const seen = seenFrom(eye);
  assert.ok(seen(box(-0.5, -150)), 'straight out of the middle window');
  assert.ok(!seen(box(0, 60)), 'behind the camera, through the front wall');
  assert.ok(!seen(box(-120, -20)), 'far left, through the left wall');
});

test('a box on the eye side of a window is never seen through it', () => {
  const seen = seenFrom(new THREE.Vector3(-0.475, 1.5, -4.62)); // the window shot
  assert.ok(!seen(box(-2, -2, 0.5)), 'inside the room');
  assert.ok(seen(box(-0.475, -40)), 'out over the river');
});

test("the right wall's window counts as shut (its curtain is always drawn)", () => {
  assert.equal(roomOpenings().length, 3, 'the three back windows only');
  const seen = seenFrom(new THREE.Vector3(0, 0.9, 0));
  assert.ok(!seen(box(8, -2)), 'outside the right wall, only through the side window');
});

test('outside the room nothing is tested', () => {
  assert.ok(!insideRoom(new THREE.Vector3(0, 1, -8)));
  assert.ok(!insideRoom(new THREE.Vector3(0, 3, 0)));
});
