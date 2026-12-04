// Wind (the user, 2026-12-04: "now i want to add aesthetics.. wind"; "curtains should also
// sway"). One breeze for the whole view: the river's own wind (riverside/water.js WIND, its
// strength, direction and gust run), so the gusts that darken the water as cat's paws are the
// same gusts that lean the trees and roll across the far bank's grass, at the same place, size
// and speed. Subtle and painterly: things lean a little downwind in each gust and bob slowly
// between them; leaves shimmer a little; the grass bends at the tips; the curtains breathe.
//
// Done in the vertex shaders, after the scene is made (like tones.js): each moving material's
// object-space `position` is moved before it is drawn. The move is a smooth field of the world
// position, so neighbouring leaves, the twig they sit on and the branch under it all move
// together (nothing comes apart), and trunks and stems are held still at the ground.
//   - The bougainvillea's cards keep their depth from where they rest (its "range", from the
//     distance to the eye): so overlapping cards cannot swap front and back as they move (the
//     flicker fix, bougainvillea/materials.js, holds). Its edge pass (materials.js
//     userData.edge) moves with it.
//   - The ink (toon.js createOutline) draws every object with one material of its own: that
//     material takes the move too, read from a byte per vertex that says how each moving object
//     moves (patchOverrides), so the lines stay on what moves.
//   - The shadows stay where they are (the painted ones are traced against fixed boxes; a few cm
//     of sway does not show in them).
// Not moved: anything in the room but the curtains, and the hyacinth (it floats on the water and
// already drifts). Every number is a design choice judged in the window shot, not a measurement.

import * as THREE from 'three';
import { chainCompile } from './shaderPatch.js';
import { STYLE as WATER } from './riverside/water.js';
import { valueNoise2Glsl } from '../../utils/noise.js';
import { PLAN } from './world/plan.js';

export const WIND_LOOK = {
  // The gain at the river's wind strength s (0..1): gain[0] + gain[1] * s, so 1 at the starting 0.5.
  gain: [0.2, 1.6],
  calm: 0.35, // how much of the sway is still there between gusts (0..1)
  gust: [0.3, 0.75], // the gust noise from where a gust starts to where it is full (the water's cut-off sits in between)
  ground: -2, // m: world height of the banks' foot, where trunks and stems are held still
  flutterRate: 3.2, // rad/s of the leaves' shimmer
  // Per kind: `height` m over which the hold eases off from the ground; `sway` m the top leans at
  // full gust; `flutter` m the leaves shimmer; `period` s of the slow bob.
  tree: { height: 9, sway: 0.16, flutter: 0.035, period: 4.6 },
  shrub: { height: 2.2, sway: 0.035, flutter: 0.018, period: 2.8 }, // the bougainvillea and the garden's bushes
  palm: { height: 3, sway: 0.08, flutter: 0.03, period: 3.4 }, // the nipah
  // The vines hang from their top (vegetation/hangingVine.js, vineCurtain.js: about 1.1 m tall,
  // y up from the planter in their own space): held at `top`, free over `length` below it.
  vine: { top: 1.12, length: 0.9, sway: 0.03, flutter: 0.012, period: 3.1 },
  // The far bank's blades (unit tall in their own space, fur.js): the tip leans this share of the
  // blade's height in a full gust, and shivers by `flutter`.
  grass: { sway: 0.38, flutter: 0.07, period: 2.2 },
  // The curtains (house/curtains.js): they billow into the room by `billow` m at the hem and drift
  // along the window by `drift` m, over a breath of `period` s that gusts over `breath` s.
  curtain: { billow: 0.055, drift: 0.02, period: 3.8, breath: 11 },
};

const W = WIND_LOOK;
const f = (v) => v.toFixed(4);
// How a material moves (the shader's windMode): held at the ground (wood: sway only; leaves: and
// shimmer), the grass blades, the hanging vines, the curtains.
const MODE = { held: 1, leaves: 2, grass: 3, vine: 4, curtain: 5 };

/** The per-material settings: [mode, vec4 params] for a kind. */
function settings(kind) {
  const leaf = kind.endsWith('Leaf');
  const base = kind.replace(/Leaf$/, '');
  const k = W[base];
  if (base === 'grass') return [MODE.grass, [0, k.sway, k.flutter, k.period]];
  if (base === 'vine') return [MODE.vine, [k.top, k.sway, k.flutter, k.period]];
  if (base === 'curtain') return [MODE.curtain, [0, 0, 0, 0]];
  return [leaf ? MODE.leaves : MODE.held, [k.height, k.sway, k.flutter, k.period]];
}

