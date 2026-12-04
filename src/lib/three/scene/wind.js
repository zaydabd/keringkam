// Wind (the user, 2026-12-04: "now i want to add aesthetics.. wind"; "curtains should also sway";
// then, on the first version: "wind is supposed to be realistic", "wind should also affect
// individual leaves not just the entire thing", "for now let it be a constant breeze, like a
// sine.. that control is by a sine wave for now", "the leaf shake dont make it like everywhere
// like random", "blow more left to right with it going in a bit", "curtains should flutter a bit
// too sometimes based on wind strength").
//
// How it moves, after the usual game method (GPU Gems 3 ch. 16, Crysis: main bending and detail
// bending; SpeedTree's leaf tumble; Ghost of Tsushima's wind scrolled across the land), all in the
// vertex shaders, after the scene is made (like tones.js):
//   - One control: the wind's strength over time, for now a sine (`breeze`). It travels downwind
//     at `speed`, so each place feels a push a moment after the place upwind of it: bands of push
//     roll across the far bank's grass. The way it blows is the river's (riverside/water.js
//     WIND.dir), so the water and the plants agree.
//   - Each plant bends downwind from its own base (`windRoot`: its base and height, per vertex),
//     the top most, keeping its length (a bend, not a stretch), as a spring: the lean builds up,
//     swings a little past and settles, big plants slower; its top answers later than its base, so
//     the push runs up it; a light sway of its own on top (detuned sines, so it never repeats).
//     Things ease back as the wind drops, never past upright. (The user, on the springless
//     version: "when the branch leans it looks too robotic".)
//   - Its branches move on their own (GPU Gems 3 ch. 6): each limb and twig turns about its own
//     joint (`windLimb`, `windTwig`: per vertex, from the plant generators), out of step with the
//     rest; the wind presses back the ones that face it, the ones on the lee side flap, the ones
//     side-on swing sideways, and all stir most while the push builds. A bush's leaves, which have
//     no branches, swing with made-up canes and sprigs (house/garden/garden.js); a vine's strands
//     each swing on their own, later further down. A plant without them (the far crowns): its
//     parts out of step by where they sit round its axis.
//   - Each leaf turns on its stalk (the cards: about the card's stalk end; the vines' leaves: about
//     their petiole) and turns edge-on a little, each at its own rate, but only where the wind is
//     strong at that moment, and most on the outside facing the wind: the shake passes through a
//     bush with the push, and the leaves are still between pushes.
//   - The curtains swing in on the wind as a spring (the user, on the first version: "the curtains
//     should be blowing more", "could also baloon up abit"): a back window's bellies into the room
//     above its tie-back and its tail swings in below it, the hem lifting; the side window's
//     bellies in. Ripples run down their folds; at the top of a strong push their free edges
//     flutter. The valances' hems stir. The Look panel's Curtains slider sets how much.
//   - The fabrics in the room stir a little where they hang free of what they rest on (the user:
//     "the songkets and thingfs insidew justtt a bit"), the songket over the window rail most.
//   - The room's plants sway gently, less the further from the back windows; the strands that
//     trail from a pot swing in from where they leave it.
//   - The flags in front of the Assembly fly out and wave; the bridge's banners flutter.
//   - The bougainvillea's cards keep their depth from where they rest (its "range"), so overlapping
//     cards cannot swap front and back as they move (the flicker fix, bougainvillea/materials.js,
//     holds). Its edge pass (materials.js userData.edge) moves with it.
//   - The ink (toon.js createOutline) draws every object with one material of its own: that
//     material takes the move too, read from a byte per vertex that says how each moving object
//     moves (patchOverrides), so the lines stay on what moves.
//   - The shadows stay where they are (the painted ones are traced against fixed boxes).
// Not moved: the room's furniture and walls, and the hyacinth (it floats on the water and already
// drifts). Every number is a design choice judged in the window shot, not a measurement.

import * as THREE from 'three';
import { chainCompile } from './shaderPatch.js';
import { PLAN } from './world/plan.js';
import { FORECOURT } from './riverside/forecourt.js';
import { pieceDistance } from './house/drape.js';

