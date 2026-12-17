// Graphics settings: every number that trades picture for speed, in one place, and the presets the
// settings panel offers (components/Interior.svelte). createScene takes the settings at load
// and setQuality changes them while the page runs; only the texture detail needs a reload (the
// painted textures are made at load). The debug query switches (?dpr, ?maxpx, ?aores, ?aosamples,
// ?aa, ?paint, ?fabrics) still win over these. Measured costs: research/INTERIOR-NOTES.md, pass p1.

import { sceneOptions } from '../../../utils/urlOptions.js';

/**
 * The resolution: the most pixels a frame draws, whatever the screen, like a game's render
 * resolution. A screen with fewer pixels is drawn at its own resolution; one with more (a 2x
 * laptop, a 1440p or 4K monitor) is drawn at about this many and stretched to fill it. Native draws
 * every device pixel (up to MAX_PIXEL_RATIO).
 */
export const RESOLUTIONS = {
  // the Lightest preset's, for weak integrated GPUs (Intel UHD 620): a quarter of 1080p
  '540p': { label: '540p', pixels: 960 * 540 },
  '720p': { label: '720p', pixels: 1280 * 720 },
  '1080p': { label: '1080p', pixels: 1920 * 1080 },
  '1440p': { label: '1440p', pixels: 2560 * 1440 },
  native: { label: 'Native', pixels: 0 },
};

/** Device pixels a CSS pixel, at most (3x phones) and at least (the smallest budget on a big screen). */
export const MAX_PIXEL_RATIO = 3;
export const MIN_PIXEL_RATIO = 0.5;

/**
 * Stepping the resolution down while frames come slowly (scene/index.js paceResolution): measured on
 * frames where the view moved, `frames` of them with a median over `slowMs` step to the next ratio
 * in `steps`; an interval over `hiddenMs` is a hidden tab, not a pace.
 */
export const PACE = { steps: [2], frames: 60, slowMs: 24, hiddenMs: 1000 };

/**
 * Ambient occlusion (ao.js): the AO buffer's size against the drawing buffer, at most one AO pixel
 * a CSS pixel. The AO is worked out again only on frames where the view moves; `moving` is the
 * size on those frames where it differs: auto works it out at half a side while the view moves
 * and at full size on the first frame it holds still, so the still picture is full's.
 */
export const AO = { scale: { off: 0, half: 0.5, full: 1, auto: 1 }, moving: { auto: 0.5 }, samples: 24, denoiseRadius: 10 };

/** Shadow map sizes per light (texels a side). At high, the sky's map is about 2.3 mm a texel over the furniture. */
export const SHADOWS = {
  low: { sun: 1024, sky: 1024, side: 512 },
  high: { sun: 2048, sky: 2048, side: 1024 },
};

/**
 * Texture detail: the room's painted textures at twice their size on a drawing buffer of
 * `paintDetailFrom` device pixels a CSS pixel or more, and the fabrics' 2048 px photos after their
 * 512 px previews (`fabrics: 'full'`).
 */
export const TEXTURES = {
  low: { paintDetailFrom: Infinity, anisotropy: 4, fabrics: 'preview' },
  high: { paintDetailFrom: 1.5, anisotropy: 4, fabrics: 'full' },
};

/**
 * Outlines (the ink pass, toon.js): factors on the theme's ink (themes/interior.js ink). Full is
 * the drawing as designed. Light draws no lines on the view outside and the creases (lines where a
 * surface turns) at half strength: those two made most of the lines' movement as the view turns
 * (window -32%, near floor -16%, measured, research/INTERIOR-NOTES.md pass o1); the silhouettes,
 * plank seams, the hand's wobble and pressure stay (taking those away did not make the lines
 * steadier). Off draws no lines and skips the edge buffer, a second draw of the room; the paper
 * grain and the cool shadows stay.
 */
