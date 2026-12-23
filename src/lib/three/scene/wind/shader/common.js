// The GLSL every moving material shares: the uniforms and attributes, reading the wind at a
// place and time (windTex), the springs, light noise, a branch turned about its joint; and the
// room's walls, where the wind weakens.

import { W, f, TAU, HIST, NS, SP } from '../settings.js';
import { windBranches } from './branches.js';

const G = W.gust;
const IN = W.indoor;

/** The uniforms, attributes and helpers (`mode`, `perObject`: windBranches). */
export const commonGlsl = (perObject, mode) => /* glsl */ `
${windBranches(perObject, mode)}
uniform float windOn;
uniform float windClock;
uniform float windPhase; // the sine's: the share of its round of pushes the wind is at now (0..1)
uniform float windPeriod; // and how long the round takes (s)
uniform float uWindStrength;
uniform vec2 uWind;
uniform float windLean; // the Look panel's Lean slider: how far the plants lean in a full push, times the numbers here
uniform float windLagScale; // the Pick-up slider: how late each plant answers, times its lag
uniform float windSine; // 1: the sine; 0: the slider's strength, kept over time
uniform float windFrom; // the slider's: dot(world x z, the wind's way) where the push starts
uniform float windHistFrac; // samples since the newest was kept
uniform float windCurtains; // the Look panel's Curtains slider: how much the curtains and the room's fabrics move, times the numbers here
// The wind over time (worked out on the CPU, applyWind), ${HIST} texels a row: row 0 its strength
// (r); rows 1 to ${NS} the springs, stiff to supple (r: lean, g: how fast it moves, a second). The
// slider's: now, then kept ${f(1 / W.slider.rate)} s apart; the sine's: one round.
uniform sampler2D windTex;
uniform vec3 windFlood; // the flood's height in the room (m, world), its own time, and its height outside
// How far a point at height y is in the flood, 0 .. 1.
float windWet(float y) { return smoothstep(0.02, 0.35, windFlood.x - y); }
attribute vec4 windRoot; // the plant's base (object space) and height (object units)
attribute vec4 windLimb; // the limb this point swings with: its joint (object space) and length (object units); length 0: none
attribute vec4 windTwig; // and its twig
attribute vec4 windOrigin; // a joined vine's own origin (world) and scale (vegetation/joinVines.js); a vine reads it in place of its matrix
attribute float windFree; // a fabric's: m this point moves in a full push (0 where it rests on something)
${perObject ? 'attribute float windCode;\nfloat windMode;\nvec4 windKind;\nvec2 windParts;' : 'uniform float windMode;\nuniform vec4 windKind;\nuniform vec2 windParts;'} // plants: bend, natural, branch, lag; vine: top, sway, lag; grass: -, sway, shiver. Parts: limbs, twigs
float windTurn; // a card's turn on its stalk (rad), and how far edge-on (share of its width): set by windMove
float windFlip;
float windHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
// Where in windTex a place \`along\` m downwind reads, lag s late (a texel, with its fraction).
float windIndex(float along, float lag) {
  float i;
  if (windSine < 0.5) i = max((clamp((along - windFrom) / ${f(W.speed)}, 0.0, ${f(W.slider.upTo)}) + lag) * ${f(W.slider.rate)} - windHistFrac, 0.0);
  else i = fract(windPhase - (along / ${f(W.speed)} + lag) / windPeriod) * ${HIST}.0;
  return i;
}
vec2 windRow(float i, int row) {
  int a = int(i);
  int b = a + 1;
  if (windSine > 0.5) b = b >= ${HIST} ? 0 : b;
  else {
    a = min(a, ${HIST - 1});
    b = min(b, ${HIST - 1});
  }
  return mix(texelFetch(windTex, ivec2(a, row), 0).rg, texelFetch(windTex, ivec2(b, row), 0).rg, fract(i));
}
// The control, travelling: the wind's strength at a place (world x, z), lag s late.
float windAt(vec2 xz, float lag) {
  return windRow(windIndex(dot(xz, normalize(uWind)), lag * windLagScale), 0).r;
}
// A spring's lean and how fast it moves, at a place, lag s late; \`c\` which (0 stiff .. ${NS - 1} supple, between two).
vec2 windSpring(vec2 xz, float lag, float c) {
  float i = windIndex(dot(xz, normalize(uWind)), lag * windLagScale);
  float k = clamp(c, 0.0, ${NS - 1}.0);
  int r = int(min(k, ${NS - 2}.0));
  return mix(windRow(i, 1 + r), windRow(i, 2 + r), k - float(r));
}
// Which spring a plant H m tall is.
float windSpringOf(float H) {
  float hz = clamp(${f(SP.plant)} / sqrt(max(H, 0.1)), ${f(SP.hz[1])}, ${f(SP.hz[0])});
  return log(${f(SP.hz[0])} / hz) * ${f((NS - 1) / Math.log(SP.hz[0] / SP.hz[1]))};
}
// Never past upright: a lean under 0.05 eases towards none instead.
float windFloor(float x) { return x > 0.05 ? x : 0.05 * exp((x - 0.05) / 0.05); }
// How much more branches and vines stir while the push builds or drops (a spring's speed v).
float windStir(float lean, float v) { return (0.2 + 0.8 * lean) * (1.0 + ${f(G.more)} * clamp(abs(v) / ${f(G.at)}, 0.0, 1.0)); }
// Light noise, about -1..1: three detuned sines, so a sway never repeats exactly.
float windNoise(float a, float ph) {
  return 0.55 * sin(a + ph * ${f(TAU)}) + 0.3 * sin(a * 2.13 + ph * 11.7) + 0.15 * sin(a * 0.47 + ph * 17.3);
}
// How much the leaves shake at a wind strength: none in the calm part, full at a strong push.
float windShake(float w) { return smoothstep(${f(W.shake[0])}, ${f(W.shake[1])}, w); }
// A world-space move into the object space of m (a translation, rotation and scale: no shear).
vec3 windToLocal(mat4 m, vec3 v) {
  return vec3(dot(m[0].xyz, v) / dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, v) / dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, v) / dot(m[2].xyz, m[2].xyz));
}
// A branch (a limb, a twig, a cane, a sprig; \`jl\` its joint in object space and its
// length) turned about its joint, out of step with the rest (GPU Gems 3 ch. 6): pressed back where
// it faces the wind, flapping up and down on the lee side, swinging sideways side-on, more while
// the push builds (\`stir\`). \`a\`: press, flap, swing (rad in a full push), rate (Hz for 1 m).
// The move of the point at \`local\` (object space), \`w\` (world): a turn, not a stretch.
vec3 windBranch(vec3 local, vec3 w, vec4 jl, vec4 a, float push, float stir, vec3 wd3, float t) {
  vec3 J = (modelMatrix * vec4(jl.xyz, 1.0)).xyz;
  vec3 C = w - J;
  float d = length(C);
  float u = min(length(local - jl.xyz) / jl.w, 1.5); // how far out along it
  vec3 o = vec3(0.0);
  if (d > 1e-3 && u > 0.0) {
    vec3 dir = C / d;
    float ph = windHash(jl.xyz); // from the attribute itself: the ink's copy of this gets the same
    float facing = dot(normalize(C.xz + vec2(1e-4, 0.0)), normalize(uWind)); // 1: it points downwind (the lee side); -1: into the wind
    float lee = smoothstep(-0.3, 0.8, facing);
    vec3 up = vec3(0.0, 1.0, 0.0) - dir * dir.y; // square to the branch: up, and across
    up = dot(up, up) > 1e-6 ? normalize(up) : wd3;
    vec3 across = cross(dir, up);
    float rate = ${f(TAU)} * a.w / sqrt(max(jl.w * length(modelMatrix[0].xyz), 0.05));
    o = (wd3 + vec3(0.0, 0.5, 0.0)) * ${f(1 / Math.sqrt(1.25))} * a.x * push * windLean * (1.0 - 0.6 * lee)
      + up * a.y * stir * (0.35 + 0.65 * lee) * windNoise(rate * t, ph)
      + across * a.z * stir * (0.3 + 0.7 * (1.0 - abs(facing))) * windNoise(rate * 0.83 * t + 2.1, fract(ph * 7.31));
    o *= u * d; // the tip moves most
    o = normalize(C + o) * d - C;
  }
  return o;
}
`;

/** In the room (`room`: its walls, x0 x1 z0 z1) the wind weakens away from the back windows. */
export const indoorGlsl = (ROOM) => /* glsl */ `// 1 in the room (its walls: ROOM, applyWind's indoors), 0 outside it.
float windInside(vec3 R) {
  return step(${f(ROOM.x0)}, R.x) * step(R.x, ${f(ROOM.x1)}) * step(${f(ROOM.z0)}, R.z) * step(R.z, ${f(ROOM.z1)});
}
// In the room the wind through the back windows weakens away from them.
float windIndoor(vec3 R) {
  return mix(1.0, mix(1.0, ${f(IN.keep)}, smoothstep(0.0, ${f(IN.over)}, R.z - ${f(ROOM.z0)})), windInside(R));
}
// Into the room on the wind (world): the air comes in through the back windows and on downwind.
vec3 windIntoRoom(vec3 wd3) { return normalize(wd3 + vec3(0.0, 0.0, 1.0)); }
`;
