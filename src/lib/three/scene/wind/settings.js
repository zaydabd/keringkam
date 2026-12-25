// The wind's numbers (WIND_LOOK: one block per kind of mover, a design choice judged in the
// window shot), the Pick-up slider's rise, and the tables that say how each kind of mover moves.
// A plant's own numbers (its label, windLabel.js) are merged over its kind's (settings).

import * as THREE from 'three';
import { WIND_KINDS } from '../../windLabel.js';

export const WIND_LOOK = {
  // The control: the wind's strength over time, between `base` and 1, a push about every `period` s:
  // it builds up, eases back over `fall` times as long, then rests at `base` until the next. The
  // pushes differ (the user, 2026-12-23: "quick pushes but slow timing", "more variation"): a round of
  // them, each with its share of a full push and of the usual time to the next (these add up to one
  // each), their strengths told apart as much as `vary` says and the
  // times between them as much as `varyGap` (0 all the same .. 1 as here).
  breeze: {
    period: 6,
    base: 0.1,
    fall: 2.5,
    vary: 0.6,
    varyGap: 0.6,
    round: { strength: [1, 0.55, 0.85, 0.4, 0.7], gap: [1, 0.45, 1.9, 0.6, 1.05] },
  },
  // The opening's one push, seen from the window (the user, 2026-12-25: "lets the wind blow then die like the
  // sine ... then you go to the chair view"), the same at any time of day: out of a calm (`base`), up in `rise` s, down
  // `fall` times as long, and calm again before the camera leaves (stage/windowFirst.js GUST).
  opening: { period: 10, rise: 1.5, fall: 2, base: 0 },
  // Or the Look panel's slider (the user, 2026-12-04: "give me a slider for the wind"): it sets the
  // strength (0..1, 1 a full push) and the plants follow it, quickly as it rises (pickup.follow s)
  // and slowly as it falls (`fall` s). The strength is kept `rate` times a second for `keep` s, so the push still
  // travels downwind: it reaches the window `near` m downwind of it at once, places upwind at the
  // same moment, and places further downwind up to `upTo` s later.
  slider: { fall: 2.5, rate: 16, keep: 24, near: 3, upTo: 8 },
  // The Look panel's Pick-up slider (the user, 2026-12-04: "the wind picks up slowly"), p 0 (slow:
  // the plain sine) .. 1 (fast): the sine's push builds up in `rise` s (and eases back over the
  // rest of its period), the Wind strength slider's in `follow` s (a time constant), and each
  // plant answers `lag` times as late. Between the ends: windRise(p) and mix(a, b, p).
  pickup: { rise: [3, 0.5], curve: 1.32, follow: [0.5, 0.05], lag: [1, 0.35] },
  speed: 6, // m/s the push travels downwind (bands about speed × period apart)
  gain: [0.2, 1.6], // the sine's pushes, at the river's wind strength s (0..1, ?wind=): gain[0] + gain[1] * s, so 1 at the starting 0.5
  shake: [0.55, 1], // the leaves start to shake at this wind strength, and shake fully at this one
  far: { boost: 1, from: 30, to: 150 }, // m: plants this far from the eye lean up to (1 + boost) times more, so it shows from the window
  // Whole plants: the top moves `bend` × the plant's height (m) in a full push; `natural` its own
  // sway about that (share of the bend); `branch` the crown's parts out of step (share of the
  // bend); it answers the wind `lag` × √height s late.
  // `parts`: how much its limbs and twigs move, times `limb` and `twig` (below).
  tree: { bend: 0.05, natural: 0.25, branch: 0.3, lag: 0.35, parts: [1, 1] },
  shrub: { bend: 0.0125, natural: 0.3, branch: 0.35, lag: 0.2, parts: [0.8, 1] }, // the bougainvillea and the garden's bushes
  // Plants answer the wind as springs: the lean builds up, swings a little past and settles. A
  // plant h m tall sways at `plant` / sqrt(h) Hz (kept between `hz`: stiff, supple; the window's
  // bougainvillea about 0.7 Hz, a 10 m tree about 0.3), with `damping` (0.4: about 25% past after
  // a sudden push, a little past after the slider's). Worked out for `classes` springs between the
  // ends; each plant reads the two nearest. Its parts answer later the higher they are: the base at
  // `up` of the plant's lag, the top at all of it, so the push runs up the plant. The vines swing at
  // `vine` Hz (a pendulum about their length).
  spring: { hz: [1.6, 0.2], classes: 6, damping: 0.4, plant: 1.0, up: 0.35, vine: 0.67 },
  // Branches, after GPU Gems 3 ch. 6: each limb (a tree's main branches, a bush's canes)
  // and twig (the branches off a limb, which carry the leaves; a bush's sprigs)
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
  // (tied back at the tie, house/index.js): above the tie it bellies `balloon` m into the room; below it
  // the tail swings `billow` m into the room (more as the wind blows in) and `drift` m along the
  // window (times how much the wind blows that way), its hem lifting `lift` m. The side window's
  // (loose, on the lee wall) bellies and swings in, `side` as much. A `ripple` of m runs down the
  // folds every `period` s; above `flutterFrom` wind strength the cloth flutters by `flutter` m.
  // The valances' hems stir `valance` m into the room.
  curtain: {
    hz: 0.45,
    billow: 0.22,
    drift: 0.12,
    balloon: 0.12,
    lift: 0.06,
    most: 0.3, // never further into the room than this, nor along the window than the next, however strong the wind
    mostAlong: 0.12,
    behindValance: [0.05, 0.6], // nor further than this behind the valance, and this much more for each m below its hem
    ripple: 0.03,
    period: 2.6,
    flutter: 0.02,
    flutterFrom: 0.55,
    side: 0.6,
    valance: 0.012,
  },
  // The fabrics in the room (house/fabrics.js), times the Curtains slider: their free parts move
  // into the room on the wind and lift `up` of that, with a `flap` (share) to and fro at about
  // `rate` Hz, as a spring at `hz`. How free each point is: how far along the cloth it hangs from
  // where the cloth rests on something (house/clothHang.js). The songket over the window rail
  // is in the wind (`window`, and only on the room's side): it moves `move` m in a full push at
  // `reach` m along. The others hang in the room, mostly lying on their piece: what hangs off it
  // swings `swing` rad about where it leaves it (the hem the most), `most` m at most.
  cloth: {
    hz: 0.7,
    up: 0.3,
    flap: 0.35,
    rate: 0.9,
    window: { move: 0.07, reach: 0.8 },
    room: { swing: 0.12, most: 0.015 },
  },
  // The room's plants (house/index.js: the floor aglaonema, the table's Schismatoglottis, the satin
  // pothos on the stand): as the bushes, gentler.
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

export const W = WIND_LOOK;
/** The Pick-up slider (0 slow .. 1 fast): the s the sine's push takes to build up. */
export function windRise(p) {
  const [slow, fast] = W.pickup.rise;
  return fast + (slow - fast) * Math.pow(1 - THREE.MathUtils.clamp(p, 0, 1), W.pickup.curve);
}
/** The sine's shortest and longest time from one push to the next (s). */
export function windGaps(period, varyGap) {
  const { gap } = W.breeze.round;
  return [Math.min(...gap), Math.max(...gap)].map((g) => period * (1 + varyGap * (g - 1)));
}
export const f = (v) => v.toFixed(4);
// How a material moves (the shader's windMode): wood bends; leaf cards bend and turn; grass blades;
// hanging vines; curtains (and valances); the room's fabrics; the forecourt's flags; the bridge's banners.
export const MODE = {
  wood: 1,
  cards: 2,
  grass: 3,
  vine: 4,
  curtain: 5,
  cloth: 8,
  flag: 9,
  banner: 10,
};
export const PLANT = {
  tree: 'tree',
  treeLeaf: 'tree',
  shrub: 'shrub',
  shrubLeaf: 'shrub',
  room: 'room',
  roomLeaf: 'room',
};
export const MODE_OF = {
  tree: 'wood',
  treeLeaf: 'cards',
  shrub: 'wood',
  shrubLeaf: 'cards',
  vine: 'vine',
  vineLeaf: 'vine',
  grass: 'grass',
  curtain: 'curtain',
  valance: 'curtain',
  cloth: 'cloth',
  room: 'wood',
  roomLeaf: 'cards',
  flag: 'flag',
  banner: 'banner',
};

/**
 * The per-material settings: [mode, vec4 params, vec2 parts] for a kind; a plant's `own` numbers
 * (its label's: bend, natural, branch, lag, parts) over its kind's.
 */
export function settings(kind, own = {}) {
  const mode = MODE[MODE_OF[kind]];
  const p = W[PLANT[kind]] && { ...W[PLANT[kind]], ...own };
  if (p) return [mode, [p.bend, p.natural, p.branch, p.lag], p.parts];
  if (kind === 'grass') return [mode, [0, W.grass.sway, W.grass.shiver, 0], [0, 0]];
  if (kind.startsWith('vine')) return [mode, [W.vine.top, W.vine.sway, W.vine.lag, 0], [0, 0]];
  if (kind === 'valance') return [mode, [1, 0, 0, 0], [0, 0]]; // a curtain's, flagged
  return [mode, [0, 0, 0, 0], [0, 0]];
}
/** Kinds that bend from a plant's base (they need its `windRoot`). */
export const ROOTED = new Set(Object.keys(PLANT));
/** Kinds that move so little they stay in the room's AO (the rest leave it: see applyWind). */
export const KEEP_AO = new Set(['room', 'roomLeaf', 'valance']);

// The kinds by number, for the ink's per-vertex code (windCode, a byte read as 0..1: 0 is still): every kind a label
// can give (windLabel.js), then the room's plants' own two.
export const CODES = [...WIND_KINDS.filter((k) => k !== 'still'), 'room', 'roomLeaf'];

export const TAU = 6.2832;
export const HIST = Math.ceil((W.slider.keep * W.slider.rate) / 4) * 4; // the slider's kept samples (and the sine's per round): windTex's width
// The springs (WIND_LOOK.spring): their rates, stiff to supple, evenly apart on a log scale; which
// one (fractional, 0 .. classes - 1) sways at `hz`; and the rows of windTex (the strength, then each spring).
export const SP = W.spring;
export const NS = SP.classes;
export const HZ = Array.from({ length: NS }, (_, k) => SP.hz[0] * Math.pow(SP.hz[1] / SP.hz[0], k / (NS - 1)));
export const springOf = (hz) => (Math.log(SP.hz[0] / hz) / Math.log(SP.hz[0] / SP.hz[1])) * (NS - 1);
export const ROWS = 1 + NS;
// Where the curtains hang, the flags' size and the room's walls, for the shader before anything
// hands them over (and in a scene without them): nowhere.
export const NOWHERE = {
  curtain: { valance: [0, 0], tie: 0, rod: 0, top: 0, sideWall: 0, sideSill: 0, near: [0, 0, 0, 0] },
  flag: { length: 0, height: 0, droop: 0 },
  room: { x0: 0, x1: 0, z0: 0, z1: 0 },
};
