// The one place the app reads its URL options. All are optional: the plain address
// (http://localhost:5173/) shows the full scene.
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
//   flood   = on | n                   the river comes in at the start, or is held n m over the floor (n,m: in the room, and outside) (scene/flood/)
//   live    = 1 | 0                     the Graphics panel's Debug switch for this load, not saved (quality.js loadDebug)
//   debug   = 1 for stats and the inspection handle, or a named diagnostic view
//   off, set, seed, t, perf, dpr, aa, stage, shot, maxpx: inspection (see scene/index.js's header)
// Plant preview (#/vegetation?…, read by VegetationPreview.svelte):
//   plant, seed, lod, az, el, d, ty, leaves, bare, variant, clean

const NO_WINDOW = typeof window === 'undefined'; // tools under Node import the scene modules

/** The scene's options: the query string before the #. Empty under Node. */
export function sceneOptions() {
  return new URLSearchParams(NO_WINDOW ? '' : window.location.search);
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

/** Keeps one scene option in the address without loading the page: what shows now shows again after a reload. */
export function keepOption(name, value) {
  window.history.replaceState(window.history.state, '', withOptions({ [name]: value }));
}

/** Loads the page again with one scene option set, or removed when `value` is null. */
export function reloadWithOption(name, value) {
  reloadWithOptions({ [name]: value });
}

/** Updates several scene options in one navigation. */
export function reloadWithOptions(options) {
  window.location.assign(withOptions(options));
}

function withOptions(options) {
  const url = new URL(window.location.href);
  for (const [name, value] of Object.entries(options)) {
    if (value == null) url.searchParams.delete(name);
    else url.searchParams.set(name, value);
  }
  return url;
}
