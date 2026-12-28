// What happens to the finished scene before its first frame, in order. Each step needs the ones
// before it, so they are listed here and nowhere else (the user, 2026-12-22: the optimisations
// "clearer for maintainability"; the map of all of them is PERFORMANCE.md).
//
// settleScene, once everything is built:
//   1. settings   the tree and outline settings are applied. First: joining ends them.
//   2. join       what the settings leave undrawn goes, and the plants join into fewer meshes
//                 (vegetation/joinMeshes.js, joinVines.js).
//   3. sort       each mesh's parts by the views they show in; what never shows goes (stage/seenParts.js). The
//                 reflection trim learns what shows in the river (style/mirrorTrim.js setShown).
//                 After 2: the lists are of the joined meshes; before 4, so what goes is not packed.
//   4. pack       their vertex data in its smallest form (geometry/packGeometry.js). After 2, which joins
//                 the arrays as they were made; before 6, whose twins share the packed data.
//   5. measure    the lists of meshes made before the join are made again: what the room's walls
//                 hide (stage/viewCull.js) and what the ink skips.
//   6. outlines   the outline trim scores the joined plants (style/inkTrim.js). Before 9: it reads
//                 their vertex data.
//   7. wind       the ink's materials get the wind of what they outline, the joined meshes' too.
// warmAndFree, after the sun's effects and the camera are made:
//   8. shaders    all built side by side (stage/warmShaders.js).
//   9. free       the reflection trim scores the plants, everything is drawn once unseen so that all is
//                 on the graphics card (stage/sendToCard.js), and their vertex data leaves the page
//                 (riverside/index.js release). Last: nothing can read it after.

import { breathe } from '../../../utils/breathe.js';
import { packScene } from '../../geometry/packGeometry.js';
import { warmShaders } from './warmShaders.js';
import { sendToCard } from './sendToCard.js';

/**
 * Steps 1 to 7. `applySettings` and `skipInk` are the scene's own (scene/index.js applyTrees, setInkSkip); viewCull
 * and wind may be null; `sort` makes the seen parts (stage/seenParts.js createSeenParts), which it resolves to.
 */
export async function settleScene({
  applySettings,
  scene,
  landscape,
  house,
  sort,
  viewCull,
  skipInk,
  inkTrim,
  wind,
  outline,
  pack = packScene,
}) {
  applySettings();
  await breathe();
  landscape.prune?.();
  await breathe();
  house.prunePlants?.();
  await breathe();
  const seen = await sort();
  landscape.setMirrored?.(seen.mirrored);
  await breathe();
  await pack(scene);
  viewCull?.rescan(seen.meshes);
  skipInk();
  inkTrim.swap(true);
  inkTrim.swap(false);
  await breathe();
  wind?.patchOverrides(outline.overrides);
  return seen;
}

/**
 * Steps 8 and 9. `target` and `overrides`: warmShaders's; `shadows`: stage/shadows.js. `onWarm(ms)` runs between them. Resolves to
 * whether the scene is still there to draw (`isDestroyed`).
 */
export async function warmAndFree({
  landscape,
  renderer,
  scene,
  camera,
  shadows,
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
  await landscape.release?.(() => sendToCard({ renderer, scene, camera, shadows, isDestroyed }));
  return !isDestroyed();
}
