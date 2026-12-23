// Full-screen shaders compiled in the background, so the first frame that draws them does not stand
// still for it (the flood, flood/index.js; another theme's shader, post/post.js).

import * as THREE from 'three';

/** Compiles `materials` as three.js's FullScreenQuad draws them, for a buffer or for the `screen`. Resolves when they are ready. */
export async function compileAhead(renderer, camera, materials, { screen = false } = {}) {
  const quads = new THREE.Scene();
  const plane = new THREE.PlaneGeometry(2, 2).deleteAttribute('normal'); // as three.js draws a full screen
  for (const m of materials) quads.add(new THREE.Mesh(plane, m));
  const was = renderer.getRenderTarget();
  const target = screen ? null : new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  renderer.setRenderTarget(target); // a shader for a buffer differs from one for the screen
  const ready = renderer.compileAsync(quads, camera);
  renderer.setRenderTarget(was);
  await ready;
  plane.dispose();
  target?.dispose();
}
