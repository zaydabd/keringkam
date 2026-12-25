// The Look panel's switches (components/interior/LookPanel.svelte): the colour mix (mix.js), the
// blend's shadows and bounce (blend.js), the in-between tones (tones.js) and the wind (wind/), all on by default and
// kept in this browser. Read once at the top (components/Interior.svelte) and passed into the
// scene (scene/index.js createScene's `lookSwitches`).

import { sceneOptions } from '../../../utils/urlOptions.js';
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
  wind: { label: 'Wind', note: 'Plants, grass, curtains, cloth and flags move in the breeze (wind/).' },
  sine: {
    label: 'Sine breeze',
    note: 'Comes and goes by itself; each time of day has its own pushes. Off: a steady wind.',
  },
  snow: {
    label: 'Snow',
    note: 'Snow falling, settled on everything outside (style/snow.js) and blown in at the open windows (house/windowSnow.js).',
    start: false,
  },
};
/** The wind slider (0 calm .. 1 a full push): where it starts. */
export const WIND_START = 0.5;
/**
 * The Lean slider: how far the plants lean in a full push, times the wind's numbers (wind/settings.js). It starts at
 * twice them (the user, 2026-12-04: "could you make even more lean?", "maybe a slider for the lean too").
 */
export const LEAN = { min: 1, max: 4, start: 2 };
/** The Pick-up slider: 0 slow (the plain sine) .. 1 fast (wind/settings.js WIND_LOOK.pickup); it starts in the middle. */
export const PICKUP_START = 0.5;
/** The sine's pushes: one every this many seconds, and what is left of the wind between them (a share of a push). */
export const PUSH_EVERY = { min: 2, max: 20, start: 6 };
export const LULL = { min: 0, max: 0.6, start: 0.1 };
/** How much the sine's pushes differ in strength (vary) and in the time between them (varyGap): 0 not at all .. 1. */
export const VARY_START = 0.6;
/**
 * The Curtains slider: how much the curtains and the room's fabrics move, times the wind's numbers (wind/settings.js)
 * (the user, 2026-12-04: "the curtains should be blowing more").
 */
export const CURTAINS = { min: 0, max: 2, start: 1 };
/** The Leaf bits slider: how many bits come off the plants in a strong push (leafBits.js), 0 none .. 1; it starts low. */
export const LEAF_BITS_START = 0.5;
/** The Snowfall slider: how many flakes fall while Snow is on (effects/snowfall.js), 0 none .. 1. */
export const SNOWFALL_START = 0.5;
/** The Sun rays slider: the beams' strength in the room (post/sunRays.js), 0 none .. 1; 0.5 is the designed look. */
export const SUN_RAYS_START = 0.5;
/** The Curtain glow slider: the sun through the curtains and valances (curtainGlow.js), 0 none .. 1; 0.5 is the designed look. */
export const CURTAIN_GLOW_START = 0.5;
/** The Sun bounce slider: the sun patches' light thrown back into the room (sunBounce.js), 0 none .. 1; 0.5 is the designed look. */
export const SUN_BOUNCE_START = 0.5;
/** The Glow slider: the glow on the bright parts (post/bloom.js), 0 none .. 1; 0.5 is the designed look. */
export const GLOW_START = 0.5;
/** The Cloud shade slider: how much a cloud over the sun dims its light (post/takramClouds.js cover), 0 none .. 1 all; it starts in the middle. */
export const CLOUD_SHADE_START = 0.5;
/**
 * The Brightness slider: stops on top of the scene's exposure (settings/exposure.js), in every
 * view; 0 is the exposure as set there (the user, 2026-12-06: "make this a slider"). The panel shows it
 * as 0 to 100% of this range (the user, 2026-12-22: "low brightness means 20%"); 75% is the exposure as set.
 */
export const BRIGHTNESS = { min: -1.2, max: 0.4, start: 0 };
/** Brightness in percent (the panel) to stops (the look), and back. */
export const stopsOf = (percent) =>
  Number((BRIGHTNESS.min + (percent / 100) * (BRIGHTNESS.max - BRIGHTNESS.min)).toFixed(3));
export const percentOf = (stops) => Math.round(((stops - BRIGHTNESS.min) / (BRIGHTNESS.max - BRIGHTNESS.min)) * 100);
/**
 * The light of a snowy day, over the time of day's own while Snow is on (the sliders keep their values):
 * at least this much cloud, and the sun's rays, its glow and the picture's brightness (stops) held down so
 * the white keeps its shape.
 */