// The kinds by number, for the ink's per-vertex code (windCode: 0 is still).
const CODES = ['tree', 'treeLeaf', 'shrub', 'shrubLeaf', 'palmLeaf', 'vine', 'vineLeaf', 'curtain', 'grass'];
const LOOKUP_GLSL = CODES.map((kind, i) => {
  const [mode, k] = settings(kind);
  return `  if (c == ${i + 1}) { windMode = ${mode.toFixed(1)}; windKind = vec4(${k.map(f).join(', ')}); }`;
}).join('\n');

const Wn = PLAN.window;
const SIDE = PLAN.sideWindow;
const C = W.curtain;

/**
 * GLSL: `vec3 windMove(vec3 p)`, the object-space move of an object-space point `p`. How the
 * object moves (windMode, windKind) is a uniform of its material, or, in a material that draws
 * every object (`perObject`: the ink's), an attribute of the object's geometry.
 */
const windGlsl = (perObject) => /* glsl */ `
uniform float windOn;
uniform float windClock;
uniform float uWindStrength;
uniform float uWindTime;
uniform vec2 uWind;
${perObject ? 'attribute float windCode;\nfloat windMode;\nvec4 windKind;' : 'uniform float windMode;\nuniform vec4 windKind;'} // held/leaves: height, sway, flutter, period; vine: top, sway, flutter, period; grass: -, sway, flutter, period
${valueNoise2Glsl('windH', 'windN')}
// The river's gusts (water.js, its cat's paws): the same noise, place, size and speed.
float windGust(vec2 p) {
  vec2 wd = normalize(uWind);
  vec2 gq = (p - wd * uWindTime * ${f(WATER.gust.speed)}) * ${f(WATER.gust.scale)};
  float gn = windN(gq * vec2(1.0, 1.6)) * 0.65 + windN(gq * 2.7 + 3.3) * 0.35;
  return smoothstep(${f(W.gust[0])}, ${f(W.gust[1])}, gn);
}
// A lean downwind in each gust and a slow bob between them, with a little sideways sway.
vec3 windSway(vec3 w, float amp, float period, float g) {
  vec2 wd = normalize(uWind);
  float ph = windClock * 6.2832 / period + dot(w.xz, vec2(0.11, 0.07));
  float push = amp * mix(${f(W.calm)}, 1.0, g) * (0.6 + 0.4 * sin(ph));
  float side = amp * 0.22 * sin(ph * 0.73 + 1.7);
  vec2 d = wd * push + vec2(-wd.y, wd.x) * side;
  return vec3(d.x, -0.12 * push, d.y);
}
// The leaves' shimmer: smooth in space (a few cm apart, nearly the same), quicker in time.
vec3 windFlutter(vec3 w, float amp, float g) {
  vec3 q = w * 1.7;
  float t = windClock * ${f(W.flutterRate)};
  return amp * mix(0.4, 1.0, g) * vec3(sin(t + q.x * 2.0 + q.z * 1.3), 0.6 * sin(t * 1.17 + q.y * 2.1 + q.x * 1.1), sin(t * 0.91 + q.z * 2.3 + q.y * 0.9));
}
// A world-space move into the object space of m (a translation, rotation and scale: no shear).
vec3 windToLocal(mat4 m, vec3 v) {
  return vec3(dot(m[0].xyz, v) / dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, v) / dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, v) / dot(m[2].xyz, m[2].xyz));
}
// The curtains, in the room's own space (PLAN): held at the rod, free towards the hem, pinned a
// little at the tie-backs; into the room and along the window. The side window's hangs on the
// right wall (x = room.x1).
vec3 windCurtain(vec3 p) {
  float onSide = step(${f(PLAN.room.x1 - 0.3)}, p.x);
  float top = mix(${f(Wn.valance[0] + 0.02)}, ${f(Wn.y1 + 0.05)}, onSide);
  float bottom = mix(0.05, ${f(SIDE.y0 + 0.02)}, onSide);
  float free = clamp((top - p.y) / (top - bottom), 0.0, 1.0);
  free = free * free * (3.0 - 2.0 * free);
  free *= 1.0 - (1.0 - onSide) * 0.7 * exp(-pow((p.y - ${f(Wn.tie)}) / 0.3, 2.0));
  vec3 into = mix(vec3(0.0, 0.0, 1.0), vec3(-1.0, 0.0, 0.0), onSide);
  vec3 along = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), onSide);
  float t = windClock * 6.2832;
  float a = dot(p.xz, vec2(1.3, 1.1)) + p.y * 1.6;
  float breath = 0.55 + 0.45 * sin(t / ${f(C.breath)} + onSide * 2.1);
  float wave = 0.5 + 0.35 * sin(t / ${f(C.period)} + a) + 0.15 * sin(t / ${f(C.period * 0.53)} + a * 1.9);
  return (into * ${f(C.billow)} * wave + along * ${f(C.drift)} * sin(t / ${f(C.period * 1.4)} + a * 0.7)) * breath * free;
}
vec3 windMove(vec3 p) {
  ${perObject ? `int c = int(windCode + 0.5);
  windMode = 0.0;
  windKind = vec4(0.0);
