import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWater } from '../src/lib/three/scene/riverside/water.js';

/** How many of `frames` frames draw the mirror, the camera going on each if `moving`. */
function drawn(water, camera, frames, moving) {
  let count = 0;
  const renderer = {
    getDrawingBufferSize: (size) => size.set(100, 100),
    getRenderTarget: () => null,
    setRenderTarget() {},
    clear() {},
    render: () => count++,
    getContext: () => new Proxy({}, { get: () => () => {} }),
  };
  for (let i = 0; i < frames; i++) {
    if (moving) camera.position.x += 0.1;
    water.renderMirror(renderer, null, camera, moving);
  }
  return count;
}

test('the river is drawn on one frame in 4 of a move, and again where it stops: once if kept, every frame if live', () => {
  for (const [keep, still] of [
    ['kept', 1],
    ['live', 5],
  ]) {
    const water = createWater({ keep, level: 0, fog: new THREE.Fog('#fff', 1, 2) });
    const camera = new THREE.PerspectiveCamera();
    camera.position.y = 2;
    assert.equal(drawn(water, camera, 5, false), still, keep);
    assert.equal(drawn(water, camera, 8, true), 2, keep);
    camera.position.x += 0.1;
    assert.equal(drawn(water, camera, 5, false), still, keep);
  }
});