export const OUTLINES = {
  off: null,
  light: { farInk: 0, creases: 0.5, seams: 1, wobble: 1, pressure: 1 },
  full: { farInk: 1, creases: 1, seams: 1, wobble: 1, pressure: 1 },
};

/**
 * Moving shadows (stage/shadows.js): on, the shadows of what moves in the wind (the curtains, the
 * fabrics' loose ends, the plants) are drawn again every frame, for each light they cast for; off,
 * a light's shadows are drawn only when something changes (the time of day, the fabrics arriving),
 * so they stand still while the parts move.
 */

/** The settings the panel shows, in order, with their choices. */
export const OPTIONS = {
  resolution: { label: 'Resolution', values: Object.fromEntries(Object.entries(RESOLUTIONS).map(([k, v]) => [k, v.label])) },
  ao: { label: 'Ambient occlusion', values: { off: 'Off', half: 'Half', auto: 'Auto', full: 'Full' } },
  shadows: { label: 'Shadows', values: { low: 'Low', high: 'High' } },
  movingShadows: { label: 'Moving shadows', values: { off: 'Off', on: 'On' } },
  outlines: { label: 'Outlines', values: { off: 'Off', light: 'Light', full: 'Full' } },
  aa: { label: 'Anti-aliasing', values: { off: 'Off', auto: 'Auto', on: 'SMAA' } },
  textures: { label: 'Texture detail', values: { low: 'Low', high: 'High' }, reload: true },
  // The far bank's grass: Low draws the far blades with 2 triangles, not 6 (riverside/fur.js
  // FAR_FUR_LOD). `live`: changed as it is picked, nothing else redone.
  grassDetail: { label: 'Grass detail', values: { low: 'Low', high: 'High' }, live: true },
  // The far Kuching trees with blob crowns (vegetation/farTree.js), behind the shore row: off
  // hides them in the view and the river (the user, 2026-12-09; on by default).
  blobTrees: { label: 'Blob trees', values: { off: 'Off', on: 'On' }, live: true },
  // The trees and bushes never seen from inside the house (riverside/hiddenPlants.js) and the
  // bridge's unseen parts (riverside/bridgeSeen.js): on leaves them out of the view; their
  // reflections stay (the user, 2026-12-14: "make this a on off button").
  hiddenTrees: { label: 'Remove hidden trees', values: { off: 'Off', on: 'On' }, live: true },
  // The branches of the trees and bushes in the river's reflection (vegetation/stylised.js
  // setMirrorBranches): off leaves them out, the leaves stay (the user, 2026-12-15: "cut like
  // branches from the tree cut completely").
  mirrorBranches: { label: 'Reflected branches', values: { off: 'Off', on: 'On' }, live: true },
  // The outside plants' vertex data in fewer bytes (vegetation/stylised.js packAttributes): colour
  // and shade in 1 byte a number, facing in 1, the texture spot and card corner in 2, instead of 4;
  // the points and the wind's joints stay as they are. Less memory, very slightly less exact (the
  // user, 2026-12-15: "make it a on off to see the difference").
  compactPlants: { label: 'Compact plant data', values: { off: 'Off', on: 'On' }, reload: true },
  // For weak integrated GPUs (the Lightest preset, Intel UHD 620; the user, 2026-12-16). Takram's
  // clouds (post/takramClouds.js) cost the same at any resolution: kept, they are worked out only
  // after the view stops, then held and faded in; the painted sky shows while the view moves.
  // Baked, they are drawn into the sky once (and again for a new time of day or cloud cover), and
  // the time of day is one of BAKED_HOURS (the user, 2026-12-16: "for time of day only allow a few options").
  clouds: { label: 'Clouds', values: { live: 'Every frame', kept: 'Kept while still', baked: 'Baked into the sky' }, reload: true },
  // The river's mirror image (riverside/water.js): kept, it is drawn again only when the view moves.
  reflection: { label: 'River reflection', values: { live: 'Every frame', kept: 'Kept while still' }, reload: true },
  // The low presets' tree rules (the user, 2026-12-16, for the UHD 620): the user's detail groups
  // (riverside/treeZones.js), the plants never seen deleted (riverside/removedPlants.js), and the
  // lower details' leaf cards (tree.js LOW_CARDS, kuchingTree.js, pedada.js, farTree.js flecks). Off,
  // the trees are as they were before (the user: "when we go back to normal settings our original stuff is back to normal").
  treeGroups: { label: 'Tree groups', values: { off: 'Off', on: 'On' }, reload: true },
  // The glow's blur (post/bloom.js): levels halved (12 draws, the design) or quartered (6, a little coarser).
  glowSteps: { label: 'Glow', values: { halves: 'Fine', quarters: 'Fewer passes' }, reload: true },
  // The beams of sunlight in the room's air (post/sunRays.js): two passes.
  sunRays: { label: 'Sun rays', values: { off: 'Off', on: 'On' }, reload: true },
};

