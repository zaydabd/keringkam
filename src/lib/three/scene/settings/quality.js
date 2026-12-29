// Graphics settings: every number that trades picture for speed, in one place, and the presets the
// settings panel offers (components/Interior.svelte). createScene takes the settings at load: a change
// applies on the panel's Save, which reloads the page. A script's options (testOptions.js) win over these. Measured costs: research/INTERIOR-NOTES.md, pass p1.

import { testOptions } from '../../../utils/testOptions.js';
import { devicePreset, isPhone } from './device.js';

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
 * in `steps` (over `heldSlowMs` once the pace is held at 30: stage/steady.js); an interval over `hiddenMs` is a hidden tab, not a pace.
 */
export const PACE = { steps: [2], frames: 60, slowMs: 24, heldSlowMs: 40, hiddenMs: 1000 };

/**
 * Ambient occlusion (ao.js): the AO buffer's size against the drawing buffer, at most one AO pixel
 * a CSS pixel. The AO is worked out again only on frames where the view moves; `moving` is the
 * size on those frames where it differs: auto works it out at half a side while the view moves
 * and at full size on the first frame it holds still, so the still picture is full's. `still` leaves
 * it out while the camera goes from one shot to another: it fades away and back in `fade` s.
 */
export const AO = {
  scale: { off: 0, half: 0.5, full: 1, auto: 1, still: 1 },
  moving: { auto: 0.5 },
  fade: 0.35,
  samples: 24,
  denoiseRadius: 10,
};

/** Shadow map sizes per light (texels a side). At high, the sky's map is about 2.3 mm a texel over the furniture. */
export const SHADOWS = {
  low: { sun: 1024, sky: 1024, side: 512 },
  high: { sun: 2048, sky: 2048, side: 1024 },
};

/**
 * Texture detail: the room's painted textures at twice their size on a drawing buffer of
 * `paintDetailFrom` device pixels a CSS pixel or more, and the fabrics' 2048 px photos after their
 * 512 px previews (`fabrics: 'full'`). With 'preview' a fabric's photo comes when its own view opens.
 */
export const TEXTURES = {
  low: { paintDetailFrom: Infinity, anisotropy: 4, fabrics: 'preview' },
  medium: { paintDetailFrom: 1.5, anisotropy: 4, fabrics: 'preview' },
  high: { paintDetailFrom: 1.5, anisotropy: 4, fabrics: 'full' },
};

/**
 * Model detail: how finely the furniture and its carving are rounded (`roundness`, a share of the
 * designed sides; shared/roundness.js), and the far bank's railing, under a pixel or two across the river:
 * its rings by the same share, its posts' feet and caps left out (`railingTrims`). No plant changes.
 */
export const MODELS = {
  low: { roundness: 0.6, railingTrims: false },
  high: { roundness: 1, railingTrims: true },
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
  resolution: {
    label: 'Resolution',
    values: Object.fromEntries(Object.entries(RESOLUTIONS).map(([k, v]) => [k, v.label])),
  },
  ao: {
    label: 'Ambient occlusion',
    values: { off: 'Off', half: 'Half', still: 'Only while still', auto: 'Auto', full: 'Full' },
  },
  shadows: { label: 'Shadows', values: { low: 'Low', high: 'High' } },
  movingShadows: { label: 'Moving shadows', values: { off: 'Off', on: 'On' } },
  outlines: { label: 'Outlines', values: { off: 'Off', light: 'Light', full: 'Full' } },
  aa: { label: 'Anti-aliasing', values: { off: 'Off', auto: 'Auto', on: 'SMAA' } },
  textures: { label: 'Texture detail', values: { low: 'Low', medium: 'Medium', high: 'High' } },
  models: { label: 'Model detail', values: { low: 'Low', high: 'High' } },
  // The far bank's grass: Low draws the far blades with 2 triangles, not 6 (riverside/fur.js
  // FAR_FUR_LOD).
  grassDetail: { label: 'Grass detail', values: { low: 'Low', high: 'High' } },
  // For weak integrated GPUs (the Lightest preset, Intel UHD 620; the user, 2026-12-16). Takram's
  // clouds (post/takramClouds.js) cost the same at any resolution: kept, they are worked out only
  // after the view stops, then held and faded in; the painted sky shows while the view moves.
  // Baked, they are drawn into the sky once, and again for a new time of day (look.js TIMES) or cloud cover.
  clouds: {
    label: 'Clouds',
    values: { live: 'Every frame', kept: 'Kept while still', baked: 'Baked into the sky' },
  },
  // The river's mirror image (riverside/water.js): kept, it is drawn again when the view or the light
  // changes and every 5 s; still, without that last one, and only every few frames while the camera moves.
  reflection: {
    label: 'River reflection',
    values: { live: 'Every frame', kept: 'Kept while still', still: 'Kept until the view changes' },
  },
  // The glow's blur (post/bloom.js): levels halved (12 draws, the design) or quartered (6, a little coarser).
  glowSteps: { label: 'Glow', values: { halves: 'Fine', quarters: 'Fewer passes' } },
  // The beams of sunlight in the room's air (post/sunRays.js): two passes.
  sunRays: { label: 'Sun rays', values: { off: 'Off', on: 'On' } },
};

