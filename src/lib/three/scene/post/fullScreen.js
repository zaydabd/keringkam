// What every pass that draws one full screen shares: the vertex shader and a material that leaves depth alone.

import * as THREE from 'three';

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
