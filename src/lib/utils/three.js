// Small three.js helpers shared across the scene (house/, stage/, scene/index.js) and the plants.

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

/** An object's size [x, y, z] in m, rounded to cm (for a plant's stats). */
export function boundsOf(object) {
  return new THREE.Box3()
    .setFromObject(object)
    .getSize(new THREE.Vector3())
    .toArray()
    .map((v) => +v.toFixed(2));
}

/**
 * A three-band toon ramp: shadow, mid, light. Each band is an RGB colour, so the shadow band can
 * lean cool (blue-violet) instead of just going darker. Nearest filtering keeps the bands hard.
 */
export function toonGradient(
  bands = [
    [0.34, 0.4, 0.62],
    [0.8, 0.76, 0.8],
    [1.0, 0.97, 0.9],
  ],
  { smooth = false } = {},
) {
  const data = new Uint8Array(bands.length * 4);
  bands.forEach((c, i) => data.set([c[0] * 255, c[1] * 255, c[2] * 255, 255], i * 4));
  const tex = new THREE.DataTexture(data, bands.length, 1, THREE.RGBAFormat);
  // smooth: blend between the bands (painted gradation) instead of hard cel steps.
  tex.minFilter = tex.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
