// The five times of day's skies for the baked clouds (takramClouds.js), painted ahead of time and
// downloaded (the user, 2026-12-26: "bake the skies"). Painting one on the visitor's own card took 61
// heavy frames after a time was picked: a few seconds of lag on a phone. `npm run ready-made` makes them.
//
// A picture is the cube's six faces under each other. The light in the sky goes past white, so it is
// kept on a curve (a logarithm) up to the brightest found in that sky, `top` in skies.json.

import { sunAt } from '../settings/timeOfDay.js';
import { TIMES } from '../settings/look.js';

export const SKY_FACE = 512; // px a side of a face, as painted by takram (TAKRAM_CLOUDS.baked)
const CURVE = 4; // higher keeps finer steps in the dark parts, coarser in the bright

/** Light (0..top) to a share of the picture's range, and back in the shader below. */
export const keepLight = (light, top) =>
  Math.log1p(CURVE * Math.min(top, Math.max(0, light))) / Math.log1p(CURVE * top);

/** Reads face `face` of the picture back as light. */
export const SKY_FRAGMENT = /* glsl */ `
  uniform sampler2D tSky;
  uniform float face;
  uniform float top;
  varying vec2 vUv;
  void main() {
    vec3 kept = texture2D(tSky, vec2(vUv.x, (face + vUv.y) / 6.0)).rgb;
    gl_FragColor = vec4((exp(kept * log(1.0 + ${CURVE.toFixed(1)} * top)) - 1.0) / ${CURVE.toFixed(1)}, 1.0);
  }`;

/** The time of day (a key of TIMES) whose designed sky this is, or null: `toSun` the direction to the sun, `cover` the Clouds slider. */
export function skyAt(toSun, cover) {
  for (const [name, { hour, light }] of Object.entries(TIMES))
    if (Math.abs(light.clouds - cover) < 1e-3 && sunAt(hour).distanceTo(toSun) < 1e-4) return name;
  return null;
}

/** What a sky was painted from: skies.json keeps it, so a test can tell when TIMES has moved on. */
export const skyMadeFrom = (name) => ({
  sun: sunAt(TIMES[name].hour)
    .toArray()
    .map((v) => +v.toFixed(4)),
  clouds: TIMES[name].light.clouds,
});
