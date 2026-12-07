// Small helpers for patching a built material's shader after the scene is made (mix.js, blend.js,
// tones.js). Each patch chains after any already on the material, so several passes can stack.

import * as THREE from 'three';

/**
 * Chains `patch(shader, renderer)` after any onBeforeCompile already on `m`, and keys its program
 * by `tag`, so the patched material gets its own compiled program.
 */
export function chainCompile(m, tag, patch) {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  // three's own key is the onBeforeCompile's source: read it now, from the function being wrapped.
  // Read later it would be this wrapper's source, the same for every chained material, so two
  // materials with different patches of their own (house/surfaces.js: the walls', the boards')
  // would share one program once anything chained after them (it happened: the sun bounce).
  const prior = key === THREE.Material.prototype.customProgramCacheKey ? key.call(m) : null;
  m.onBeforeCompile = (shader, renderer) => {
    before?.call(m, shader, renderer);
    patch(shader, renderer);
  };
  m.customProgramCacheKey = () => `${prior ?? key.call(m)}|${tag}`;
  m.needsUpdate = true;
}

/**
 * GLSL: how much a view-space `normal` faces up, as a soft step from `range[0]` to `range[1]`
 * (normal·up). The world's up is taken into view space by the camera's view matrix.
 */
export const upFacing = (normal, [from, to]) =>
  `smoothstep( ${from.toFixed(3)}, ${to.toFixed(3)}, dot( ${normal}, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) )`;