${LOOKUP_GLSL}` : ''}
  float gain = windOn * (${f(W.gain[0])} + ${f(W.gain[1])} * uWindStrength);
  if (windMode < 0.5 || gain <= 0.0) return vec3(0.0);
  if (windMode > 4.5) return windCurtain(p) * gain;
  mat4 m = modelMatrix;
  vec3 local = p;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
    local = (instanceMatrix * vec4(p, 1.0)).xyz;
  #endif
  vec3 w = (m * vec4(p, 1.0)).xyz;
  // How free this point is (0: held still, and no more work).
  float hold;
  if (windMode > 3.5) hold = clamp((windKind.x - local.y) / ${f(W.vine.length)}, 0.0, 1.0);
  else if (windMode > 2.5) hold = p.y; // unit blades: root 0 .. tip 1
  else hold = smoothstep(${f(W.ground)}, ${f(W.ground)} + windKind.x, w.y);
  if (hold <= 0.0) return vec3(0.0);
  float g = windGust(w.xz);
  vec3 o;
  if (windMode > 3.5) {
    o = (windSway(w, windKind.y, windKind.w, g) + windFlutter(w, windKind.z, g)) * hold * hold;
  } else if (windMode > 2.5) {
    o = (windSway(w, windKind.y, windKind.w, g) + windFlutter(w * 2.5, windKind.z, g)) * length(m[1].xyz) * hold * hold;
  } else {
    o = windSway(w, windKind.y, windKind.w, g) * hold * hold;
    if (windMode > 1.5) o += windFlutter(w, windKind.z, g) * hold;
  }
  return windToLocal(m, o * gain);
}
`;

/**
 * Patches a shader's main(): `position` (and the cards' `centre`) moved by windMove. In a built
 * material (MeshStandardMaterial, MeshToonMaterial) `transformed` is moved instead.
 */
function patchVertex(shader, perObject = false) {
  const WIND_GLSL = windGlsl(perObject);
  const [before, main] = shader.vertexShader.split('void main() {');
  if (shader.vertexShader.includes('#include <begin_vertex>')) {
    shader.vertexShader = `${before}${WIND_GLSL}\nvoid main() {${main.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += windMove(transformed);')}`;
    return;
  }
  let body = main.replace(/\bposition\b/g, 'windP').replace(/\bcentre\b/g, '(centre + windD)');
  // The bougainvillea's depth: from where the card rests, so cards cannot swap as they move.
  body = body.replace('float range = length(mv.xyz);', 'float range = length((modelViewMatrix * vec4(position, 1.0)).xyz);');
  shader.vertexShader = `${before}${WIND_GLSL}\nvoid main() {\n  vec3 windD = windMove(position);\n  vec3 windP = position + windD;${body}`;
}