/**
 * The panel's sliders, in percent: how much of the river's reflection is drawn (riverside/index.js
 * setReflection). 100 is the reflection as designed (about 0.64 M triangles of lite trees and
 * bushes, 0.025 M of grass, 2026-12-08); lower drops whole copies or blades at random, 0 none.
 */
export const TREE_REACH = 400; // m: past the furthest detailed Kuching tree from the window (the scene's [flora] log, treeReach)
/** treeFurthest (0..100) as a tree's detail (tree.js createTree: 1 full, 0 the lite tree, -1 the lowest). */
export const treeDetailOf = (v) => v / 50 - 1;
const detailNote = (v) => (v === 100 ? 'Full detail.' : v === 50 ? "The river's copy." : v > 0 ? `${v}%.` : 'The lowest.');
export const SLIDERS = {
  reflectTrees: { label: 'Reflected trees and bushes', min: 0, max: 100, step: 5, note: (v) => (v > 0 ? `${v}% in the river.` : 'None in the river.') },
  // The share of the reflection's triangles drawn (style/mirrorTrim.js), the user's ask (2026-12-15:
  // "take out the items starting with the inside then out ... keep what resembles the item"): the
  // insides and backs of the plants' clumps and the thin poles go first; the solid pieces stay.
  reflectDetail: { label: 'Reflection detail', min: 0, max: 100, step: 1, release: true, note: (v) => (v === 100 ? 'The whole reflection.' : `${v}% of the reflection's triangles, the hidden ones first.`) },
  reflectGrass: { label: 'Reflected grass', min: 0, max: 100, step: 5, note: (v) => (v > 0 ? `${v}% in the river.` : 'None in the river.') },
  // The far bank's grass in the view (riverside/fur.js farFurGrass), the user's ask (2026-12-08).
  grassDensity: { label: 'Grass density', min: 0, max: 100, step: 5, note: (v) => (v > 0 ? `${v}% of the blades.` : 'No blades.') },
  // The Kuching trees' falloff (vegetation/stylised.js setTrees), the user's ask (2026-12-09: "the
  // further it is the less detail it has, on a linear gradient"): full detail up to treeFull m from
  // the window, then a straight line down to treeFurthest % at the furthest tree (50: the river's
  // lite copy; below it lower still, the user's ask "make the slider go lower": treeDetailOf). The far pink trees too (the user, 2026-12-10); not the trees by the stairs and our verge. `release`: applied when the
  // slider is let go (the trees are baked again), not while it is dragged.
  // The ink pass's plants (style/inkTrim.js), the user's ask (2026-12-10): the share of their parts
  // outlined, the ones hidden from the window first (the back and inside of each clump), the front last.
  inkDetail: { label: 'Outline detail', min: 0, max: 100, step: 10, note: (v) => (v === 100 ? 'Every part outlined.' : v > 0 ? `${v}% of the plants' parts, the hidden ones go first.` : 'No plant outlines.') },
  treeFull: { label: 'Full-detail trees up to', min: 0, max: TREE_REACH, step: 10, release: true, note: (v) => (v >= TREE_REACH ? 'Every tree full.' : `${v} m from the window.`) },
  // The trees left out of the falloff (by the stairs, our verge) and the bushes,
  // each at one detail (the same scale; the user, 2026-12-09: "make sliders first").
  keptTrees: { label: 'Stair and near trees', min: 0, max: 100, step: 10, release: true, note: (v) => detailNote(v) },
  // The user's main (green) group's detail, every bush in it (scene/index.js zones; was the bushes' own).
  bushDetail: { label: 'Main group detail', min: 0, max: 100, step: 5, release: true, note: (v) => detailNote(v) },
  treeFurthest: { label: 'Detail at the furthest', min: 0, max: 100, step: 10, release: true, note: (v) => (v === 50 ? "The river's copy at the furthest tree." : v > 0 ? `${v}% at the furthest tree.` : 'The lowest at the furthest tree.') },
  // The Kuching trees' branches by their size on screen (tree.js BRANCH_PX, vegetation/stylised.js setTrees), the
  // user's ask (2026-12-15: "make slider for branches then set it to zero"): 100 every branch as
  // modelled; lower leaves out the limbs and twigs under a pixel or two wide and gives the rest
  // fewer sides and rings, by their width on screen; 0 the most. The leaves are not touched.
  // Branches only on the trees near the window (the user, 2026-12-16: "priotize the brnaches only nearby.. and any far trees get cut"): the trees further have their leaves only.
  branchReach: { label: 'Branches up to', min: 0, max: TREE_REACH, step: 10, reload: true, note: (v) => (v >= TREE_REACH ? 'Every tree has its branches.' : `Trees past ${v} m from the window: leaves only.`) },
  // The leaves pulled closer into each clump (tree.js createTree `tight`), so none look as if they
  // float off the crown (the user, 2026-12-16); 0 as first designed. Not the river's copy.
  leafTight: { label: 'Leaf tightness', min: 0, max: 100, step: 10, reload: true, note: (v) => (v > 0 ? `${v}%: the outer leaves pulled in.` : 'As first designed.') },
  branchDetail: { label: 'Branch detail', min: 0, max: 100, step: 10, release: true, note: (v) => (v === 100 ? 'Every branch as modelled.' : v > 0 ? `${v}%: the thinnest branches on screen go.` : 'Only the branches you can see.') },
};

