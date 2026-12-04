// The Look panel's switches (components/interior/LookPanel.svelte): the colour mix (mix.js), the
// blend's shadows and bounce (blend.js), the in-between tones (tones.js) and the wind (wind.js), all on by default and
// kept in this browser. Read once at the top (components/Interior.svelte) and passed into the
// scene (scene/index.js createScene's `lookSwitches`).

import { sceneOptions } from '../../utils/urlOptions.js';

/**
 * Each switch: its label, a line on what it does and whether changing it reloads the page (the
 * mix changes colours once, at load).
 */
export const LOOK = {
  mix: { label: 'Colour mix', note: 'One light and stronger colours outside (mix.js).', reload: true },
  shadows: { label: 'Shadows under things', note: 'Shadows under trees, bushes, hedges, benches and the railing.' },
  bounce: { label: 'Bounce light', note: 'Green from the grass below, sky blue from above.' },
  tones: { label: 'In-between tones', note: 'Lighter tops on trees and bushes (tones.js).' },
  wind: { label: 'Wind', note: 'Trees, bushes, grass and curtains move in the breeze (wind.js).' },
};
const STORE = 'keringkam.look';
const KEYS = Object.keys(LOOK);

/**
 * The switches: all on, as saved in this browser. For captures,
 * ?mix=off, ?sway=off (the wind) and ?blend=none | on | shadows,bounce (the blend switches named are
 * on, the rest off)
 * win over the saved ones without saving.
 */
export function loadLook() {
  const look = Object.fromEntries(KEYS.map((k) => [k, true]));
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    for (const k of KEYS) if (typeof saved[k] === 'boolean') look[k] = saved[k];
  } catch {
    // storage blocked or not there (tools under Node): the defaults
  }
  const p = sceneOptions();
  if (p.get('mix') === 'off') look.mix = false;
  if (p.get('sway') === 'off') look.wind = false;
  const blend = p.get('blend');
  if (blend != null) {
    const on = new Set(blend.split(','));
    for (const k of KEYS) if (k !== 'mix' && k !== 'wind') look[k] = blend === 'on' || on.has(k);
  }
  return look;
}

export function saveLook(look) {
  try {
    localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, !!look[k]]))));
  } catch {
    // storage blocked: the switches last until the page closes
  }
}
