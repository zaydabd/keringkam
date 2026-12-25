// What the measuring scripts and tests may ask of the page. Nothing here is read from the address: an address
// sets nothing (the user, 2026-12-26: "get rid of links etc", "delete all of them to clean up"). A script puts its
// options on the window before the page loads (scripts/measure/open.mjs, or window.__test = 'quality=high&t=10').
//
//   quality = lightest | low | phone | medium | high   a graphics preset, not saved (quality.js)
//   live    = 1 | 0            the Debug switch, not saved (quality.js loadDebug)
//   hour    = 7..18            the time of day; sway = off stops the wind (look.js)
//   theme   = original | detailed | clay               (themes/index.js)
//   view    = seat | window | fabric-<name>            the shot to start in
//   eye, yaw, pitch, fov       a free camera (stage/camera.js)
//   t       = seconds          stops the clock, so two pictures match
//   dpr     = n                the pixel ratio, never stepped down
//   perf    = seconds a shot   the timed run (shared/perf.js)
//   off     = ink, pigment, aa, outside, house, ao, contact, gloss, rays, glow, sunbounce, bloom, clouds, or a
//             light (sun, sky, side, bounce, skyshadow): left out, to see what each costs
//   ready   = off | skies      works everything out, or all but the skies (loadReadyMade.js, loadSkies.js)
//   debug   = 1 for stats and the inspection handle, or a diagnostic view (DEBUG_VIEWS)

/** The options a script set. Empty for every visitor, and under Node. */
export const testOptions = () => new URLSearchParams(globalThis.window?.__test ?? '');

// Only an explicit diagnostic view may change the picture. The measurement scripts
// use debug=1 to inspect the same scene visitors see.
const DEBUG_VIEWS = new Set([
  'nopost',
  'flat',
  'silhouette',
  'ao',
  'gloss',
  'meter',
  'fabric-mask',
  'paint-pigment',
  'paint-edge',
  'paint-bleed',
  'water-normal',
  'water-fresnel',
  'water-filter',
  'water-reflection',
  'water-body',
  'water-crest',
  'water-lost',
  'water-foam',
  'water-wind',
]);

export function debugOptions(params) {
  const value = params.get('debug');
  return {
    inspecting: value !== null && value !== '0' && value !== 'false',
    view: DEBUG_VIEWS.has(value) ? value : null,
  };
}
