// The Look panel's switches (components/interior/LookPanel.svelte): the colour mix (mix.js), the
// blend's shadows and bounce (blend.js), the in-between tones (tones.js) and the wind (wind.js), all on by default and
// kept in this browser. Read once at the top (components/Interior.svelte) and passed into the
// scene (scene/index.js createScene's `lookSwitches`).

import { sceneOptions } from '../../utils/urlOptions.js';
import { TIME_OF_DAY } from './timeOfDay.js';

/**
 * Each switch: its label, a line on what it does and whether changing it reloads the page (the
 * mix changes colours once, at load).
 */
export const LOOK = {
  mix: { label: 'Colour mix', note: 'One light and stronger colours outside (mix.js).', reload: true },
  shadows: { label: 'Shadows under things', note: 'Shadows under trees, bushes, hedges, benches and the railing.' },
  bounce: { label: 'Bounce light', note: 'Green from the grass below, sky blue from above.' },
  tones: { label: 'In-between tones', note: 'Lighter tops on trees and bushes (tones.js).' },
  wind: { label: 'Wind', note: 'Plants, grass, curtains, cloth and flags move in the breeze (wind.js).' },
  sine: { label: 'Sine breeze', note: 'Comes and goes by itself every 6 s.', off: true },
};
/** The wind slider (0 calm .. 1 a full push): where it starts. */
export const WIND_START = 0.5;
/**
 * The Lean slider: how far the plants lean in a full push, times wind.js's numbers. It starts at
 * twice them (the user, 2026-12-04: "could you make even more lean?", "maybe a slider for the lean too").
 */
export const LEAN = { min: 1, max: 4, start: 2 };
/** The Pick-up slider: 0 slow (the plain sine) .. 1 fast (wind.js WIND_LOOK.pickup); it starts in the middle. */
export const PICKUP_START = 0.5;
/**
 * The Curtains slider: how much the curtains and the room's fabrics move, times wind.js's numbers
 * (the user, 2026-12-04: "the curtains should be blowing more").
 */
export const CURTAINS = { min: 0, max: 2, start: 1 };
/** The Leaf bits slider: how many bits come off the plants in a strong push (leafBits.js), 0 none .. 1; it starts low. */
export const LEAF_BITS_START = 0.5;
/** The Sun rays slider: the beams' strength in the room (post/sunRays.js), 0 none .. 1; 0.5 is the designed look. */
export const SUN_RAYS_START = 0.5;
/** The Curtain glow slider: the sun through the curtains and valances (curtainGlow.js), 0 none .. 1; 0.5 is the designed look. */
export const CURTAIN_GLOW_START = 0.5;
/** The Sun bounce slider: the sun patches' light thrown back into the room (sunBounce.js), 0 none .. 1; 0.5 is the designed look. */
export const SUN_BOUNCE_START = 0.5;
/** The Glow slider: the glow on the bright parts (post/bloom.js), 0 none .. 1; 0.5 is the designed look. */
export const GLOW_START = 0.5;
/** The Far rays slider: shafts in the far air outside and the clouds' lit edges (post/farRays.js), 0 none .. 1; 0.5 is the designed look. */
export const FAR_RAYS_START = 0.5;
/** The Cloud shade slider: how much a cloud over the sun dims its light (cloudDrift.js), 0 none .. 1 all; it starts in the middle. */
export const CLOUD_SHADE_START = 0.5;
/** The Ray spacing slider: the soft far rays from close together (0) to far apart (1) (post/farRays.js). */
export const RAY_SPACING_START = 0.6;
/**
 * The Far rays style: 'clouds', the sky as layers with rays through the gaps between its clouds
 * (riverside/cloudLayers.js, post/cloudRays.js; the default since 2026-12-05), or the painted dome
 * with 'soft' (fewer, further apart, white) or 'heavenly' (the first look) (post/farRays.js FAR_RAYS.styles).
 */
