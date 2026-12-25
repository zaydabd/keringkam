// The one place the app reads its URL options. They work only in test mode, with ?test in the address
// (?test&quality=high&hour=17): for a visitor the settings panels are the only thing that sets anything (the
// user, 2026-12-26: "ensure settings are only set by the settings panel", "get rid of links etc").
//
// Scene (query before the #, read by scene/index.js unless noted):
//   garden  = off                      hide the planting round the house (garden.js)
//   flora   = off                      hide the stylised plants and the far bank's trees (house/garden/plants.js and riverside/plants.js)
//   theme   = original | detailed | clay (themes/index.js; off = clay)
//   asm     = c | d | cd | none        the Assembly building's look (themes/outside.js; default d)
//   grade   = on                       the colour grade over the screen (off by default since 2026-12-03; post/post.js)
//   mix     = off                      the outside's colour mix (scene/style/mix.js; the Look panel's Colour mix)
//   blend   = none | on | shadows,bounce   the blend's switches for this load, not saved (scene/style/blend.js; the Look panel)
//   quality = low | medium | high      a graphics preset for this load, not saved (quality.js)
//   view    = seat | window | fabric-<name>     the camera shot to start in
//   fabrics = which fabric set         eye/yaw/pitch/fov = a free camera; look = x,y; cam = near | far
//   live    = 1 | 0                     the Graphics panel's Debug switch for this load, not saved (quality.js loadDebug)
//   first   = all                      wait for everything and open at the seat, not at the window (stage/windowFirst.js)
//   ready   = off                      work everything out instead of using the ready-made files (loadReadyMade.js)
//             skies                    the same, but with the ready-made skies (loadSkies.js)
//   debug   = 1 for stats and the inspection handle, or a named diagnostic view
//   off, set, seed, t, perf, dpr, aa, stage, shot, maxpx: inspection (see scene/index.js's header)
// Plant preview (#/vegetation?…, read by VegetationPreview.svelte):
//   plant, seed, lod, az, el, d, ty, leaves, bare, variant, clean

const NO_WINDOW = typeof window === 'undefined'; // tools under Node import the scene modules

/** `search`'s options in test mode, else none. */
export function optionsIn(search) {
  const params = new URLSearchParams(search);
  return params.has('test') ? params : new URLSearchParams();
}

/** The scene's options: the query string before the #, in test mode. Empty under Node. */
export function sceneOptions() {
  return optionsIn(NO_WINDOW ? '' : window.location.search);
}

// Only an explicit diagnostic view may change the picture. The measurement scripts
// use ?debug=1 to inspect the same scene visitors see.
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

/** The plant preview's options: the query string after `#/vegetation?`. */
export function hashOptions() {
  return new URLSearchParams(NO_WINDOW ? '' : (window.location.hash.split('?')[1] ?? ''));
}

/** Loads the page again with one scene option set, or removed when `value` is null. */
export function reloadWithOption(name, value) {
  reloadWithOptions({ [name]: value });
}

/** Loads the page again with several scene options changed; outside test mode the address keeps none. */
export function reloadWithOptions(options) {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('test')) url.search = '';
  else
    for (const [name, value] of Object.entries(options)) {
      if (value == null) url.searchParams.delete(name);
      else url.searchParams.set(name, value);
    }
  if (url.href === window.location.href)
    window.location.reload(); // assign would only jump to the #
  else window.location.assign(url);
}
