// Puts the whole scene on the graphics card before its first frame, a batch at a time with the page free
// to draw between them: sent all at once, by the first frame, it holds the loading screen for a second.

import * as THREE from 'three';
import { breathe } from '../../../utils/breathe.js';
import { cardIdle } from './cardDone.js';

const BATCH = 6e6; // bytes of vertex data sent at a time

const bytesOf = (geometry) =>
  Object.values(geometry.attributes).reduce((sum, a) => sum + (a.array?.byteLength ?? 0), 0);

/** Draws every shown mesh once, unseen, in every layer and whether or not it is in view. Stops once `isDestroyed()`. */
export async function sendToCard({ renderer, scene, camera, shadows, isDestroyed }) {
  // The card may still be building shaders: anything sent now would hold the page until it is through them.
  await cardIdle(renderer.getContext());
  if (isDestroyed()) return;
  // the format of the picture's own target: a driver builds a shader again for another one
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const cam = camera.clone();
  cam.layers.enableAll();
  const meshes = [];
  scene.traverseVisible((o) => o.isMesh && meshes.push({ o, culled: o.frustumCulled }));
  for (const { o } of meshes) {
    o.visible = false;
    o.frustumCulled = false;
  }
  for (let next = 0; next < meshes.length && !isDestroyed();) {
    const from = next;
    for (let bytes = 0; next < meshes.length && bytes < BATCH; next++) bytes += bytesOf(meshes[next].o.geometry);
    const batch = meshes.slice(from, next);
    for (const { o } of batch) o.visible = true;
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
    renderer.setRenderTarget(was);
    for (const { o } of batch) o.visible = false;
    await breathe();
  }
  for (const { o, culled } of meshes) {
    o.visible = true;
    o.frustumCulled = culled;
  }
  target.dispose();
  shadows.redraw(); // the kept shadows were drawn with a batch alone
}