export const FAR_STYLES = { clouds: 'Cloud layers', soft: 'Soft', heavenly: 'Heavenly' };
/** The Clouds slider: the share of the sky's clouds showing (riverside/cloudLayers.js), 0 clear .. 1; a bright day to start. */
export const CLOUDS_START = 0.6;
// The saved Look's version: the sky as layers and noon came in at 2; older saves keep their
// switches and sliders but not their sky style or hour.
const VERSION = 2;
const STORE = 'keringkam.look';
const KEYS = Object.keys(LOOK);

/**
 * The switches: all on but the sine (the wind slider sets the wind), as saved in this browser, and
 * the slider's `windStrength`. For captures,
 * ?mix=off, ?sway=off (the wind), ?breeze=sine | slider, ?gust=0..1 (the slider), ?lean=1..4, ?pickup=0..1, ?curtains=0..2, ?bits=0..1, ?rays=0..1, ?glow=0..1, ?sunbounce=0..1, ?bloom=0..1, ?far=0..1, ?farstyle=clouds | soft | heavenly, ?clouds=0..1, ?hour=7..18, ?shade=0..1, ?spacing=0..1 and ?blend=none | on | shadows,bounce (the blend switches named are
 * on, the rest off)
 * win over the saved ones without saving.
 */
export function loadLook() {
  const look = Object.fromEntries(KEYS.map((k) => [k, !LOOK[k].off]));
  look.windStrength = WIND_START;
  look.lean = LEAN.start;
  look.pickup = PICKUP_START;
  look.curtains = CURTAINS.start;
  look.leafBits = LEAF_BITS_START;
  look.rays = SUN_RAYS_START;
  look.curtainGlow = CURTAIN_GLOW_START;
  look.sunBounce = SUN_BOUNCE_START;
  look.bloom = GLOW_START;
  look.farRays = FAR_RAYS_START;
  look.farStyle = 'clouds';
  look.clouds = CLOUDS_START;
  look.cloudShade = CLOUD_SHADE_START;
  look.raySpacing = RAY_SPACING_START;
  look.hour = TIME_OF_DAY.start;
  const hourIn = (h) => Math.min(TIME_OF_DAY.to, Math.max(TIME_OF_DAY.from, h));
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    for (const k of KEYS) if (typeof saved[k] === 'boolean') look[k] = saved[k];
    if (typeof saved.windStrength === 'number') look.windStrength = Math.min(1, Math.max(0, saved.windStrength));
    if (typeof saved.lean === 'number') look.lean = Math.min(LEAN.max, Math.max(LEAN.min, saved.lean));
    if (typeof saved.pickup === 'number') look.pickup = Math.min(1, Math.max(0, saved.pickup));
    if (typeof saved.leafBits === 'number') look.leafBits = Math.min(1, Math.max(0, saved.leafBits));
    if (typeof saved.rays === 'number') look.rays = Math.min(1, Math.max(0, saved.rays));
    if (typeof saved.curtainGlow === 'number') look.curtainGlow = Math.min(1, Math.max(0, saved.curtainGlow));
    if (typeof saved.sunBounce === 'number') look.sunBounce = Math.min(1, Math.max(0, saved.sunBounce));
    if (typeof saved.bloom === 'number') look.bloom = Math.min(1, Math.max(0, saved.bloom));
    if (typeof saved.farRays === 'number') look.farRays = Math.min(1, Math.max(0, saved.farRays));
    const current = saved.v === VERSION;
    if (current && typeof saved.farStyle === 'string' && FAR_STYLES[saved.farStyle]) look.farStyle = saved.farStyle;
    if (typeof saved.clouds === 'number') look.clouds = Math.min(1, Math.max(0, saved.clouds));
    if (typeof saved.cloudShade === 'number') look.cloudShade = Math.min(1, Math.max(0, saved.cloudShade));
    if (typeof saved.raySpacing === 'number') look.raySpacing = Math.min(1, Math.max(0, saved.raySpacing));
    if (current && typeof saved.hour === 'number') look.hour = hourIn(saved.hour);
    if (typeof saved.curtains === 'number') look.curtains = Math.min(CURTAINS.max, Math.max(CURTAINS.min, saved.curtains));
  } catch {
    // storage blocked or not there (tools under Node): the defaults
  }
  const p = sceneOptions();
  if (p.get('mix') === 'off') look.mix = false;
  if (p.get('sway') === 'off') look.wind = false;
  if (p.has('breeze')) look.sine = p.get('breeze') === 'sine'; // ?breeze=sine | slider
  if (p.has('lean')) look.lean = Math.min(LEAN.max, Math.max(LEAN.min, Number(p.get('lean')) || LEAN.start)); // ?lean=1..4
  if (p.has('pickup')) look.pickup = Math.min(1, Math.max(0, Number(p.get('pickup')) || 0)); // ?pickup=0..1
  if (p.has('curtains')) look.curtains = Math.min(CURTAINS.max, Math.max(CURTAINS.min, Number(p.get('curtains')) || 0)); // ?curtains=0..2
  if (p.has('bits')) look.leafBits = Math.min(1, Math.max(0, Number(p.get('bits')) || 0)); // ?bits=0..1 (off: none made)
  if (p.has('rays')) look.rays = Math.min(1, Math.max(0, Number(p.get('rays')) || 0)); // ?rays=0..1 (?off=rays: not made)
  if (p.has('glow')) look.curtainGlow = Math.min(1, Math.max(0, Number(p.get('glow')) || 0)); // ?glow=0..1 (?off=glow: not made)
  if (p.has('sunbounce')) look.sunBounce = Math.min(1, Math.max(0, Number(p.get('sunbounce')) || 0)); // ?sunbounce=0..1 (?off=sunbounce: not made)
  if (p.has('bloom')) look.bloom = Math.min(1, Math.max(0, Number(p.get('bloom')) || 0)); // ?bloom=0..1 (?off=bloom: not made)
  if (p.has('far')) look.farRays = Math.min(1, Math.max(0, Number(p.get('far')) || 0)); // ?far=0..1 (?off=farrays: not made)
  if (FAR_STYLES[p.get('farstyle')]) look.farStyle = p.get('farstyle'); // ?farstyle=clouds | soft | heavenly
  if (p.has('clouds')) look.clouds = Math.min(1, Math.max(0, Number(p.get('clouds')) || 0)); // ?clouds=0..1
  if (p.has('shade')) look.cloudShade = Math.min(1, Math.max(0, Number(p.get('shade')) || 0)); // ?shade=0..1
  if (p.has('spacing')) look.raySpacing = Math.min(1, Math.max(0, Number(p.get('spacing')) || 0)); // ?spacing=0..1
  if (p.has('hour')) look.hour = hourIn(Number(p.get('hour')) || TIME_OF_DAY.start); // ?hour=7..18
  if (p.has('gust')) look.windStrength = Math.min(1, Math.max(0, Number(p.get('gust')) || 0)); // ?gust=0..1: the slider
  const blend = p.get('blend');
  if (blend != null) {
    const on = new Set(blend.split(','));
    for (const k of KEYS) if (k !== 'mix' && k !== 'wind' && k !== 'sine') look[k] = blend === 'on' || on.has(k);
  }
  return look;
}

export function saveLook(look) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ ...Object.fromEntries(KEYS.map((k) => [k, !!look[k]])), windStrength: look.windStrength, lean: look.lean, pickup: look.pickup, curtains: look.curtains, leafBits: look.leafBits, rays: look.rays, curtainGlow: look.curtainGlow, sunBounce: look.sunBounce, bloom: look.bloom, farRays: look.farRays, farStyle: look.farStyle, hour: look.hour, clouds: look.clouds, v: VERSION, cloudShade: look.cloudShade, raySpacing: look.raySpacing }));
  } catch {
    // storage blocked: the switches last until the page closes
  }
}
