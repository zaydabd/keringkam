// The wind's vertex shader, put together from its pieces, and patched into a material's own.

import { CODES, NOWHERE, settings, f, W } from '../settings.js';
import { commonGlsl, indoorGlsl } from './common.js';
import { curtainGlsl } from './curtains.js';
import { clothGlsl } from './cloth.js';
import { flagGlsl, bannerGlsl } from './flags.js';
import { vineGlsl } from './vines.js';
import { grassGlsl } from './grass.js';
import { plantGlsl, cornerGlsl } from './plants.js';

// The ink's table: each kind's settings by its code (CODES).
const LOOKUP_GLSL = CODES.map((kind, i) => {
  const [mode, k, parts] = settings(kind);
  return `  if (c == ${i + 1}) { windMode = ${mode.toFixed(1)}; windKind = vec4(${k.map(f).join(', ')}); windParts = vec2(${parts.map(f).join(', ')}); }`;
}).join('\n');

// The start of windMove: which mover this is (the ink reads it per vertex), the curtains, and
// what every branch below reads.
const moveGlsl = (perObject) => /* glsl */ `vec3 windMove(vec3 p) {
  windTurn = 0.0;
  windFlip = 0.0;
  #if !WIND_ANY
  return vec3(0.0); // nothing this shader draws moves
  #endif
  ${
    perObject
      ? `int c = int(windCode * 255.0 + 0.5);
  if (c == 0) return vec3(0.0); // a still object: most of what the ink draws
  windMode = 0.0;
  windKind = vec4(0.0);
  windParts = vec2(0.0);
${LOOKUP_GLSL}`
      : ''
  }
  float gain = windOn * mix(1.0, ${f(W.gain[0])} + ${f(W.gain[1])} * uWindStrength, windSine); // the slider's strength is the wind itself
  if (windMode < 0.5 || gain <= 0.0) return vec3(0.0);
  #if WIND_CURTAIN
  if (windMode > 4.5 && windMode < 5.5) return windCurtain(p, (modelMatrix * vec4(p, 1.0)).xyz, gain);
  #endif
  mat4 m = modelMatrix;
  vec3 local = p;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
    local = (instanceMatrix * vec4(p, 1.0)).xyz;
  #endif
  vec3 w = (m * vec4(p, 1.0)).xyz;
  vec2 wd = normalize(uWind);
  vec3 wd3 = vec3(wd.x, 0.0, wd.y);
  vec3 side = vec3(-wd.y, 0.0, wd.x);
  float t = windClock;
  vec3 o = vec3(0.0);
`;

/**
 * GLSL: `vec3 windMove(vec3 p)`, the object-space move of an object-space point `p`, and
 * `vec2 windCornerOf(vec2 corner)`, a leaf card's corner turned on its stalk (after windMove).
 * How the object moves (windMode, windKind, windParts) is a uniform of its material, or, in a
 * material that draws every object of a layer (`perObject`: the ink's), an attribute of the object's
 * geometry; `perObject` is then { plain, instanced }: the modes those objects have, instanced meshes
 * apart. `mode`: the material's (windBranches).
 */
export const windGlsl = (perObject, mode = 0, at = NOWHERE) =>
  commonGlsl(perObject, mode) +
  curtainGlsl(at.curtain) +
  indoorGlsl(at.room) +
  moveGlsl(perObject) +
  clothGlsl +
  flagGlsl(at.flag) +
  bannerGlsl +
  vineGlsl +
  grassGlsl +
  plantGlsl +
  cornerGlsl;

/**
 * Patches a shader's main(): `position` (and the cards' `centre`) moved by windMove, and the
 * cards' `corner` turned on its stalk. In a built material (MeshStandardMaterial,
 * MeshToonMaterial) `transformed` is moved instead. `mode`, `perObject`: windGlsl's.
 */
export function patchVertex(shader, perObject = null, mode = 0, at = NOWHERE) {
  const WIND_GLSL = windGlsl(perObject, mode, at);
  const [before, main] = shader.vertexShader.split('void main() {');
  if (shader.vertexShader.includes('#include <begin_vertex>')) {
    shader.vertexShader = `${before}${WIND_GLSL}\nvoid main() {${main.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += windMove(transformed);')}`;
    return;
  }
  const cards = /attribute vec2 corner;/.test(before);
  let body = main.replace(/\bposition\b/g, 'windP').replace(/\bcentre\b/g, '(centre + windD)');
  if (cards) {
    body = body.replace(/\bcorner\b/g, 'windC');
    // A card's shading stays as it rests (its normal from the clump centre to the unturned
    // corner): a turn of a few degrees would otherwise step it from one cel band to the next and
    // make the leaves blink.
    body = body.replace('normalize(mv.xyz - c)', 'normalize(mv.xyz + vec3(corner - windC, 0.0) - c)');
  }
  // The bougainvillea's depth: from where the card rests, so cards cannot swap as they move.
  body = body.replace(
    'float range = length(mv.xyz);',
    'float range = length((modelViewMatrix * vec4(position, 1.0)).xyz);',
  );
  shader.vertexShader = `${before}${WIND_GLSL}\nvoid main() {\n  vec3 windD = windMove(position);\n  vec3 windP = position + windD;${cards ? '\n  vec2 windC = windCornerOf(corner);' : ''}${body}`;
}
