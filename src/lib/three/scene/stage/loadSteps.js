// What happens to the finished scene before its first frame, in order. Each step needs the ones
// before it, so they are listed here and nowhere else (the user, 2026-12-22: the optimisations
// "clearer for maintainability"; the map of all of them is PERFORMANCE.md).
//
// settleScene, once everything is built:
//   1. settings   the tree, outline and reflection settings are applied. First: joining ends them.
//   2. join       what the settings leave undrawn goes, and the plants join into fewer meshes
//                 (vegetation/joinMeshes.js, joinVines.js). Skipped with Debug on, so that the
//                 settings can still change.
//   3. measure    the lists of meshes made before the join are made again: what the room's walls
//                 hide (stage/viewCull.js) and what the ink skips.
//   4. outlines   the outline trim scores the joined plants (style/inkTrim.js). Before 7: it reads
//                 their vertex data.
//   5. wind       the ink's materials get the wind of what they outline, the joined meshes' too.
// warmAndFree, after the sun's effects and the camera are made:
//   6. shaders    all built side by side (stage/warmShaders.js).
//   7. free       the reflection trim scores the plants, they are drawn once unseen so that all are
//                 on the graphics card, and their vertex data leaves the page
//                 (riverside/index.js release). Last: nothing can read it after. Skipped with Debug on.

import { warmShaders } from './warmShaders.js';

/**
 * Steps 1 to 5. `live`: the Debug switch (quality.js LIVE_DEBUG). `applySettings` and `skipInk` are
 * the scene's own (scene/index.js applyTrees, setInkSkip); viewCull and wind may be null.
 */
export function settleScene({ live, applySettings, landscape, house, viewCull, skipInk, inkTrim, wind, outline }) {
  applySettings();
  if (!live) {
    landscape.prune?.();
    house.prunePlants?.();
  }
  viewCull?.rescan();
  skipInk();
  inkTrim.swap(true);
  inkTrim.swap(false);
  wind?.patchOverrides(outline.overrides);
}

/**
 * Steps 6 and 7. `target` and `overrides`: warmShaders's. `onWarm(ms)` runs between them. Resolves to
 * whether the scene is still there to draw (`isDestroyed`).
 */
export async function warmAndFree({
  live,
  landscape,
  renderer,
  scene,
  camera,
  target,
  overrides,
  isDestroyed,
  onWarm,
  warm = warmShaders,
}) {
  const started = performance.now();
  await warm(renderer, scene, camera, { target, overrides });
  if (isDestroyed()) return false;
  onWarm?.(Math.round(performance.now() - started));
  if (!live) landscape.release?.({ renderer, scene, camera });
  return true;
}