export const WIND_LOOK = {
  // The control: the wind's strength over time, between `base` and 1, a sine every `period` s.
  breeze: { period: 6, base: 0.1 },
  // Or the Look panel's slider (the user, 2026-12-04: "give me a slider for the wind"): it sets the
  // strength (0..1, 1 a full push) and the plants follow it, quickly as it rises (pickup.follow s)
  // and slowly as it falls (`fall` s). The strength is kept `rate` times a second for `keep` s, so the push still
  // travels downwind: it reaches the window `near` m downwind of it at once, places upwind at the
  // same moment, and places further downwind up to `upTo` s later.
  slider: { fall: 2.5, rate: 16, keep: 12, near: 3, upTo: 8 },
  // The Look panel's Pick-up slider (the user, 2026-12-04: "the wind picks up slowly"), p 0 (slow:
  // the plain sine) .. 1 (fast): the sine's push builds up in `rise` s (and eases back over the
  // rest of its period), the Wind strength slider's in `follow` s (a time constant), and each
  // plant answers `lag` times as late. Between the ends: windRise(p) and mix(a, b, p).
  pickup: { rise: [3, 0.5], curve: 1.32, follow: [0.5, 0.05], lag: [1, 0.35] },
  speed: 6, // m/s the push travels downwind (bands about speed × period apart)
  gain: [0.2, 1.6], // at the river's wind strength s (0..1, ?wind=): gain[0] + gain[1] * s, so 1 at the starting 0.5
  shake: [0.55, 1], // the leaves start to shake at this wind strength, and shake fully at this one
  far: { boost: 1, from: 30, to: 150 }, // m: plants this far from the eye lean up to (1 + boost) times more, so it shows from the window
  // Whole plants: the top moves `bend` × the plant's height (m) in a full push; `natural` its own
  // sway about that (share of the bend); `branch` the crown's parts out of step (share of the
  // bend); it answers the wind `lag` × √height s late.
  // `parts`: how much its limbs and twigs move, times `limb` and `twig` (below).
  tree: { bend: 0.05, natural: 0.25, branch: 0.3, lag: 0.35, parts: [1, 1] },
  shrub: { bend: 0.0125, natural: 0.3, branch: 0.35, lag: 0.2, parts: [0.8, 1] }, // the bougainvillea and the garden's bushes
  palm: { bend: 0.035, natural: 0.3, branch: 0.5, lag: 0.3, parts: [1, 0.5] }, // the nipah (its fronds are limbs)
  // Plants answer the wind as springs: the lean builds up, swings a little past and settles. A
  // plant h m tall sways at `plant` / sqrt(h) Hz (kept between `hz`: stiff, supple; the window's
  // bougainvillea about 0.7 Hz, a 10 m tree about 0.3), with `damping` (0.4: about 25% past after
  // a sudden push, a little past after the slider's). Worked out for `classes` springs between the
  // ends; each plant reads the two nearest. Its parts answer later the higher they are: the base at
  // `up` of the plant's lag, the top at all of it, so the push runs up the plant. The vines swing at
  // `vine` Hz (a pendulum about their length).
  spring: { hz: [1.6, 0.2], classes: 6, damping: 0.4, plant: 1.0, up: 0.35, vine: 0.67 },
  // Branches, after GPU Gems 3 ch. 6: each limb (a tree's main branches, a bush's canes, the
  // nipah's fronds) and twig (the branches off a limb, which carry the leaves; a bush's sprigs)
  // turns about its own joint, out of step with the rest: `press` rad back in a full push (most
  // where it faces the wind), `flap` rad up and down (most on the lee side), `swing` rad sideways
  // (most side-on), at about `rate` Hz for a branch 1 m long (longer ones slower: rate / sqrt(length)).
  limb: { press: 0.03, flap: 0.02, swing: 0.015, rate: 1.0 },
  twig: { press: 0.05, flap: 0.04, swing: 0.03, rate: 1.2 },
  // Branches and vines stir up to `more` times more while the push builds or drops, fully at a
  // change of `at` strength a second.
  gust: { more: 1, at: 1.5 },
  // The leaf cards: each turns on its stalk by up to `turn` rad and edge-on by up to `flip` (share
  // of its width), at about `rate` Hz (each leaf a little faster or slower).
  leaf: { turn: 0.12, flip: 0.25, rate: 2.4 },
  // The nipah's leaflets and the far crowns' edges shiver by up to these (m), `across` rad per m.
  ripple: { palm: 0.015, crown: 0.06, palmAcross: 25, crownAcross: 4 },
  // The vines hang from their top (vegetation/hangingVine.js, vineCurtain.js: about 1.1 m tall,
  // y up from the planter in their own space): held at `top`, free over `length` below it; their
  // leaves flip by up to `flip` rad on the petiole and twist by up to `twist`.
  // Each strand swings on its own; its bottom answers `down` s after its top, and its own sway runs
  // down it, `wave` rad behind at the bottom.
  vine: { top: 1.12, length: 0.9, sway: 0.085, lag: 0.3, flip: 0.2, twist: 0.3, down: 0.45, wave: 1.6 },
  // The far bank's blades (unit tall in their own space, fur.js): the tip leans this share of the
  // blade's height in a full push, and shivers by `shiver`.
  grass: { sway: 0.38, shiver: 0.05, leanUpTo: 2 }, // the blades keep no length: the Lean slider stops at 2 for them
  // The curtains (house/curtains.js), in a full push, each times the Curtains slider. They swing as
  // a spring at `hz` (a pendulum about their length): in, a little past, and back. A back window's
  // (tied back at PLAN.window.tie): above the tie it bellies `balloon` m into the room; below it
  // the tail swings `billow` m into the room (more as the wind blows in) and `drift` m along the
  // window (times how much the wind blows that way), its hem lifting `lift` m. The side window's
  // (loose, on the lee wall) bellies and swings in, `side` as much. A `ripple` of m runs down the
  // folds every `period` s; above `flutterFrom` wind strength the cloth flutters by `flutter` m.
  // The valances' hems stir `valance` m into the room.
  curtain: { hz: 0.45, billow: 0.22, drift: 0.12, balloon: 0.12, lift: 0.06, ripple: 0.03, period: 2.6, flutter: 0.02, flutterFrom: 0.55, side: 0.6, valance: 0.012 },
  // The fabrics in the room (house/fabrics.js), times the Curtains slider: their free parts move
  // into the room on the wind and lift `up` of that, with a `flap` (share) to and fro at about
  // `rate` Hz, as a spring at `hz`. How free each point is: how far along the cloth it hangs from
  // where the cloth rests on something (within `touch` m of it). The songket over the window rail
  // is in the wind (`window`, and only on the room's side): it moves `move` m in a full push at
  // `reach` m along. The others hang in the room, mostly lying on their piece: what hangs off it
  // swings `swing` rad about where it leaves it (the hem the most), `most` m at most.
  cloth: { hz: 0.7, up: 0.3, flap: 0.35, rate: 0.9, touch: 0.02, window: { move: 0.07, reach: 0.8 }, room: { swing: 0.12, most: 0.015 } },
  // The room's plants (house/index.js: the floor aglaonema, the table's Schismatoglottis, the satin
  // pothos on the stand and the window ledge): as the bushes, gentler.
  room: { bend: 0.02, natural: 0.4, branch: 0.5, lag: 0.15, parts: [0.5, 0.5] },
  // In the room the wind through the back windows weakens away from them: `keep` of it `over` m in.
  // The strands that trail from its plants' pots swing `swing` m at `hang` m below the pot.
  indoor: { keep: 0.3, over: 3, hang: 0.5, swing: 0.04 },
  // The flags before the Assembly (riverside/forecourt.js): at rest they droop downwind; the wind
  // lifts them out level (fully at `flyAt` strength) and sends `waves` along them, `wave` of their
  // length high at the free end, at `rate` Hz in a calm and `rate` + `faster` in a full push.
  flag: { flyAt: 0.8, waves: 1.3, wave: 0.18, rate: 0.7, faster: 1.6, hz: 1.1 },
  // The bridge's banners (bridge.js): tied along the top rail, their hems belly out `belly` m in a
  // full push (times how much the wind blows across them) and flutter `flutter` m at about `rate` Hz.
  banner: { belly: 0.08, flutter: 0.05, rate: 1.8 },
};

const W = WIND_LOOK;
/** The Pick-up slider (0 slow .. 1 fast): the s the sine's push takes to build up. */
export function windRise(p) {
  const [slow, fast] = W.pickup.rise;
  return fast + (slow - fast) * Math.pow(1 - THREE.MathUtils.clamp(p, 0, 1), W.pickup.curve);
}
const f = (v) => v.toFixed(4);
// How a material moves (the shader's windMode): wood bends; leaf cards bend and turn; grass blades;
// hanging vines; curtains (and valances); far crown blobs bend and shiver; the nipah's fronds bend
// and shiver; the room's fabrics; the forecourt's flags; the bridge's banners.
const MODE = { wood: 1, cards: 2, grass: 3, vine: 4, curtain: 5, crown: 6, palm: 7, cloth: 8, flag: 9, banner: 10 };
const PLANT = { tree: 'tree', treeLeaf: 'tree', crown: 'tree', shrub: 'shrub', shrubLeaf: 'shrub', palm: 'palm', palmLeaf: 'palm', room: 'room', roomLeaf: 'room' };
const MODE_OF = {
  tree: 'wood', treeLeaf: 'cards', crown: 'crown', shrub: 'wood', shrubLeaf: 'cards', palm: 'wood', palmLeaf: 'palm', vine: 'vine', vineLeaf: 'vine', grass: 'grass',
  curtain: 'curtain', valance: 'curtain', cloth: 'cloth', room: 'wood', roomLeaf: 'cards', flag: 'flag', banner: 'banner',
};

/** The per-material settings: [mode, vec4 params, vec2 parts] for a kind. */
function settings(kind) {
  const mode = MODE[MODE_OF[kind]];
  const p = W[PLANT[kind]];
  if (p) return [mode, [p.bend, p.natural, p.branch, p.lag], p.parts];
  if (kind === 'grass') return [mode, [0, W.grass.sway, W.grass.shiver, 0], [0, 0]];
  if (kind.startsWith('vine')) return [mode, [W.vine.top, W.vine.sway, W.vine.lag, 0], [0, 0]];
  if (kind === 'valance') return [mode, [1, 0, 0, 0], [0, 0]]; // a curtain's, flagged
  return [mode, [0, 0, 0, 0], [0, 0]];
}
/** Kinds that bend from a plant's base (they need its `windRoot`). */
const ROOTED = new Set(Object.keys(PLANT));
/** Kinds that move so little they stay in the room's AO (the rest leave it: see applyWind). */
const KEEP_AO = new Set(['room', 'roomLeaf', 'valance']);