/**
 * The presets. High is the picture as designed, at up to 1080p, with the lighter outlines and the
 * AO at auto (full when the view holds still, half while it moves). Low has
 * no outlines (the edge buffer is skipped). anti-aliasing auto: SMAA below 2
 * device pixels a CSS pixel, off at 2 or more (the lines are 2 pixels wide there, and SMAA took 8%
 * of the sharpness at 2x, measured).
 */
/**
 * The Graphics panel's sections (GraphicsPanel.svelte), each with its settings in order and a short
 * note (the user, 2026-12-16: "group options together ... the settings are very messy"). Every
 * setting of OPTIONS and SLIDERS is in one of them (tests/qualitySliders.test.mjs).
 */
export const GROUPS = [
  { label: 'Screen', keys: ['resolution', 'aa', 'ao', 'outlines', 'inkDetail'], note: 'Resolution: the most pixels drawn; a bigger screen is stretched. Anti-aliasing Auto: off at 2× and above. Ambient occlusion Auto: half while the view moves, full when it stops. Outlines Light: no lines on the view outside, lighter creases. Outline detail: fewer outlined plant parts, the hidden ones first.' },
  { label: 'Light and sky', keys: ['shadows', 'movingShadows', 'clouds', 'sunRays', 'glowSteps'], note: 'Kept clouds are worked out once the view stops; baked ones are drawn into the sky, with a few times of day. Glow Fewer passes: a little coarser, half the draws.' },
  { label: 'River', keys: ['reflection', 'reflectTrees', 'reflectGrass', 'reflectDetail', 'mirrorBranches'], note: 'How much of the trees and grass the river mirrors. Kept: drawn again only when the view moves.' },
  { label: 'Trees', keys: ['treeGroups', 'keptTrees', 'bushDetail', 'treeFull', 'treeFurthest', 'branchReach', 'branchDetail', 'leafTight', 'blobTrees', 'hiddenTrees'], note: 'Tree groups: the detail groups drawn on the map, the plants never seen left out, coarser far leaves. Stair and near trees: the big tree in front at the left stair. Main group detail: the trees round the stairs; the groups behind step down from it to Detail at the furthest. Without groups, the far bank loses detail in a straight line from Full-detail trees up to the furthest. Blob trees: the simple trees far behind the shore row. Remove hidden trees: the parts never seen from the house (the river still shows them).' },
  { label: 'Grass', keys: ['grassDetail', 'grassDensity'], note: 'Grass detail Low: the far blades drawn simpler. Grass density: fewer blades, the rest drawn wider.' },
  { label: 'Memory', keys: ['textures', 'compactPlants'], note: 'Texture detail and compact plant data: less memory on the graphics card.' },
];

