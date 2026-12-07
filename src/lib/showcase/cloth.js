// Which fabric photo lies on each place in the room: the `cloth` of its entry in fabrics.js,
// checked against the photos there are (manifest.json). Plain data, so the room's plan
// (three/scene/world/plan.js) and its cloth Workers can use it too.

import manifest from '../../assets/textures/fabrics-ktx2/manifest.json' with { type: 'json' };
import { SHOWCASE } from './fabrics.js';

const NAMES = new Set(manifest.map((m) => m.name));

/** The photo for `place` from the settings, or `fallback` when it is not set or not a photo. */
export function clothFor(place, fallback) {
  const cloth = SHOWCASE.find((s) => s.place === place)?.cloth;
  if (cloth && NAMES.has(cloth)) return cloth;
  if (cloth) console.warn(`[showcase] "${cloth}" (${place}) is not a fabric photo; using "${fallback}"`);
  return fallback;
}