/**
 * The panel's sliders, in percent: how much of the river's reflection is drawn (riverside/index.js
 * setReflection). 100 is the reflection as designed (about 0.64 M triangles of lite trees and
 * bushes, 0.025 M of grass, 2026-12-08); lower drops whole copies or blades at random, 0 none.
 */
/** treeFurthest (0..100) as a tree's detail (tree.js createTree: 1 full, 0 the lite tree, -1 the lowest). */
export const treeDetailOf = (v) => v / 50 - 1;
const detailNote = (v) =>
  v === 100 ? 'Full detail.' : v === 50 ? "The river's copy." : v > 0 ? `${v}%.` : 'The lowest.';
export const SLIDERS = {
  reflectTrees: {
    label: 'Reflected trees and bushes',
    min: 0,
    max: 100,
    step: 5,
    note: (v) => (v > 0 ? `${v}% in the river.` : 'None in the river.'),
  },
  // The share of the reflection's triangles drawn (style/mirrorTrim.js), the user's ask (2026-12-15:
  // "take out the items starting with the inside then out ... keep what resembles the item"): the
  // insides and backs of the plants' clumps and the thin poles go first; the solid pieces stay.
  reflectDetail: {
    label: 'Reflection detail',
    min: 15, // at least some reflection on every preset (the user, 2026-12-23)
    max: 100,
    step: 1,
    note: (v) => (v === 100 ? 'The whole reflection.' : `${v}% of the reflection's triangles, the hidden ones first.`),
  },
  reflectGrass: {
    label: 'Reflected grass',
    min: 0,
    max: 100,
    step: 5,
    note: (v) => (v > 0 ? `${v}% in the river.` : 'None in the river.'),
  },
  // The far bank's grass in the view (riverside/fur.js farFurGrass), the user's ask (2026-12-08).
  grassDensity: {
    label: 'Grass density',
    min: 0,
    max: 100,
    step: 5,
    note: (v) => (v > 0 ? `${v}% of the blades.` : 'No blades.'),
  },
  // The tree detail: bands by each tree's place in the window view (riverside/treeView.js; the user, 2026-12-18), the
  // one rule on every preset (the tidy-up, 2026-12-18: "check on our approach on everything"). Each
  // group's detail on the same scale (treeDetailOf: 100 full, 50 the river's lite copy, 0 the lowest).
  // The front tree (the big one at the left stair, and the stair and verge trees) at keptTrees; the
  // main group at bushDetail; the back group at treeFurthest; the two groups between step evenly
  // from the main group to the back. A group behind is never finer than one in front (scene/index.js
  // applyTrees).
  keptTrees: { label: 'Front tree', min: 0, max: 100, step: 10, note: (v) => detailNote(v) },
  bushDetail: { label: 'Main group', min: 0, max: 100, step: 5, note: (v) => detailNote(v) },
  treeFurthest: { label: 'Back group', min: 0, max: 100, step: 5, note: (v) => detailNote(v) },
};