export const PRESETS = {
  // Lightest: Low for weak integrated GPUs (Intel UHD 620, 24 fps the aim): 540p, no anti-aliasing,
  // the clouds baked into the sky (a few times of day), the river's mirror kept while the view holds
  // still, no sun rays.
  lightest: { label: 'Lightest', resolution: '540p', ao: 'off', shadows: 'low', movingShadows: 'off', outlines: 'off', aa: 'off', textures: 'low', reflectTrees: 50, reflectGrass: 50, reflectDetail: 5, grassDetail: 'low', grassDensity: 50, inkDetail: 100, treeFull: 0, treeFurthest: 0, keptTrees: 70, bushDetail: 35, branchDetail: 0, leafTight: 100, branchReach: 100, blobTrees: 'on', hiddenTrees: 'on', mirrorBranches: 'off', compactPlants: 'off', clouds: 'baked', reflection: 'kept', sunRays: 'off', treeGroups: 'on', glowSteps: 'quarters' },
  low: { label: 'Low', resolution: '720p', ao: 'off', shadows: 'low', movingShadows: 'off', outlines: 'off', aa: 'auto', textures: 'low', reflectTrees: 50, reflectGrass: 50, reflectDetail: 5, grassDetail: 'low', grassDensity: 50, inkDetail: 100, treeFull: 0, treeFurthest: 0, keptTrees: 70, bushDetail: 50, branchDetail: 0, leafTight: 100, branchReach: 100, blobTrees: 'on', hiddenTrees: 'on', mirrorBranches: 'off', compactPlants: 'off', clouds: 'live', reflection: 'live', sunRays: 'on', treeGroups: 'on', glowSteps: 'quarters' },
  medium: { label: 'Medium', resolution: '1080p', ao: 'half', shadows: 'high', movingShadows: 'on', outlines: 'light', aa: 'auto', textures: 'high', reflectTrees: 100, reflectGrass: 100, reflectDetail: 5, grassDetail: 'low', grassDensity: 100, inkDetail: 100, treeFull: 150, treeFurthest: 75, keptTrees: 100, bushDetail: 100, branchDetail: 0, leafTight: 100, branchReach: 100, blobTrees: 'on', hiddenTrees: 'on', mirrorBranches: 'off', compactPlants: 'off', clouds: 'live', reflection: 'live', sunRays: 'on', treeGroups: 'off', glowSteps: 'halves' },
  high: { label: 'High', resolution: '1080p', ao: 'auto', shadows: 'high', movingShadows: 'on', outlines: 'light', aa: 'auto', textures: 'high', reflectTrees: 100, reflectGrass: 100, reflectDetail: 5, grassDetail: 'high', grassDensity: 100, inkDetail: 100, treeFull: TREE_REACH, treeFurthest: 100, keptTrees: 100, bushDetail: 100, branchDetail: 0, leafTight: 100, branchReach: 100, blobTrees: 'on', hiddenTrees: 'on', mirrorBranches: 'off', compactPlants: 'off', clouds: 'live', reflection: 'live', sunRays: 'on', treeGroups: 'off', glowSteps: 'halves' },
};
export const DEFAULT_PRESET = 'high';