const SNOWY = { clouds: 0.8, rays: 0.25, bloom: 0.15, brightness: stopsOf(60) };
/** `look` as it is drawn: with Snow on, under a snowy day's light. */
export const litLook = (look) =>
  look.snow
    ? {
        ...look,
        clouds: Math.max(look.clouds, SNOWY.clouds),
        ...Object.fromEntries(['rays', 'bloom', 'brightness'].map((k) => [k, Math.min(look[k], SNOWY[k])])),
      }
    : look;
/** The Clouds slider: takram's cloud cover (post/takramClouds.js), 0 clear .. 1; a bright day to start. */
export const CLOUDS_START = 0.6;
// The saved Look's version. Noon came in at 2: older saves lose their hour. At 3 each time of day got
// its own designed light, and only what differs from it is saved: older saves lose the light sliders
// still at their old starts, so the designed light shows.
// At 4 one set of sliders from before the times no longer covers all five: it hid their looks.
// At 5 the sine breeze is on unless turned off since.
// At 6 the saved brightness is dropped: one from the slider's old, wider range came out as 0% (the user,
// 2026-12-23: "on noon brightness was set to 0").
const VERSION = 6;
const STORE = 'keringkam.look';
const KEYS = Object.keys(LOOK);
const hourIn = (h) => Math.min(TIME_OF_DAY.to, Math.max(TIME_OF_DAY.from, h));

/**
 * The times of day the Look panel's slider stops at, on every Graphics preset (the user, 2026-12-22:
 * "make the slider follow the presets of time"). Each has its own light: the sliders in TIME_KEYS,
 * starting at `light` where it is given and the sliders' own starts where not. The user, 2026-12-22:
 * bright and less cloudy with less wind from 8 to 12, noon's wind in the middle, then more cloud,
 * less bright and more wind from 2:30 to 5.
 */
export const TIMES = {
  morning: {
    label: 'Morning',
    hour: 8,
    light: {
      brightness: stopsOf(75),
      clouds: 0.3,
      windStrength: 0.2,
      pushEvery: 12,
      varyGap: 0.8,
      pickup: 0.8,
      lull: 0.05,
      vary: 0.6,
      rays: 0.3,
      bloom: 0.35,
    },
  },
  lateMorning: {
    label: 'Late morning',
    hour: 10,
    light: {
      brightness: stopsOf(80),
      clouds: 0.3,
      windStrength: 0.3,
      pushEvery: 10,
      varyGap: 0.7,
      pickup: 0.7,
      lull: 0.1,
      vary: 0.6,
    },
  },
  noon: {
    label: 'Noon',
    hour: 12,
    light: {
      brightness: stopsOf(90),
      clouds: 0.3,
      windStrength: 0.5,
      pushEvery: 7,
      varyGap: 0.6,
      pickup: 0.62,
      lull: 0.1,
      vary: 0.6,
    },
  },
  afternoon: {
    label: 'Afternoon',
    hour: 14.5,
    light: {
      brightness: stopsOf(50),
      clouds: 0.7,
      windStrength: 0.7,
      pushEvery: 5,
      varyGap: 0.7,
      pickup: 0.7,
      lull: 0.2,
      vary: 0.7,
    },
  },
  late: {
    label: 'Late afternoon',
    hour: 17,
    light: {
      brightness: stopsOf(20),
      clouds: 0.85,
      windStrength: 0.85,
      pushEvery: 3.5,
      varyGap: 0.8,
      pickup: 0.85,
      lull: 0.3,
      vary: 0.8,
    },
  },
};
/** The sliders each time of day keeps for itself: [start, min, max]. The rest of the Look is the same all day. */
const TIME_RANGES = {
  windStrength: [WIND_START, 0, 1],
  pushEvery: [PUSH_EVERY.start, PUSH_EVERY.min, PUSH_EVERY.max],
  pickup: [PICKUP_START, 0, 1],
  lull: [LULL.start, LULL.min, LULL.max],
  vary: [VARY_START, 0, 1],
  varyGap: [VARY_START, 0, 1],
  brightness: [BRIGHTNESS.start, BRIGHTNESS.min, BRIGHTNESS.max],
  clouds: [CLOUDS_START, 0, 1],
  rays: [SUN_RAYS_START, 0, 1],
  curtainGlow: [CURTAIN_GLOW_START, 0, 1],
  sunBounce: [SUN_BOUNCE_START, 0, 1],
  bloom: [GLOW_START, 0, 1],
  cloudShade: [CLOUD_SHADE_START, 0, 1],
};
export const TIME_KEYS = Object.keys(TIME_RANGES);
/** The time of day (a key of TIMES) nearest `hour`. */
export const timeNear = (hour) =>
  Object.keys(TIMES).reduce((a, b) => (Math.abs(TIMES[b].hour - hour) < Math.abs(TIMES[a].hour - hour) ? b : a));

