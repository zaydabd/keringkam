// What every pass that draws one full screen shares: the vertex shader, a material that leaves depth
// alone, and a pass that keeps none.

import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const FULL_SCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

/** A material for a full-screen draw; `more`: other settings of three's ShaderMaterial. */
export const fullScreenMaterial = (fragmentShader, uniforms, more = {}) =>
  new THREE.ShaderMaterial({
    vertexShader: FULL_SCREEN_VERTEX,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    ...more,
  });

/**
 * Tells the graphics card not to keep the depth of the target just drawn into: nothing reads it after.
 * A phone's draws in its own small memory, and writes out all it is not told to drop.
 */
export function dropDepth(renderer) {
  const gl = renderer.getContext();
  gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
}

/** A ShaderPass over the whole picture. The composer's buffers have a depth (the scene's), which it neither reads nor writes. */
export class PicturePass extends ShaderPass {
  render(renderer, ...rest) {
    super.render(renderer, ...rest);
    if (!this.renderToScreen) dropDepth(renderer);
  }
}