/** The times of day (h) the Look panel offers when the clouds are baked: each one is a new bake. A design choice. */
export const BAKED_HOURS = [8, 10, 12, 14.5, 17];
/** The baked time of day nearest `hour`. */
export const bakedHour = (hour) => BAKED_HOURS.reduce((a, b) => (Math.abs(b - hour) < Math.abs(a - hour) ? b : a));

const KEYS = [...Object.keys(OPTIONS), ...Object.keys(SLIDERS)];
/** A setting's value, checked: a choice from OPTIONS, or a number in a slider's range (rounded to its step); else undefined. */
function checked(k, v) {
  if (k in SLIDERS) {
    const S = SLIDERS[k];
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) ? Math.min(S.max, Math.max(S.min, Math.round(n / S.step) * S.step)) : undefined;
  }
  return v in OPTIONS[k].values ? v : undefined;
}
const STORE = 'keringkam.graphics';

/** The preset these settings match, or 'custom'. */
export function presetOf(settings) {
  return Object.keys(PRESETS).find((p) => KEYS.every((k) => PRESETS[p][k] === settings[k])) ?? 'custom';
}

/** The settings of a preset (a copy without its label). */
export function presetSettings(name) {
  const p = PRESETS[name] ?? PRESETS[DEFAULT_PRESET];
  return Object.fromEntries(KEYS.map((k) => [k, p[k]]));
}

/**
 * Fills in and checks settings: unknown keys are dropped. A missing or bad value comes from the
 * preset the other settings match (so settings saved before a setting was added keep their
 * preset), else from the default preset.
 */
export function normalise(settings = {}) {
  const given = KEYS.filter((k) => checked(k, settings[k]) !== undefined);
  const order = [DEFAULT_PRESET, ...Object.keys(PRESETS).filter((p) => p !== DEFAULT_PRESET)];
  const base = presetSettings(order.find((p) => given.every((k) => PRESETS[p][k] === checked(k, settings[k]))) ?? DEFAULT_PRESET);
  for (const k of given) base[k] = checked(k, settings[k]);
  return base;
}

/**
 * The saved settings (this browser only), or the default preset. Storage can be blocked: then the
 * default. ?quality=low|medium|high picks a preset for this page load without saving it (captures).
 */
export function loadQuality() {
  const asked = sceneOptions().get('quality');
  if (asked in PRESETS) return presetSettings(asked);
  try {
    return normalise(JSON.parse(localStorage.getItem(STORE) ?? '{}'));
  } catch {
    return normalise();
  }
}

export function saveQuality(settings) {
  try {
    localStorage.setItem(STORE, JSON.stringify(normalise(settings)));
  } catch {
    // storage blocked (a private window): the settings last until the page closes
  }
}

/** The settings panel's "Show FPS" switch: kept apart from the presets, in this browser. Off unless saved on. */
const SHOW_FPS = 'keringkam.showFps';
export function loadShowFps() {
  try {
    return localStorage.getItem(SHOW_FPS) === '1';
  } catch {
    return false;
  }
}

export function saveShowFps(on) {
  try {
    localStorage.setItem(SHOW_FPS, on ? '1' : '0');
  } catch {
    // storage blocked: the switch lasts until the page closes
  }
}

/** The "Walk" button (WASD and the arrow keys move the camera): off unless saved on, in this browser. */
const WALK = 'keringkam.walk';
export function loadWalk() {
  try {
    return localStorage.getItem(WALK) === '1';
  } catch {
    return false;
  }
}

export function saveWalk(on) {
  try {
    localStorage.setItem(WALK, on ? '1' : '0');
  } catch {
    // storage blocked: the button lasts until the page closes
  }
}