// The kinds by number, for the ink's per-vertex code (windCode: 0 is still).
const CODES = ['tree', 'treeLeaf', 'crown', 'shrub', 'shrubLeaf', 'palmLeaf', 'vine', 'vineLeaf', 'curtain', 'grass', 'palm', 'valance', 'cloth', 'room', 'roomLeaf', 'flag', 'banner'];
const LOOKUP_GLSL = CODES.map((kind, i) => {
  const [mode, k, parts] = settings(kind);
  return `  if (c == ${i + 1}) { windMode = ${mode.toFixed(1)}; windKind = vec4(${k.map(f).join(', ')}); windParts = vec2(${parts.map(f).join(', ')}); }`;
}).join('\n');

const Wn = PLAN.window;
const SIDE = PLAN.sideWindow;
const C = W.curtain;
const L = W.leaf;
const TAU = 6.2832;
const HIST = Math.ceil((W.slider.keep * W.slider.rate) / 4) * 4; // the slider's kept samples (and the sine's per period): windTex's width
// The springs (WIND_LOOK.spring): their rates, stiff to supple, evenly apart on a log scale; which
// one (fractional, 0 .. classes - 1) sways at `hz`; and the rows of windTex (the strength, then each spring).
const SP = W.spring;
const NS = SP.classes;
const HZ = Array.from({ length: NS }, (_, k) => SP.hz[0] * Math.pow(SP.hz[1] / SP.hz[0], k / (NS - 1)));
const springOf = (hz) => (Math.log(SP.hz[0] / hz) / Math.log(SP.hz[0] / SP.hz[1])) * (NS - 1);
const ROWS = 1 + NS;
const LIMB = W.limb;
const TWIG = W.twig;
const G = W.gust;
const CL = W.cloth;
const FL = W.flag;
const BN = W.banner;
const IN = W.indoor;
const ROOM = PLAN.room;

/**
 * Which of windMove's branches a material's shader holds: only its own `mode`'s, or every one
 * (the ink's, which draws every object). Each branch left out is less for the driver to compile:
 * with them all in every material, the first frame took 4.5 s longer to compile (D3D, 2026-12-05).
 */
function windBranches(perObject, mode) {
  const has = (...modes) => (perObject || modes.includes(mode) ? 1 : 0);
  const M = MODE;
  return [
    `#define WIND_CURTAIN ${has(M.curtain)}`,
    `#define WIND_CLOTH ${has(M.cloth)}`,
    `#define WIND_FLAG ${has(M.flag)}`,
    `#define WIND_BANNER ${has(M.banner)}`,
    `#define WIND_VINE ${has(M.vine)}`,
    `#define WIND_GRASS ${has(M.grass)}`,
    `#define WIND_PLANT ${has(M.wood, M.cards, M.crown, M.palm)}`,
  ].join('\n');
}

/**
 * GLSL: `vec3 windMove(vec3 p)`, the object-space move of an object-space point `p`, and
 * `vec2 windCornerOf(vec2 corner)`, a leaf card's corner turned on its stalk (after windMove).
 * How the object moves (windMode, windKind, windParts) is a uniform of its material, or, in a
 * material that draws every object (`perObject`: the ink's), an attribute of the object's geometry.
 * `mode`: the material's (windBranches).
 */
const windGlsl = (perObject, mode = 0) => /* glsl */ `
${windBranches(perObject, mode)}
uniform float windOn;
uniform float windClock;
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
// slider's: now, then kept ${f(1 / W.slider.rate)} s apart; the sine's: one period.
uniform sampler2D windTex;
attribute vec4 windRoot; // the plant's base (object space) and height (object units)
attribute vec4 windLimb; // the limb this point swings with: its joint (object space) and length (object units); length 0: none
attribute vec4 windTwig; // and its twig
attribute float windFree; // a fabric's: m this point moves in a full push (0 where it rests on something)
${perObject ? 'attribute float windCode;\nfloat windMode;\nvec4 windKind;\nvec2 windParts;' : 'uniform float windMode;\nuniform vec4 windKind;\nuniform vec2 windParts;'} // plants: bend, natural, branch, lag; vine: top, sway, lag; grass: -, sway, shiver. Parts: limbs, twigs
float windTurn; // a card's turn on its stalk (rad), and how far edge-on (share of its width): set by windMove
float windFlip;
float windHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
// Where in windTex a place \`along\` m downwind reads, lag s late (a texel, with its fraction).
float windIndex(float along, float lag) {
  float i;
  if (windSine < 0.5) i = max((clamp((along - windFrom) / ${f(W.speed)}, 0.0, ${f(W.slider.upTo)}) + lag) * ${f(W.slider.rate)} - windHistFrac, 0.0);
  else i = fract((windClock - along / ${f(W.speed)} - lag) / ${f(W.breeze.period)}) * ${HIST}.0;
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
// A branch (a limb, a twig, a frond, a cane, a sprig; \`jl\` its joint in object space and its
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
// The curtains, in the room's own space (PLAN), and the valances over the back windows (windKind.x
// 1). Each swings as a spring (a pendulum about its length: in, a little past, and back). A back
// window's sheer is held at the rod and tied back at the tie: above the tie it bellies into the
// room; below it the tail swings in, and along the window as the wind blows, its hem lifting.
// The side window's hangs loose on the right wall (x = room.x1), on the lee side: it bellies and
// swings in from its rod, less. Ripples run down the folds, and the cloth flutters at the top of a
// strong push. All times the Curtains slider.
#if WIND_CURTAIN
vec3 windCurtain(vec3 p, vec3 w, float gain) {
  float k = gain * windCurtains;
  if (k <= 0.0) return vec3(0.0);
  vec2 sp = windSpring(w.xz, 0.15, ${f(springOf(C.hz))});
  float swing = windFloor(sp.x) * k;
  float stir = windStir(swing, sp.y * k);
  float t = windClock;
  float a = dot(p.xz, vec2(1.3, 1.1));
  if (windKind.x > 0.5) {
    // A valance: held along its top; its hem stirs into the room.
    float hem = clamp((${f(Wn.valance[1])} - p.y) / ${f(Wn.valance[1] - Wn.valance[0] + 0.025)}, 0.0, 1.0);
    return vec3(0.0, 0.0, 1.0) * ${f(C.valance)} * hem * hem * (swing + 0.5 * stir * windNoise(${f(TAU * 0.6)} * t + a, 0.3));
  }
  float onSide = step(${f(ROOM.x1 - 0.3)}, p.x);
  float top = mix(${f(Wn.valance[0] + 0.02)}, ${f(Wn.y1 + 0.05)}, onSide);
  float bottom = mix(0.05, ${f(SIDE.y0 + 0.02)}, onSide);
  float hold = mix(${f(Wn.tie)}, top, onSide); // the tail hangs from the tie-back, or the side window's rod
  // The belly: none at the rod and at the tie (the side window's: at the rod and the hem).
  float belly = sin(${f(Math.PI)} * clamp((top - p.y) / (top - mix(${f(Wn.tie)}, bottom, onSide)), 0.0, 1.0));
  float tail = clamp((hold - p.y) / (hold - bottom), 0.0, 1.0);
  if (belly + tail <= 0.0) return vec3(0.0);
  vec2 wd2 = normalize(uWind);
  vec3 wd = normalize(windToLocal(modelMatrix, vec3(wd2.x, 0.0, wd2.y)));
  vec3 into = mix(vec3(0.0, 0.0, 1.0), vec3(-1.0, 0.0, 0.0), onSide);
  vec3 along = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), onSide);
  float reach = pow(tail, 1.3); // the tail curves: the hem swings most
  vec3 o = (into * (${f(C.billow)} * (0.6 + 0.4 * max(dot(wd, into), 0.0)) * reach + ${f(C.balloon)} * belly)
    + along * ${f(C.drift)} * dot(wd, along) * reach
    + vec3(0.0, ${f(C.lift)}, 0.0) * tail * tail) * swing;
  float now = windAt(w.xz, 0.0) * gain;
  float ripple = sin(${f(TAU / C.period)} * t - (top - p.y) * 2.5 + a);
  float flutter = smoothstep(${f(C.flutterFrom)}, 1.0, now) * (0.6 * sin(t * 31.0 + p.y * 9.0 + a * 7.0) + 0.4 * sin(t * 23.0 + p.x * 13.0 + p.z * 11.0));
  o += (into * ${f(C.ripple)} * stir * ripple + (into * 0.7 + along * 0.3) * ${f(C.flutter)} * windCurtains * flutter) * min(belly + tail, 1.0);
  return o * mix(1.0, ${f(C.side)}, onSide);
}
#endif
// 1 in the room (PLAN.room), 0 outside it.
float windInside(vec3 R) {
  return step(${f(ROOM.x0)}, R.x) * step(R.x, ${f(ROOM.x1)}) * step(${f(ROOM.z0)}, R.z) * step(R.z, ${f(ROOM.z1)});
}
// In the room the wind through the back windows weakens away from them.
float windIndoor(vec3 R) {
  return mix(1.0, mix(1.0, ${f(IN.keep)}, smoothstep(0.0, ${f(IN.over)}, R.z - ${f(ROOM.z0)})), windInside(R));
}
// Into the room on the wind (world): the air comes in through the back windows and on downwind.
vec3 windIntoRoom(vec3 wd3) { return normalize(wd3 + vec3(0.0, 0.0, 1.0)); }
vec3 windMove(vec3 p) {
  windTurn = 0.0;
  windFlip = 0.0;
  ${perObject ? `int c = int(windCode + 0.5);
  if (c == 0) return vec3(0.0); // a still object: most of what the ink draws
  windMode = 0.0;
  windKind = vec4(0.0);
  windParts = vec2(0.0);