/**
 * The presets (the user, 2026-12-22). High is the picture as designed, at up to 1080p, with the lighter
 * outlines and the AO at auto (full when the view holds still, half while it moves). Medium keeps its
 * sharpness and outlines; its clouds are baked, its reflection kept while the view
 * holds still, its shadows still. Low is Medium's way at 720p with half the reflection and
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
  {
    label: 'Screen',
    keys: ['resolution', 'aa', 'ao', 'outlines'],
    note: 'Resolution: the most pixels drawn; a bigger screen is stretched. Anti-aliasing Auto: off at 2× and above. Ambient occlusion Auto: half while the view moves, full when it stops. Outlines Light: no lines on the view outside, lighter creases.',
  },
  {
    label: 'Light and sky',
    keys: ['shadows', 'movingShadows', 'clouds', 'sunRays', 'glowSteps'],
    note: 'Kept clouds are worked out once the view stops; baked ones are drawn into the sky. Glow Fewer passes: a little coarser, half the draws.',
  },
  {
    label: 'River',
    keys: ['reflection', 'reflectTrees', 'reflectGrass', 'reflectDetail'],
    note: 'How much of the trees and grass the river mirrors: the leaves and trunks, never the branches. Kept: drawn again only when the view moves.',
  },
  {
    label: 'Trees',
    keys: ['keptTrees', 'bushDetail', 'treeFurthest'],
    note: 'The trees are in bands by where they stand in the window view: the middle of the view nearest first, less detail deeper and to the side. Front tree: the big tree at the left stair and the trees by the stairs. Main group: the middle band. Back group: the outer band; the bands between step down to it. Below full detail the leaves are fewer, bigger cards. Branches too thin to see are left out; trees past 100 m from the window have a trunk and leaves only. The plants never seen from the house are always left out.',
  },
  {
    label: 'Grass',
    keys: ['grassDetail', 'grassDensity'],
    note: 'Grass detail Low: the far blades drawn simpler. Grass density: fewer blades, the rest drawn wider.',
  },
  {
    label: 'Textures and models',
    keys: ['textures', 'models'],
    note: 'Texture detail Medium: a fabric is sharp once you open it. Low: less memory on the graphics card too. Model detail Low: simpler furniture carving and far railing.',
  },
];

export const PRESETS = {
  // Lightest: Low for weak integrated GPUs (Intel UHD 620, 24 fps the aim): 540p, no anti-aliasing,
  // the clouds baked into the sky, the river's mirror kept while the view holds
  // still, no sun rays.
  lightest: {
    label: 'Lightest',
    resolution: '540p',
    ao: 'off',
    shadows: 'low',
    movingShadows: 'off',
    outlines: 'off',
    aa: 'off',
    textures: 'low',
    models: 'low',
    reflectTrees: 50,
    reflectGrass: 50,
    reflectDetail: 15,
    grassDetail: 'low',
    grassDensity: 50,
    treeFurthest: 0,
    keptTrees: 70,
    bushDetail: 35,
    clouds: 'baked',
    reflection: 'kept',
    sunRays: 'off',
    glowSteps: 'quarters',
  },
  low: {
    label: 'Low',
    resolution: '720p',
    ao: 'off',
    shadows: 'low',
    movingShadows: 'off',
    outlines: 'off',
    aa: 'auto',
    textures: 'low',
    models: 'low',
    reflectTrees: 50,
    reflectGrass: 50,
    reflectDetail: 25,
    grassDetail: 'low',
    grassDensity: 50,
    treeFurthest: 0,
    keptTrees: 70,
    bushDetail: 50,
    clouds: 'baked',
    reflection: 'kept',
    sunRays: 'on',
    glowSteps: 'quarters',
  },
  medium: {
    label: 'Medium',
    resolution: '1080p',
    ao: 'half',
    shadows: 'high',
    movingShadows: 'off',
    outlines: 'light',
    aa: 'auto',
    textures: 'high',
    models: 'high',
    reflectTrees: 100,
    reflectGrass: 100,
    reflectDetail: 50,
    grassDetail: 'low',
    grassDensity: 100,
    treeFurthest: 75,
    keptTrees: 100,
    bushDetail: 75,
    clouds: 'baked',
    reflection: 'kept',
    sunRays: 'on',
    glowSteps: 'quarters',
  },
  high: {
    label: 'High',
    resolution: '1080p',
    ao: 'auto',
    shadows: 'high',
    movingShadows: 'on',
    outlines: 'light',
    aa: 'auto',
    textures: 'high',
    models: 'high',
    reflectTrees: 100,
    reflectGrass: 100,
    reflectDetail: 100,
    grassDetail: 'high',
    grassDensity: 100,
    treeFurthest: 100,
    keptTrees: 100,
    bushDetail: 100,
    clouds: 'live',
    reflection: 'live',
    sunRays: 'on',
    glowSteps: 'halves',
  },
};
// Medium on a phone (the user, 2026-12-26: phones "should be on medium", at 30 frames a second in an iPhone's
// Low Power Mode): its trees, grass, shadows and lines, on fewer pixels, without the river's
// picture every 5 s. The sun rays stay (the user, 2026-12-26: "keep the sun beams"). The panel offers it in Medium's place there (presetNames).
PRESETS.phone = {
  ...PRESETS.medium,
  resolution: '720p',
  aa: 'off',
  reflection: 'still',
  ao: 'still', // with the river's, a quarter of what a moving frame draws (the user, 2026-12-29: "when i move back the fps drops")
  textures: 'medium', // the fabrics' photos are most of the download: each comes when its fabric is opened
};
/** The presets to offer, lightest first; `shown`, the one in use, is always among them. */
export const presetNames = (shown, phone = isPhone()) =>
  ['lightest', 'low', phone || shown === 'phone' ? 'phone' : 'medium', 'high'].concat(
    phone && shown === 'medium' ? 'medium' : [],
  );
