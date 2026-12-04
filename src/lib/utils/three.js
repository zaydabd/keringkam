// Small three.js helpers shared across the scene (house/, stage/, scene/index.js).

import * as THREE from 'three';

/** A THREE.Vector3 from x, y, z. */
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Rec. 709 luminance weights for linear red, green and blue. */
export const LUMA = [0.2126, 0.7152, 0.0722];

/** A linear colour's luminance (Rec. 709). */
export const luminance = (color) => LUMA[0] * color.r + LUMA[1] * color.g + LUMA[2] * color.b;

/** Turns a colour grey in place, keeping its luminance (Rec. 709). Returns it. */
export function neutral(color) {
  const y = luminance(color);
  return color.setRGB(y, y, y);
}