${LOOKUP_GLSL}` : ''}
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
  #if WIND_CLOTH
  if (windMode > 7.5 && windMode < 8.5) {
    // A fabric in the room (house/fabrics.js): its free parts (windFree, m in a full push) move
    // into the room on the wind and lift a little, with a light flap to and fro, as a spring.
    if (windFree <= 0.0) return vec3(0.0);
    vec2 sp = windSpring(w.xz, 0.1, ${f(springOf(CL.hz))});
    float push = windFloor(sp.x) * gain * windCurtains;
    float flap = ${f(CL.flap)} * push * windStir(push, sp.y * gain) * windNoise(${f(TAU * CL.rate)} * t + dot(w, vec3(2.1, 1.3, 1.7)), 0.37);
    o = (windIntoRoom(wd3) * (push + flap) + vec3(0.0, ${f(CL.up)}, 0.0) * push) * windFree;
    return windToLocal(m, o);
  }
  #endif
  #if WIND_FLAG
  if (windMode > 8.5 && windMode < 9.5) {
    // A flag (riverside/forecourt.js; uv: 2 x the flag's number + s, s from the pole 0 .. its free
    // end 1; t from its top 0 .. its foot 1). It rests drooping downwind, its foot drawn in to
    // (1 - droop) of its length: the wind lifts it out level and sends waves along it, bigger at
    // the free end.
    float s = uv.x - 2.0 * floor(uv.x * 0.5);
    if (s <= 0.0) return vec3(0.0);
    float ft = uv.y;
    vec2 sp = windSpring(w.xz, 0.0, ${f(springOf(FL.hz))});
    float push = windFloor(sp.x) * gain;
    float fly = smoothstep(0.05, ${f(FL.flyAt)}, push);
    float ph = fract(floor(uv.x * 0.5) * 0.37); // each flag its own
    // A calm wave and a fast one, mixed by the push (a rate that changed with the push would make
    // the wave race as it changed: its phase is the rate times all the time so far).
    float along = ${f(TAU * FL.waves)} * s + ph * ${f(TAU)} + ft * 0.8;
    float wave = mix(sin(along - ${f(TAU * FL.rate)} * t), sin(along - ${f(TAU * (FL.rate + FL.faster))} * t + 1.3), smoothstep(0.0, 1.0, push));
    o = wd3 * ${f(FORECOURT.flags.flag[0] * FORECOURT.flags.droop)} * s * ft * fly // out to its full length
      + side * ${f(FL.wave * FORECOURT.flags.flag[0])} * s * (0.3 + 0.7 * push) * wave
      + vec3(0.0, ${f(0.25 * FORECOURT.flags.flag[1])}, 0.0) * ft * s * fly; // its foot lifts as it flies out
    return windToLocal(m, o);
  }
  #endif
  #if WIND_BANNER
  if (windMode > 9.5 && windMode < 10.5) {
    // A banner on the bridge's railing (bridge.js; uv: s across 0 .. 1, t from its top 0 .. its
    // hem 1): tied along the top, its hem bellies out with the wind across it and flutters.
    float ft = uv.y;
    if (ft <= 0.0) return vec3(0.0);
    vec3 n = (m * vec4(normal, 0.0)).xyz; // its face (it is two-sided: either way round)
    n = normalize(vec3(n.x, 0.0, n.z) + vec3(1e-4, 0.0, 0.0));
    float now = windAt(w.xz, 0.0) * gain;
    float ph = windHash(floor(w * 0.8));
    float flutter = windNoise(${f(TAU * BN.rate)} * t * (0.8 + 0.4 * ph) + uv.x * 2.0, ph);
    o = n * (${f(BN.belly)} * dot(wd3, n) * now + ${f(BN.flutter)} * (0.3 + 0.7 * now) * flutter) * ft * ft;
    return windToLocal(m, o);
  }
  #endif
  #if WIND_VINE
  if (windMode > 3.5 && windMode < 4.5) {
    // A vine, held at its top: it swings downwind with the wind there like a pendulum (its spring),
    // each strand on its own (its own phase) and later further down it, so a swing runs down the
    // strand; its leaves flip on their petioles.
    float hold = clamp((windKind.x - local.y) / ${f(W.vine.length)}, 0.0, 1.0);
    if (hold <= 0.0) return vec3(0.0);
    float ph = windHash(floor(modelMatrix[3].xyz * 4.0)); // the whole vine's phase, or its strand's
    if (windLimb.w > 0.0) ph = windHash(windLimb.xyz + floor(modelMatrix[3].xyz * 4.0));
    vec2 sp = windSpring(w.xz, windKind.z + ${f(W.vine.down)} * hold, ${f(springOf(SP.vine))});
    float wind = windFloor(sp.x) * gain;
    float sway = windNoise(${f(TAU / 3.1)} * t * (0.85 + 0.3 * ph) - hold * ${f(W.vine.wave)}, ph);
    o = (wd3 * wind * windLean + side * 0.3 * sway * windStir(wind, sp.y * gain)) * windKind.y * hold * hold;
    vec3 leaf = vec3(0.0);
    #ifdef USE_INSTANCING
      // The leaf's own space: its petiole at the origin, the blade along +y, facing +z (leaf.js).
      float s = windShake(windAt(w.xz, 0.0) * gain) * (0.4 + 0.6 * hold);
      if (s <= 0.0) return windToLocal(m, o);
      float hs = windHash(instanceMatrix[3].xyz);
      float fa = ${f(W.vine.flip)} * s * sin(t * ${f(L.rate * TAU)} * (0.75 + 0.5 * hs) + hs * ${f(TAU)});
      float ta = ${f(W.vine.twist)} * s * sin(t * ${f(L.rate * TAU * 0.8)} * (0.7 + 0.6 * fract(hs * 7.13)) + hs * 17.0);
      vec3 q = vec3(p.x, p.y * cos(fa) - p.z * sin(fa), p.y * sin(fa) + p.z * cos(fa));
      q = vec3(q.x * cos(ta) + q.z * sin(ta), q.y, -q.x * sin(ta) + q.z * cos(ta));
      leaf = q - p;
    #endif
    return windToLocal(m, o) + leaf;
  }
  #endif
  #if WIND_GRASS
  if (windMode > 2.5 && windMode < 3.5) {
    // Grass: unit blades, root 0 .. tip 1. The tip leans with the wind at the blade, and shivers in a strong push.
    float hold = p.y;
    if (hold <= 0.0) return vec3(0.0);
    float wind = windAt(w.xz, 0.05) * gain;
    float shiver = windShake(wind);
    if (shiver > 0.0) {
      float hs = windHash(floor(m[3].xyz * 8.0));
      shiver *= sin(t * ${f(L.rate * TAU * 1.3)} * (0.8 + 0.4 * hs) + hs * ${f(TAU)});
    }
    o = (wd3 * windKind.y * wind * min(windLean, ${f(W.grass.leanUpTo)}) + (side * 0.7 + wd3 * 0.3) * windKind.z * shiver) * length(m[1].xyz) * hold * hold;
    return windToLocal(m, o);
  }
  #endif
  #if WIND_PLANT
  // A plant, from its own base (windRoot): world base R, height H, how high up this point is (h).
  vec3 R = (modelMatrix * vec4(windRoot.xyz, 1.0)).xyz;
  float H = max(windRoot.w * length(modelMatrix[1].xyz), 0.3);
  float h = clamp((w.y - R.y) / H, 0.0, 1.0);
  gain *= windIndoor(R);
  if (h <= 0.0) {
    // Below its base: a strand trailing from a plant in the room (the pothos on the window ledge
    // and on the stand). Held where it leaves the pot, it swings into the room as a vine does,
    // the tip the most and later, each strand a little out of step with the next. (The ledge's
    // trough stands in the wall, just behind the room's box: 0.15 m more counts.)
    float hang = windInside(R + vec3(0.0, 0.0, 0.15)) * clamp((R.y - w.y) / ${f(IN.hang)}, 0.0, 1.0);
    if (hang <= 0.0) return vec3(0.0);
    float ph = windHash(floor(R * 10.0));
    vec2 sp = windSpring(R.xz, windKind.w + ${f(W.vine.down)} * hang, ${f(springOf(SP.vine))});
    float swing = windFloor(sp.x) * gain;
    float sway = windNoise(${f(TAU / 3.1)} * t * (0.85 + 0.3 * ph) - hang * ${f(W.vine.wave)} + dot(w.xz, vec2(7.1, 5.3)), ph);
    o = (windIntoRoom(wd3) * swing + side * 0.3 * sway * windStir(swing, sp.y * gain)) * ${f(IN.swing)} * hang * hang;
    return windToLocal(m, o);
  }
  float far =1.0 + ${f(W.far.boost)} * smoothstep(${f(W.far.from)}, ${f(W.far.to)}, distance(R, cameraPosition));
  float bend = windKind.x * H * far; // m the top moves in a full push
  float ph = windHash(floor(R * 10.0));
  float period = 1.6 + 0.45 * sqrt(H); // its own sway: big plants slower
  // Main bending: the plant's spring, read later the higher up this point is (the push runs up
  // the plant), downwind, with its own light sway about that.
  vec2 sp = windSpring(R.xz, windKind.w * sqrt(H) * (${f(SP.up)} + ${f(1 - SP.up)} * h), windSpringOf(H));
  float lean = windFloor(sp.x) * gain;
  float stir = windStir(lean, sp.y * gain);
  float own = windNoise(${f(TAU)} * t / period, ph);
  o = (wd3 * lean * windLean + (wd3 * 0.3 + side * 0.6) * windKind.y * own * (0.3 + 0.7 * lean)) * bend * h * h;
  // Its branches, each on its own; a plant without (the far crowns): its parts out of step by
  // where they sit round its axis.
  if (windLimb.w > 0.0) o += windBranch(local, w, windLimb, vec4(vec3(${f(LIMB.press)}, ${f(LIMB.flap)}, ${f(LIMB.swing)}) * windParts.x * far, ${f(LIMB.rate)}), lean, stir, wd3, t);
  if (windTwig.w > 0.0) o += windBranch(local, w, windTwig, vec4(vec3(${f(TWIG.press)}, ${f(TWIG.flap)}, ${f(TWIG.swing)}) * windParts.y * far, ${f(TWIG.rate)}), lean, stir, wd3, t);
  if (windLimb.w <= 0.0 && windTwig.w <= 0.0) {
    vec2 rad = (w.xz - R.xz) / (0.5 * H);
    float r = min(length(rad), 1.0);
    float br = sin(${f(TAU)} * t / (period * 0.55) + dot(rad, vec2(2.3, 1.7)) * 1.5 + ph * 3.0 + h * 2.0);
    o += (wd3 * 0.6 + vec3(0.0, 0.4, 0.0)) * br * windKind.z * bend * r * h * (0.3 + 0.7 * lean);
  }
  // Keep the length from the base: a bend, not a stretch.
  vec3 rel = w - R;
  float len = length(rel);
  if (len > 1e-3) o = normalize(rel + o) * len - rel;
  // The leaves (cards, the nipah's leaflets, the far crowns' edges): only where the wind is strong
  // now, most on the outside facing the wind.
  if (windMode > 1.5) {
    float here = windAt(w.xz, 0.0) * gain;
    vec3 outward = w - (R + vec3(0.0, 0.6 * H, 0.0));
    float facing = 0.5 - 0.5 * dot(normalize(outward.xz + vec2(1e-4, 0.0)), wd);
    float s = windShake(here) * (0.25 + 0.75 * clamp(length(outward) / (0.5 * H), 0.0, 1.0)) * (0.45 + 0.55 * facing);
    if (s <= 0.0) {
      // calm here: nothing shakes (and no more work)
    } else if (windMode < 2.5) {
      float hs = windHash(p);
      windTurn = ${f(L.turn)} * s * sin(t * ${f(L.rate * TAU)} * (0.75 + 0.5 * hs) + hs * ${f(TAU)});
      windFlip = ${f(L.flip)} * s * (0.5 + 0.5 * sin(t * ${f(L.rate * TAU * 0.8)} * (0.7 + 0.6 * fract(hs * 13.7)) + hs * 31.0));
    } else {
      bool palm = windMode > 6.5;
      float amp = palm ? ${f(W.ripple.palm)} : ${f(W.ripple.crown)} * far;
      float across = palm ? ${f(W.ripple.palmAcross)} : ${f(W.ripple.crownAcross)};
      vec3 dir = palm ? vec3(0.0, 0.7, 0.0) + wd3 * 0.3 : normalize(outward + vec3(0.0, 1e-4, 0.0));
      o += dir * amp * s * sin(t * ${f(L.rate * TAU)} + dot(w, vec3(1.3, 1.7, 1.1)) * across);
    }
  }
  return windToLocal(m, o);
  #else
  return o; // none of the plant's: nothing (the branch above returned)
  #endif
}
// A leaf card's corner (camera-facing cards: corner = its view-space offset from the card's
// centre, a turn and a size of (u, v) in -0.5..0.5, with uv = (u, v) + 0.5): turned on its stalk
// end (the card's bottom middle) by windTurn, and narrowed across by windFlip as it turns edge-on.
vec2 windCornerOf(vec2 c) {
  if (windTurn == 0.0 && windFlip == 0.0) return c;
  vec2 q = uv - 0.5;
  float d = max(dot(q, q), 1e-4);
  vec2 U = vec2(c.x * q.x + c.y * q.y, c.y * q.x - c.x * q.y) / d; // the card's across axis (its size and turn)
  vec2 V = vec2(-U.y, U.x); // and its length axis
  vec2 rel = U * q.x * (1.0 - windFlip) + V * (q.y + 0.5);
  float cs = cos(windTurn), sn = sin(windTurn);
  return -0.5 * V + vec2(rel.x * cs - rel.y * sn, rel.x * sn + rel.y * cs);
}
`;