const pickLight = (from) =>
  Object.fromEntries(TIME_KEYS.filter((k) => Number.isFinite(from?.[k])).map((k) => [k, from[k]]));

/**
 * Each time's light, checked. `saved.times` holds it by time; a look saved before the times had
 * their own light has one set of sliders, which every time takes.
 */
function normaliseTimes(saved) {
  const one = saved.times ? {} : pickLight(saved);
  return Object.fromEntries(
    Object.entries(TIMES).map(([name, { light }]) => {
      const given = { ...light, ...one, ...pickLight(saved.times?.[name]) };
      return [
        name,
        Object.fromEntries(
          Object.entries(TIME_RANGES).map(([k, [start, min, max]]) => [
            k,
            Math.min(max, Math.max(min, given[k] ?? start)),
          ]),
        ),
      ];
    }),
  );
}

/** The light each time is designed with. */
const DESIGNED = normaliseTimes({ times: {} });
/** `from` without the light sliders `unset(key, value)` says are not the visitor's own. */
const without = (from, unset) =>
  Object.fromEntries(Object.entries(from ?? {}).filter(([k, v]) => !(k in TIME_RANGES && unset(k, v))));

/** A look as saved, brought up to VERSION. */
export function upgradeLook(saved) {
  if (saved.v >= VERSION) return saved;
  const { brightness: _, ...rest } = upgradeLights(saved);
  const times = Object.entries(rest.times ?? {}).map(([name, l]) => [name, without(l, (k) => k === 'brightness')]);
  return { ...rest, times: Object.fromEntries(times) };
}

function upgradeLights(saved) {
  if (saved.v >= 5) return saved;
  const sine = saved.sine || undefined; // off was the start
  if (saved.v === 4) return { ...saved, sine };
  // Before 3: a slider still at its start was not changed. At 3: one value at four times or more is
  // the old single slider's, copied to each (a time designed with that value does not save it).
  const lights = Object.values(saved.times ?? {});
  const copied = (k, v) => lights.filter((l) => l[k] === v).length >= 4;
  const unset = saved.v === 3 ? copied : (k, v) => v === TIME_RANGES[k][0];
  return {
    ...without(saved, () => true),
    sine,
    hour: saved.v >= 2 ? saved.hour : undefined,
    times: Object.fromEntries(Object.entries(saved.times ?? {}).map(([name, l]) => [name, without(l, unset)])),
  };
}

/** What is saved of each time's light: only what differs from the designed. */
export const changedLight = (times) =>
  Object.fromEntries(Object.entries(times).map(([name, l]) => [name, without(l, (k, v) => v === DESIGNED[name][k])]));

/** Whether the time of day showing has light sliders moved from its design. */
export const timeChanged = ({ hour, times }) => {
  const name = timeNear(hour);
  return TIME_KEYS.some((k) => times[name][k] !== DESIGNED[name][k]);
};
/**
 * `look` with a time of day picked: always its designed light, over any slider moved before (the user,
 * 2026-12-23: "always ensure that the buttons for time presets override others").
 */
export const pickTime = (look, name) =>
  atTime({ ...look, times: { ...look.times, [name]: { ...DESIGNED[name] } } }, name);

/** `look` at another time of day, with that time's own light. */
export const atTime = (look, name) => ({ ...look, ...look.times[name], hour: TIMES[name].hour });

/** `look` with one setting changed; a light slider is kept for the time of day showing. */
export function withSetting(look, key, value) {
  const next = { ...look, [key]: value };
  if (!TIME_KEYS.includes(key)) return next;
  const name = timeNear(look.hour);
  return { ...next, times: { ...look.times, [name]: { ...look.times[name], [key]: value } } };
}