/** The kind of wind a plant material takes, from its shader or where it is (null: none). */
function kindOf(m, object) {
  if (m.isShaderMaterial) {
    const vs = m.vertexShader;
    if (m.uniforms?.paintMix && vs.includes('attribute vec3 proxyNormal')) return 'grass';
    if (vs.includes('attribute float instanceAo')) return 'vineLeaf';
    if (vs.includes('attribute vec2 corner')) return vs.includes('attribute float kind') ? 'shrubLeaf' : 'treeLeaf';
    if (vs.includes('attribute float barkRep')) return 'tree';
    if (m.uniforms?.outline && vs.includes('attribute vec3 proxyNormal')) return 'palmLeaf';
    if (vs.includes('attribute float ao;') && vs.includes('vWorld')) return 'tree'; // the far crown blobs (farTree.js): they lean, no shimmer
    return null;
  }
  if (m.isMeshStandardMaterial || m.isMeshToonMaterial) {
    // The stems under the cards and the vines' stems (built materials, not shaders).
    let names = '';
    for (let o = object; o; o = o.parent) names += `${o.name}/`;
    if (/hanging vine|vine curtain/.test(names)) return 'vine';
    if (/bougainvillea/.test(names) && object.name.includes('stems')) return 'shrub';
  }
  return null;
}

/**
 * Adds the wind to the plants under `roots` (the outside's) and to the `curtains` mesh, once,
 * after the scene is made (scene/index.js). `river` is the water's uniforms (uWind,
 * uWindStrength, uWindTime: its wind and gust run), shared so both move as one.
 * Returns { stats, update(t), set(on), patchOverrides(materials), dispose() }.
 */
export function applyWind({ roots, curtains, river, on }) {
  const shared = {
    windOn: { value: on ? 1 : 0 },
    windClock: { value: 0 },
    uWind: river.uWind,
    uWindStrength: river.uWindStrength,
    uWindTime: river.uWindTime,
  };
  const seen = new Map(); // material -> its [mode, params]
  const kinds = new Map(); // material -> its kind
  const stats = { materials: 0, kinds: {} };
  const patch = (m, kind) => {
    const [mode, params] = settings(kind);
    seen.set(m, [mode, params]);
    kinds.set(m, kind);
    const own = { windMode: { value: mode }, windKind: { value: params } };
    chainCompile(m, `wind-${mode}`, (shader) => {
      Object.assign(shader.uniforms, shared, own);
      patchVertex(shader);
    });
    stats.materials++;
    stats.kinds[kind] = (stats.kinds[kind] ?? 0) + 1;
  };
  const movers = new Set();
  for (const root of roots) {
    root?.traverse((o) => {
      for (const m of [o.material].flat()) {
        if (!m) continue;
        if (seen.has(m)) {
          if (seen.get(m)) movers.add(o);
          continue;
        }
        const kind = kindOf(m, o);
        seen.set(m, null);
        if (!kind) continue;
        patch(m, kind);
        movers.add(o);
        const edge = m.userData.edge; // the bougainvillea's edge pass (materials.js)
        if (edge && !seen.has(edge)) patch(edge, kind);
      }
    });
  }
  if (curtains?.material && !seen.has(curtains.material)) {
    patch(curtains.material, 'curtain');
    movers.add(curtains);
  }
  // Each moving object remembers how it moves, for the materials that draw everything (the ink).
  for (const o of movers) o.userData.windKind = kinds.get([o.material].flat()[0]);
  stats.objects = movers.size;

  return {
    stats,
    update(t) {
      shared.windClock.value = t;
    },
    set: (v) => (shared.windOn.value = v ? 1 : 0),
    /**
     * The materials a pass draws every object with (scene.overrideMaterial: the ink's edges and
     * masks, toon.js): each takes the move of the object it is drawing, from its geometry.
     */
    patchOverrides(materials) {
      for (const m of materials) {
        chainCompile(m, 'wind-any', (shader) => {
          Object.assign(shader.uniforms, shared);
          patchVertex(shader, true);
        });
        // Still objects lack the attribute: they read this, code 0 (no move).
        m.defaultAttributeValues = { ...m.defaultAttributeValues, windCode: [0] };
      }
      // Each moving object's geometry says how it moves, in a byte per vertex the ink reads (its
      // kind, CODES). Not a uniform set as each object is drawn: the ink draws every object with
      // this one material, and would upload its uniforms again between them.
      for (const o of movers) {
        const g = o.geometry;
        if (!g?.attributes.position || g.attributes.windCode) continue;
        const code = CODES.indexOf(o.userData.windKind) + 1;
        g.setAttribute('windCode', new THREE.Uint8BufferAttribute(new Uint8Array(g.attributes.position.count).fill(code), 1));
      }
    },
    dispose() {}, // nothing of its own to free: the patched materials are the scene's
  };
}