/**
 * Patches a shader's main(): `position` (and the cards' `centre`) moved by windMove, and the
 * cards' `corner` turned on its stalk. In a built material (MeshStandardMaterial,
 * MeshToonMaterial) `transformed` is moved instead. `mode`: the material's (or every one: `perObject`).
 */
function patchVertex(shader, perObject = false, mode = 0) {
  const WIND_GLSL = windGlsl(perObject, mode);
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
  body = body.replace('float range = length(mv.xyz);', 'float range = length((modelViewMatrix * vec4(position, 1.0)).xyz);');
  shader.vertexShader = `${before}${WIND_GLSL}\nvoid main() {\n  vec3 windD = windMove(position);\n  vec3 windP = position + windD;${cards ? '\n  vec2 windC = windCornerOf(corner);' : ''}${body}`;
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
    if (vs.includes('attribute float ao;') && vs.includes('vWorld')) return 'crown'; // the far crown blobs (farTree.js)
    return null;
  }
  if (m.isMeshStandardMaterial || m.isMeshToonMaterial) {
    // The stems under the cards and the vines' stems (built materials, not shaders).
    let names = '';
    for (let o = object; o; o = o.parent) names += `${o.name}/`;
    if (/hanging vine|vine curtain/.test(names)) return 'vine';
    if (/bougainvillea/.test(names) && object.name.includes('stems')) return 'shrub';
    if (/nipah/.test(names) && object.name.includes('rachis')) return 'palm';
    if (object.name === 'flag') return 'flag'; // the forecourt's (riverside/index.js)
    if (object.name === 'bridge-flags') return 'banner';
  }
  return null;
}