export const DEFAULT_PRESET = 'high';

const KEYS = [...Object.keys(OPTIONS), ...Object.keys(SLIDERS)];
/** A setting's value, checked: a choice from OPTIONS, or a number in a slider's range (rounded to its step); else undefined. */
function checked(k, v) {
  if (k in SLIDERS) {
    const S = SLIDERS[k];
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n)
      ? Math.min(S.max, Math.max(S.min, Math.round(n / S.step) * S.step))
      : undefined;
  }
  return v in OPTIONS[k].values ? v : undefined;
}
const STORE = 'keringkam.graphics';

// What the presets were before 2026-12-22, each against today's. Settings saved then carry no preset's name.
const [WAS_LIVE, OLD_MEDIUM] = [
  { clouds: 'live', reflection: 'live' },
  { clouds: 'live', reflection: 'live', movingShadows: 'on', glowSteps: 'halves', bushDetail: 100 },
];
const FORMER = [
  ['high', { reflectDetail: 15 }],
  ['medium', { ...OLD_MEDIUM, reflectDetail: 15 }],
  ['medium', { ...OLD_MEDIUM, reflectDetail: 100 }],
  ['medium', { ...OLD_MEDIUM, reflectDetail: 100, treeFurthest: 100 }],
  ['medium', { ...OLD_MEDIUM, reflectDetail: 100, treeFurthest: 50 }],
  ['phone', { textures: 'high', ao: 'auto' }],
  ['low', { ...WAS_LIVE, reflectDetail: 15 }],
  ['low', { ...WAS_LIVE, reflectDetail: 15, glowSteps: 'halves' }],
  ['low', { ...WAS_LIVE, reflectDetail: 15, glowSteps: 'halves', keptTrees: 50 }],
  ['low', { ...WAS_LIVE, reflectDetail: 100, glowSteps: 'halves', keptTrees: 50 }],
  ['lightest', { glowSteps: 'halves', bushDetail: 50 }],
  ['lightest', { glowSteps: 'halves', bushDetail: 50, keptTrees: 50 }],
  ['lightest', { glowSteps: 'halves', bushDetail: 50, keptTrees: 50, clouds: 'kept' }],
];

