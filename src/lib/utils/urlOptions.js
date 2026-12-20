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
//   live    = 1 | 0                     the Graphics panel's Debug switch for this load, not saved (quality.js loadDebug)
//   debug, off, set, seed, t, perf, dpr, aa, stage, shot, maxpx: inspection (see scene/index.js's header)
// Plant preview (#/vegetation?…, read by VegetationPreview.svelte):
//   plant, seed, lod, az, el, d, ty, leaves, bare, variant, clean

const NO_WINDOW = typeof window === 'undefined'; // tools under Node import the scene modules

/** The scene's options: the query string before the #. Empty under Node. */
export function sceneOptions() {
  return new URLSearchParams(NO_WINDOW ? '' : window.location.search);
}

/** The plant preview's options: the query string after `#/vegetation?`. */
export function hashOptions() {
  return new URLSearchParams(NO_WINDOW ? '' : (window.location.hash.split('?')[1] ?? ''));
}

/** Loads the page again with one scene option set, or removed when `value` is null. */
export function reloadWithOption(name, value) {
  reloadWithOptions({ [name]: value });
}

/** Updates several scene options in one navigation. */
export function reloadWithOptions(options) {
  const url = new URL(window.location.href);
  for (const [name, value] of Object.entries(options)) {
    if (value == null) url.searchParams.delete(name);
    else url.searchParams.set(name, value);
  }
  window.location.assign(url);
}