/** The kind of wind a material of the room's plants takes (vegetation/stylised.js; null: none). */
function roomKindOf(m, object) {
  if (/pots$/.test(object.name)) return null; // the planters and the stand stay put
  if (m.isShaderMaterial) return m.vertexShader.includes('attribute vec2 corner') ? 'roomLeaf' : 'room';
  if (m.isMeshStandardMaterial || m.isMeshToonMaterial) return 'room';
  return null;
}

/**
 * Per vertex of a fabric's mesh (world space, house/fabricLoader.js): m it moves in a full push
 * (WIND_LOOK.cloth). Nothing where it rests on the piece it lies on (within `touch` m of a solid
 * part, house/drape.js); then more the further along the cloth it hangs from there. The songket
 * over the window rail moves only on the room's side.
 */
function clothFreedom(geometry, place, touch = CL.touch) {
  const onWindow = place.on.startsWith('window');
  const near = pieceDistance(place.on);
  const pos = geometry.attributes.position;
  const n = pos.count;
  // The cloth's points, joined where two copies sit at one place (a fold's layers meet its round).
  const id = new Int32Array(n);
  const at = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1000)}:${Math.round(pos.getY(i) * 1000)}:${Math.round(pos.getZ(i) * 1000)}`;
    if (!at.has(k)) at.set(k, at.size);
    id[i] = at.get(k);
  }
  const m = at.size;
  const xyz = new Float32Array(m * 3);
  for (let i = 0; i < n; i++) xyz.set([pos.getX(i), pos.getY(i), pos.getZ(i)], id[i] * 3);
  const links = Array.from({ length: m }, () => []);
  const index = geometry.index.array;
  for (let t = 0; t < index.length; t += 3) {
    for (const [a, b] of [[index[t], index[t + 1]], [index[t + 1], index[t + 2]], [index[t + 2], index[t]]]) {
      const [p, q] = [id[a], id[b]];
      if (p === q) continue;
      const d = Math.hypot(xyz[p * 3] - xyz[q * 3], xyz[p * 3 + 1] - xyz[q * 3 + 1], xyz[p * 3 + 2] - xyz[q * 3 + 2]);
      links[p].push(q, d);
      links[q].push(p, d);
    }
  }
  // How far along the cloth each point hangs from where it touches (Dijkstra, from every touch).
  // In doubles: kept as floats, a sum a hair under the rounded value counted as shorter, and on a
  // grid's many paths of all but equal length the walk doubled at every step (the page froze).
  const far = new Float64Array(m).fill(Infinity);
  const local = new Float32Array(m); // where it is in the piece's own frame: z, + into the room
  const heap = [];
  const push = (d, p) => {
    heap.push([d, p]);
    for (let c = heap.length - 1; c > 0; ) {
      const up = (c - 1) >> 1;
      if (heap[up][0] <= heap[c][0]) break;
      [heap[up], heap[c]] = [heap[c], heap[up]];
      c = up;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let c = 0; ; ) {
        const l = 2 * c + 1, r = l + 1;
        let s = c;
        if (l < heap.length && heap[l][0] < heap[s][0]) s = l;
        if (r < heap.length && heap[r][0] < heap[s][0]) s = r;
        if (s === c) break;
        [heap[s], heap[c]] = [heap[c], heap[s]];
        c = s;
      }
    }
    return top;
  };
  for (let p = 0; p < m; p++) {
    const { distance, z } = near(xyz[p * 3], xyz[p * 3 + 1], xyz[p * 3 + 2]);
    local[p] = z;
    if (distance <= touch) {
      far[p] = 0;
      push(0, p);
    }
  }
  while (heap.length) {
    const [d, p] = pop();
    if (d > far[p]) continue;
    const l = links[p];
    for (let j = 0; j < l.length; j += 2) {
      const q = l[j], e = d + l[j + 1];
      if (e < far[q]) {
        far[q] = e;
        push(e, q);
      }
    }
  }
  const free = new Float32Array(n);
  let most = 0;
  const { window: W8, room: R8 } = CL;
  for (let i = 0; i < n; i++) {
    const p = id[i];
    const along = Number.isFinite(far[p]) ? far[p] : 0; // a piece cut off from every touch: still
    free[i] = onWindow
      ? W8.move * Math.pow(Math.min(along / W8.reach, 1), 1.3) * THREE.MathUtils.smoothstep(local[p], -0.03, 0)
      : Math.min(R8.swing * along, R8.most);
    most = Math.max(most, free[i]);
  }
  geometry.setAttribute('windFree', new THREE.BufferAttribute(free, 1));
  return most;
}

/**
 * Gives a mover's geometry the branch attributes its shader reads (a plant's `windLimb` and
 * `windTwig`, a vine's `windLimb`) where its generator made none: zeros, no branch. Not left to
 * the material's defaultAttributeValues: three sets those only when it first binds a geometry to
 * a program, and WebGL keeps one such value per attribute slot for every program, so another
 * program's (the ink's) came through in its place. The room's plants, which have no branches,
 * were thrown sideways and their ink stayed behind (the user, 2026-12-05: "great but some issues").
 */
function giveBranches(o) {
  const g = o.geometry;
  const kind = o.userData.windKind;
  if (!g?.attributes.position || !kind) return;
  const names = ROOTED.has(kind) ? ['windLimb', 'windTwig'] : kind.startsWith('vine') ? ['windLimb'] : [];
  for (const name of names) if (!g.attributes[name]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
}

/**
 * Gives each rooted mover's geometry its `windRoot` (the plant's base and height, in the mesh's own
 * space), unless it has one (vegetation/stylised.js bakes one per copy). Meshes that share a
 * `userData.windPlant` (on them or an ancestor: the garden's bushes, garden.js) are one plant, so
 * stems and leaves bend as one; any other mesh is a plant of its own.
 */
function giveRoots(movers, kinds) {
  const plants = new Map(); // key -> { box, meshes }
  for (const o of movers) {
    if (!ROOTED.has(kinds.get(o)) || o.isInstancedMesh || !o.geometry?.attributes.position) continue;
    if (o.geometry.attributes.windRoot) continue;
    let key = o.uuid;
    for (let a = o; a; a = a.parent) {
      if (a.userData.windPlant != null) {
        key = `plant:${a.userData.windPlant}`;
        break;
      }
    }
    if (!plants.has(key)) plants.set(key, { box: new THREE.Box3(), meshes: [] });
    const p = plants.get(key);
    o.geometry.computeBoundingBox();
    p.box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
    p.meshes.push(o);
  }
  const root = new THREE.Vector3();
  const axis = new THREE.Vector3();
  for (const { box, meshes } of plants.values()) {
    for (const o of meshes) {
      if (o.geometry.attributes.windRoot) continue; // a geometry shared with a mesh already done
      root.set((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
      o.worldToLocal(root);
      const height = (box.max.y - box.min.y) / axis.setFromMatrixColumn(o.matrixWorld, 1).length();
      const n = o.geometry.attributes.position.count;
      const a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) a.set([root.x, root.y, root.z, height], i * 4);
      o.geometry.setAttribute('windRoot', new THREE.BufferAttribute(a, 4));
    }
  }
}

/**
 * Adds the wind to the plants under `roots` (the outside's), the room's plants under `room`, and
 * the `curtains` and `valances` meshes, once, after the scene is made (scene/index.js); the room's
 * fabrics come later (addCloth). `river` is the water's uniforms (uWind: the way it
 * blows; uWindStrength: how hard), shared so both move as one, and `setRiver(strength)`, which
 * the slider drives. `control` is { sine, strength, lean }: the sine, or the slider at `strength` (0..1);
 * `lean` multiplies how far the plants lean in a full push (the Lean slider); `pickup` (0..1) is the
 * Pick-up slider (how quickly the push builds up); `curtains` (0..2) the Curtains slider.
 * Returns { stats, update(t), set(on), setControl(control), strengthAt(x, z), way(), window,
 * patchOverrides(materials), addCloth(meshes), dispose() } (strengthAt, way and window: for the
 * leaf bits, leafBits.js).
 */
export function applyWind({ roots, room = null, curtains, valances = null, river, setRiver, on, control = { sine: true, strength: 0.5, lean: 1, pickup: 0, curtains: 1 } }) {
  const P = W.pickup;
  const pickup = { follow: P.follow[0], rise: P.rise[0], table: null }; // table: the rise the sine's table was worked out for
  // The wind over time, for the shaders (windTex): row 0 the strength, then each spring's lean and speed.
  const data = new Float32Array(HIST * ROWS * 4);
  const tex = new THREE.DataTexture(data, HIST, ROWS, THREE.RGBAFormat, THREE.FloatType);
  const springs = HZ.map((hz) => ({ w: TAU * hz, x: control.strength, v: 0 }));
  const shared = {
    windOn: { value: on ? 1 : 0 },
    windClock: { value: 0 },
    uWind: river.uWind,
    uWindStrength: river.uWindStrength,
    windSine: { value: control.sine ? 1 : 0 },
    windLean: { value: control.lean ?? 1 },
    windLagScale: { value: 1 },
    windFrom: { value: 0 },
    windHistFrac: { value: 0 },
    windTex: { value: tex },
    windCurtains: { value: control.curtains ?? 1 },
  };
  const texel = (row, i) => (row * HIST + i) * 4;
  // A spring's step towards strength u (semi-implicit Euler: steady at these small steps).
  const step = (sp, u, dt) => {
    sp.v += (sp.w * sp.w * (u - sp.x) - 2 * SP.damping * sp.w * sp.v) * dt;
    sp.x += sp.v * dt;
  };
  // The slider's: the strength and the springs now, in texel 0.
  const live = (u) => {
    data.set([u, 0, 0, 1], texel(0, 0));
    springs.forEach((sp, k) => data.set([sp.x, sp.v, 0, 1], texel(1 + k, 0)));
    tex.needsUpdate = true;
  };
  // At rest at strength u: every texel, and the springs.
  const settle = (u) => {
    for (const sp of springs) {
      sp.x = u;
      sp.v = 0;
    }
    for (let row = 0; row < ROWS; row++) for (let i = 0; i < HIST; i++) data.set([u, 0, 0, 1], texel(row, i));
    tex.needsUpdate = true;
    pickup.table = null;
  };
  // The sine's push at a share `ph` of its period: it builds up over `rise` s and eases back over
  // the rest of the period (at half the period, the plain sine).
  const push = (ph, rise) => {
    const r = THREE.MathUtils.clamp(rise / W.breeze.period, 0.02, 0.98);
    const x = ph < r ? ph / r : 1 - (ph - r) / (1 - r);
    return W.breeze.base + (1 - W.breeze.base) * (0.5 - 0.5 * Math.cos(Math.PI * x));
  };
  // The sine's one period: its push, and each spring once it keeps time with the beat (after 4 periods).
  const sineTable = (rise) => {
    const sub = 8;
    const steps = HIST * sub;
    const dt = W.breeze.period / steps;
    for (let i = 0; i < HIST; i++) data.set([push(i / HIST, rise), 0, 0, 1], texel(0, i));
    springs.forEach((s, k) => {
      const sp = { w: s.w, x: W.breeze.base, v: 0 };
      for (let n = 0; n < steps * 5; n++) {
        const i = n - steps * 4;
        if (i >= 0 && i % sub === 0) data.set([sp.x, sp.v, 0, 1], texel(1 + k, i / sub));
        step(sp, push((n % steps) / steps, rise), dt);
      }
    });
    tex.needsUpdate = true;
    pickup.table = rise;
  };
  // The slider: its strength (`target`), the strength the wind has reached (`now`), the river's own
  // strength to go back to with the sine, and the window (the push reaches it at once).
  const slide = { target: control.strength, now: control.strength, last: null, kept: null, river: true, riverAt: river.uWindStrength.value };
  curtains?.updateWorldMatrix(true, false);
  const atWindow = curtains ? new THREE.Box3().setFromObject(curtains).getCenter(new THREE.Vector3()) : new THREE.Vector3();
  const setControl = ({ sine, strength, lean, pickup: p, curtains: c }) => {
    if (typeof lean === 'number') shared.windLean.value = lean;
    if (typeof c === 'number') shared.windCurtains.value = Math.max(0, c);
    if (typeof p === 'number') {
      pickup.rise = windRise(p);
      shared.windLagScale.value = THREE.MathUtils.lerp(P.lag[0], P.lag[1], p);
      pickup.follow = THREE.MathUtils.lerp(P.follow[0], P.follow[1], p);
    }
    if (typeof strength === 'number') slide.target = THREE.MathUtils.clamp(strength, 0, 1);
    const wasSine = shared.windSine.value > 0.5;
    shared.windSine.value = sine ? 1 : 0;
    if (sine && !wasSine) setRiver?.(slide.riverAt);
    if (!sine && wasSine) {
      slide.now = slide.target;
      slide.river = true;
      settle(slide.now);
    }
    if (sine && pickup.table !== pickup.rise) sineTable(pickup.rise);
  };
  settle(control.strength);
  setControl({ sine: control.sine, pickup: control.pickup ?? 0 });
  const seen = new Map(); // material -> its [mode, params]
  const kinds = new Map(); // material or object -> its kind
  const stats = { materials: 0, kinds: {} };
  // A mesh without these attributes reads these (the curtains, grass and vines need no root; no
  // branch: length 0; only a fabric is free).
  const defaults = { windRoot: [0, 0, 0, 1], windLimb: [0, 0, 0, 0], windTwig: [0, 0, 0, 0], windFree: [0] };
  const patch = (m, kind) => {
    const [mode, params, parts] = settings(kind);
    seen.set(m, [mode, params]);
    kinds.set(m, kind);
    const own = { windMode: { value: mode }, windKind: { value: params }, windParts: { value: parts } };
    chainCompile(m, `wind-${mode}`, (shader) => {
      Object.assign(shader.uniforms, shared, own);
      patchVertex(shader, false, mode);
    });
    m.defaultAttributeValues = { ...m.defaultAttributeValues, ...defaults };
    stats.materials++;
    stats.kinds[kind] = (stats.kinds[kind] ?? 0) + 1;
  };
  const movers = new Set();
  const walk = (root, kindFor) => {
    root?.updateMatrixWorld(true);
    root?.traverse((o) => {
      for (const m of [o.material].flat()) {
        if (!m) continue;
        if (seen.has(m)) {
          if (seen.get(m)) movers.add(o);
          continue;
        }
        const kind = kindFor(m, o);
        seen.set(m, null);
        if (!kind) continue;
        patch(m, kind);
        movers.add(o);
        const edge = m.userData.edge; // the bougainvillea's edge pass (materials.js)
        if (edge && !seen.has(edge)) patch(edge, kind);
      }
    });
  };
  for (const root of roots) walk(root, kindOf);
  walk(room, roomKindOf);
  for (const [mesh, kind] of [[curtains, 'curtain'], [valances, 'valance']]) {
    if (!mesh?.material || seen.has(mesh.material)) continue;
    patch(mesh.material, kind);
    movers.add(mesh);
  }
  // Each moving object remembers how it moves, for the materials that draw everything (the ink).
  const remember = (o) => {
    const kind = kinds.get([o.material].flat()[0]);
    o.userData.windKind = kind;
    kinds.set(o, kind);
    // Out of the room's AO (post/ao.js): it is worked out once while the view holds still, so a
    // moving vine left a grey copy of itself where it had been (the user: "a ghosting effect on
    // the vines"). What moves a centimetre or so stays in it.
    if (!KEEP_AO.has(kind)) o.userData.noAO = true;
  };
  movers.forEach(remember);
  giveRoots(movers, kinds);
  movers.forEach(giveBranches);
  stats.objects = movers.size;
  // The ink's per-vertex code for a mover (see patchOverrides).
  const code = (o) => {
    const g = o.geometry;
    if (!g?.attributes.position || g.attributes.windCode) return;
    g.setAttribute('windCode', new THREE.Uint8BufferAttribute(new Uint8Array(g.attributes.position.count).fill(CODES.indexOf(o.userData.windKind) + 1), 1));
  };
  let overridesPatched = false;

  return {
    stats,
    update(t) {
      shared.windClock.value = t;
      if (shared.windSine.value > 0.5) return;
      const S = W.slider;
      const dt = slide.last == null ? 0 : THREE.MathUtils.clamp(t - slide.last, 0, 0.1);
      slide.last = t;
      const before = slide.now;
      slide.now += (slide.target - slide.now) * (1 - Math.exp(-dt / (slide.target > slide.now ? pickup.follow : S.fall)));
      if (slide.river || Math.abs(slide.now - before) > 1e-5) setRiver?.(slide.now);
      slide.river = false;
      // The springs follow the strength, in steps of at most 1/240 s.
      const n = Math.ceil(dt * 240);
      for (let k = 1; k <= n; k++) for (const sp of springs) step(sp, before + ((slide.now - before) * k) / n, dt / n);
      // Keep the strength and the springs `rate` times a second (each row moves one texel along),
      // and the newest in texel 0 every frame.
      if (slide.kept == null || t - slide.kept > 1) slide.kept = t; // the first frame, or after a pause
      while (t - slide.kept >= 1 / S.rate) {
        slide.kept += 1 / S.rate;
        for (let row = 0; row < ROWS; row++) data.copyWithin(texel(row, 1), texel(row, 0), texel(row, HIST - 1));
      }
      live(slide.now);
      shared.windHistFrac.value = (t - slide.kept) * S.rate;
      const wd = river.uWind.value;
      shared.windFrom.value = (atWindow.x * wd.x + atWindow.z * wd.y) / Math.hypot(wd.x, wd.y) - S.near;
    },
    set: (v) => (shared.windOn.value = v ? 1 : 0),
    /** The wind's strength now at world (x, z), as the plants there feel it (0 calm .. 1 a full push; 0 with the wind off). */
    strengthAt(x, z) {
      if (!shared.windOn.value) return 0;
      if (shared.windSine.value < 0.5) return slide.now;
      const wd = river.uWind.value;
      const t = shared.windClock.value - (x * wd.x + z * wd.y) / Math.hypot(wd.x, wd.y) / W.speed;
      const ph = (((t / W.breeze.period) % 1) + 1) % 1;
      return push(ph, pickup.rise) * (W.gain[0] + W.gain[1] * river.uWindStrength.value);
    },
    /** The way the wind blows (world x, z; a Vector2, live). */
    way: () => river.uWind.value,
    /** The window (the middle of its curtains, world space). */
    window: atWindow,
    /** The Look panel's wind control: { sine } (the breeze by itself) or the slider's { strength } (0..1), the { lean } and the { pickup }. */
    setControl,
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
        // Still objects lack the attributes: they read these, code 0 (no move).
        m.defaultAttributeValues = { ...m.defaultAttributeValues, windCode: [0], ...defaults };
      }
      // Each moving object's geometry says how it moves, in a byte per vertex the ink reads (its
      // kind, CODES). Not a uniform set as each object is drawn: the ink draws every object with
      // this one material, and would upload its uniforms again between them.
      movers.forEach(code);
      overridesPatched = true;
    },
    /**
     * The room's fabrics (house/fabricLoader.js), once draped and before their shaders are
     * compiled: each stirs where it hangs free (clothFreedom). Returns { name: m at most }.
     */
    addCloth(meshes) {
      const most = {};
      for (const mesh of meshes) {
        const place = PLAN.fabrics.find((f) => `fabric-${f.name}` === mesh.name);
        if (!place || !mesh.geometry?.index) continue;
        most[place.name] = +clothFreedom(mesh.geometry, place).toFixed(3);
        if (!seen.has(mesh.material)) patch(mesh.material, 'cloth');
        movers.add(mesh);
        remember(mesh);
        // The songket over the window rail moves the most: out of the room's AO; the rest stay in it.
        if (!place.on.startsWith('window')) mesh.userData.noAO = false;
        if (overridesPatched) code(mesh);
      }
      stats.cloth = most;
      return most;
    },
    dispose: () => tex.dispose(), // the patched materials are the scene's
  };
}
