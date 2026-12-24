// The scene's render layers (three.js Layers), in one place: every module that puts a mesh on a
// layer, or draws or casts shadows by layer, imports them from here.

import { NormalBlending, CustomBlending, OneFactor, ZeroFactor } from 'three';

export const INK_LAYER = 0; // drawn, and outlined by the ink pass (toon.js createOutline)
export const NO_INK_LAYER = 1; // drawn, with no ink outline: cut-outs, the sky, painted shadows
export const MIRROR_LAYER = 2; // seen in the river's mirror (riverside/water.js)
// Cast the sky light's shadow. One direction stands for the three windows, so only the furniture
// casts it: the window wall would otherwise shut it out (stage/lights.js).
export const FURNITURE_LAYER = 4;
// Cast the side window's shadow: walls, frames and furniture, not the curtain in the opening.
export const SIDE_LAYER = 5;
// Cuts the ink of what is behind it by the bougainvillea's card atlas: its leaf and bract cards,
// which face the camera (toon.js MASK_VERTEX), so the stems and walls behind a bush are not inked
// through its leaves.
export const CARD_MASK_LAYER = 6;
// Drawn with no ink of its own, and hides the ink of what is behind it (a solid mask): the
// bridge's truss and cables, so the deck reads as one clean curve (riverside/bridge.js).
export const SOFT_INK_LAYER = 7;
// Cast the sun's shadow: what its makers label for the sun (shadowLabel.js, stage/shadows.js).
export const SUN_SHADOW_LAYER = 8;
// See-through things over the ink (toon.js createOutline): drawn again with their own materials
// into the ink's cover buffer, so a line is hidden as much as what it outlines (the user,
// 2026-12-21: "what hides meshes hides the outline"). Blended ones (the bridge's splashes, the
// falling leaf bits) hide it by their alpha; additive ones (the sun's dust) add their light over it.
export const INK_COVER_LAYER = 9;
// Thin things far out (the bridge's cables), drawn once more after the live clouds are laid over the
// scene (post/takramClouds.js): the clouds find what stands before them at half size, which misses
// a line a pixel or two wide and paints cloud over it in dashes.
export const OVER_CLOUDS = new Set();
export const INK_COVERS = new Set();
/** Puts `mesh` in the ink's cover buffer (INK_COVER_LAYER). */
export function coverInk(mesh) {
  // A solid thing (a vine's stem) writes over what is behind it, said as a blending: the cover's own
  // blending would otherwise make another shader of it (three writes "solid" into the shader).
  const m = mesh.material;
  if (!m.transparent && m.blending === NormalBlending)
    Object.assign(m, { blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor });
  mesh.layers.enable(INK_COVER_LAYER);
  INK_COVERS.add(mesh);
  return mesh;
}