/** The settings of a preset, with its name (`preset`). */
export function presetSettings(name) {
  const preset = Object.hasOwn(PRESETS, name) ? name : DEFAULT_PRESET;
  return { preset, ...Object.fromEntries(KEYS.map((k) => [k, PRESETS[preset][k]])) };
}

/** The settings that differ from their preset's. */
export const changesOf = (settings) =>
  Object.fromEntries(KEYS.filter((k) => settings[k] !== PRESETS[settings.preset][k]).map((k) => [k, settings[k]]));

// The settings that change what stands in the scene, and so what shows of it.
const SCENE_KEYS = ['models', 'grassDetail', 'grassDensity', 'keptTrees', 'bushDetail', 'treeFurthest'];
/** The first preset with the same things in the scene as `settings` (Medium's for a phone's), or null: its list of what shows (stage/seenParts.js) fits. */
export const sameScene = (settings) =>
  Object.keys(PRESETS).find((p) => SCENE_KEYS.every((k) => PRESETS[p][k] === settings[k])) ?? null;

// Those that change what the river's mirror draws of it.
const MIRROR_KEYS = ['reflectTrees', 'reflectGrass', 'reflectDetail'];
/** Whether the river mirrors as much as in that preset, so that its list of what shows in the mirror fits too. */
export const sameMirror = (settings) => {
  const preset = PRESETS[sameScene(settings)];
  return !!preset && MIRROR_KEYS.every((k) => preset[k] === settings[k]);
};

/** Settings as they are kept: the preset's name and what differs from it, so a preset's updates reach them. */
export const keptForm = (settings) => ({ preset: settings.preset, ...changesOf(settings) });

/**
 * Fills in and checks settings: unknown keys are dropped, and a missing or bad value comes from the
 * preset they name. Settings with no name (saved before 2026-12-27) take the preset they match, now or as
 * it was (FORMER: then they become today's), else the nearest one, keeping their own values.
 */
export function normalise(settings = {}) {
  const given = Object.fromEntries(
    KEYS.map((k) => [k, checked(k, settings[k])]).filter(([, value]) => value !== undefined),
  );
  if (Object.hasOwn(PRESETS, settings.preset ?? '')) return { ...presetSettings(settings.preset), ...given };
  const names = [DEFAULT_PRESET, ...Object.keys(PRESETS).filter((p) => p !== DEFAULT_PRESET)];
  const same = (values) => Object.keys(given).filter((k) => given[k] === values[k]).length;
  const all = Object.keys(given).length;
  const nearest = names.reduce((best, p) => (same(PRESETS[p]) > same(PRESETS[best]) ? p : best));
  const former =
    same(PRESETS[nearest]) < all && FORMER.find(([p, was]) => same({ ...PRESETS[p], ...was }) === all)?.[0];
  return former ? presetSettings(former) : { ...presetSettings(nearest), ...given };
}

/**
 * The saved settings (this browser only), or the preset for this device (device.js). Storage can be blocked: then
 * the device's. A script may ask for a preset without saving it (testOptions.js).
 */
export function loadQuality() {
  const asked = testOptions().get('quality');
  if (asked in PRESETS) return presetSettings(asked);
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved) {
      const settings = normalise(saved);
      if (!saved.preset) saveQuality(settings); // named from here on
      return settings;
    }
  } catch {
    // storage blocked, or not settings
  }
  return presetSettings(devicePreset());
}

/** Whether the visitor has saved settings of their own: then nothing else changes them (stage/resolution.js). */
export function hasSavedQuality() {
  try {
    return !!localStorage.getItem(STORE);
  } catch {
    return false;
  }
}

export function saveQuality(settings) {
  try {
    localStorage.setItem(STORE, JSON.stringify(keptForm(normalise(settings))));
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