/**
 * The current look with an imported one over it. A file from before the times had their own light
 * sets its sliders for every time.
 */
export function mergeLook(current, data) {
  const times = Object.fromEntries(
    Object.keys(TIMES).map((name) => [
      name,
      { ...current.times[name], ...(data.times ? pickLight(data.times[name]) : pickLight(data)) },
    ]),
  );
  return normaliseLook({ ...current, ...data, times });
}

/** Validates saved or imported Look settings without reading browser state. */
export function normaliseLook(saved = {}) {
  const look = Object.fromEntries(
    KEYS.map((k) => [k, typeof saved[k] === 'boolean' ? saved[k] : (LOOK[k].start ?? true)]),
  );
  const read = (key, start, min = 0, max = 1) =>
    Number.isFinite(saved[key]) ? Math.min(max, Math.max(min, saved[key])) : start;
  const times = normaliseTimes(saved);
  const time = timeNear(Number.isFinite(saved.hour) ? hourIn(saved.hour) : TIME_OF_DAY.start);
  Object.assign(look, {
    lean: read('lean', LEAN.start, LEAN.min, LEAN.max),
    curtains: read('curtains', CURTAINS.start, CURTAINS.min, CURTAINS.max),
    leafBits: read('leafBits', LEAF_BITS_START),
    snowfall: read('snowfall', SNOWFALL_START),
    times,
  });
  return atTime(look, time);
}

/**
 * The switches: all on, as saved in this browser, and
 * the slider's `windStrength`. For captures,
 * ?snow=on | off, ?snowfall=0..1, ?mix=off, ?sway=off (the wind), ?breeze=sine | slider, ?gust=0..1 (the slider), ?lean=1..4, ?pickup=0..1, ?curtains=0..2, ?bits=0..1, ?rays=0..1, ?glow=0..1, ?sunbounce=0..1, ?bloom=0..1, ?brightness=-1.2..0.4, ?clouds=0..1, ?hour=7..18, ?shade=0..1 and ?blend=none | on | shadows,bounce (the blend switches named are
 * on, the rest off)
 * win over the saved ones without saving.
 */
export function loadLook() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') ?? {};
  } catch {
    // storage blocked or not there (tools under Node): the defaults
  }
  const look = normaliseLook(upgradeLook(saved));
  const p = sceneOptions();
  if (p.has('hour')) {
    // ?hour=7..18: any hour, for captures, with the light of the time nearest it
    const hour = hourIn(Number(p.get('hour')) || TIME_OF_DAY.start);
    Object.assign(look, atTime(look, timeNear(hour)), { hour });
  }
  if (p.get('mix') === 'off') look.mix = false;
  if (p.has('snow')) look.snow = p.get('snow') !== 'off'; // ?snow=on | off
  if (p.has('snowfall')) look.snowfall = Math.min(1, Math.max(0, Number(p.get('snowfall')) || 0)); // ?snowfall=0..1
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
  if (p.has('brightness'))
    look.brightness = Math.min(BRIGHTNESS.max, Math.max(BRIGHTNESS.min, Number(p.get('brightness')) || 0)); // ?brightness=-1.2..0.4 (stops)
  if (p.has('clouds')) look.clouds = Math.min(1, Math.max(0, Number(p.get('clouds')) || 0)); // ?clouds=0..1 (?off=clouds: not made)
  if (p.has('shade')) look.cloudShade = Math.min(1, Math.max(0, Number(p.get('shade')) || 0)); // ?shade=0..1
  if (p.has('gust')) look.windStrength = Math.min(1, Math.max(0, Number(p.get('gust')) || 0)); // ?gust=0..1: the slider
  const blend = p.get('blend');
  if (blend != null) {
    const on = new Set(blend.split(','));
    for (const k of KEYS)
      if (k !== 'mix' && k !== 'wind' && k !== 'sine' && k !== 'snow') look[k] = blend === 'on' || on.has(k);
  }
  return look;
}

export function saveLook(look) {
  try {
    localStorage.setItem(
      STORE,
      JSON.stringify({
        ...Object.fromEntries(KEYS.map((k) => [k, !!look[k]])),
        lean: look.lean,
        curtains: look.curtains,
        leafBits: look.leafBits,
        snowfall: look.snowfall,
        times: changedLight(look.times),
        hour: look.hour,
        v: VERSION,
      }),
    );
  } catch {
    // storage blocked: the switches last until the page closes
  }
}
