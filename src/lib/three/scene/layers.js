// The scene's render layers (three.js Layers), in one place: every module that puts a mesh on a
// layer, or draws or casts shadows by layer, imports them from here.

export const INK_LAYER = 0; // drawn, and outlined by the ink pass (toon.js createOutline)
export const NO_INK_LAYER = 1; // drawn, with no ink outline: cut-outs, the sky, painted shadows
export const MIRROR_LAYER = 2; // seen in the river's mirror (riverside/water.js)
export const INK_MASK_LAYER = 3; // cuts the ink of what is behind it by its texture: the window lattice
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
// The sky's cloud cards (riverside/cloudLayers.js), drawn again on their own as the god rays' blockers (post/cloudRays.js).
export const CLOUD_LAYER = 8;
