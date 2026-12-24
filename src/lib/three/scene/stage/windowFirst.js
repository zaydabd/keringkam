// The opening (the user, 2026-12-24: "we enter the look from window first which then blows wind.. then
// it goes to the room view.. this would allow the room to load while the window is showing", and "what's
// supposed to load is the window view original"): the page opens on the view out of the window as soon as
// that can be drawn, with a push of wind coming in. What it does not see (the furniture's cloths, the
// pot plants) is got ready meanwhile, a little a frame; then the camera moves back to the seat.
// ?first=all waits for everything instead, as do the addresses that ask for a view or a measurement.

import * as THREE from 'three';
import { warmShaders } from './warmShaders.js';

const AT_ONCE = 4; // materials whose shaders are built side by side meanwhile
const SETTLE_FRAMES = 4; // frames drawn with everything in before the camera moves
const GUST = 1500; // ms the push of wind is watched from the window, at least, while the rest loads
const LEFTOVERS = 10000; // ms after the clouds' tables start before the started shaders nothing asked for are freed
const UNSEEN_LAYER = 30; // drawUnseen's own
const ASKS_FOR_ALL = ['view', 'stage', 'perf', 't', 'shot', 'off', 'eye', 'cam', 'yaw', 'pitch', 'fov', 'look'];

/** Whether an address (its options) opens at the window. */
export const opensAtWindow = (params) =>
  params.get('first') !== 'all' &&
  !ASKS_FOR_ALL.some((k) => params.has(k)) &&
  ['1', null].includes(params.get('debug'));

const drawn = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material;

/** The things drawn under `roots`, together by material. */
export function byMaterial(roots) {
  const groups = new Map();
  for (const root of roots)
    root.traverse((o) => {
      if (!drawn(o)) return;
      const key = Array.isArray(o.material) ? o.material[0] : o.material;
      groups.set(key, [...(groups.get(key) ?? []), o]);
    });
  return [...groups.values()];
}

/**
 * Takes `parts` (groups the window view does not see) out of `scene` at once. Returns
 * { frame(), load({...}), go(name), dispose() }: frame() after each drawn frame; load() once the window
 * view is on screen; go() keeps a view asked for meanwhile, and says whether it did.
 */
export function createOpening({ renderer, scene, camera, parts }) {
  let gone = false;
  let whole = false; // the parts are in the picture
  let want = 'seat';
  let waiting = [];
  const homes = parts.map((p) => p.parent);
  for (const p of parts) p.removeFromParent();

  const nextFrame = () => new Promise((resolve) => waiting.push(resolve));

  // Draws `batch` alone, unseen: its buffers and textures go to the graphics card, and a driver that
  // finishes a shader only at its first draw does it now.
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const lights = [];
  scene.traverse((o) => o.isLight && lights.push(o));
  function drawUnseen(batch) {
    const eye = camera.clone();
    eye.layers.set(UNSEEN_LAYER);
    const was = batch.map((o) => o.frustumCulled);
    for (const o of batch) o.frustumCulled = false;
    for (const o of [...lights, ...batch]) o.layers.enable(UNSEEN_LAYER);
    for (const p of parts) p.visible = true;
    const shadowsAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; // the shadows are drawn with the picture, not here
    const to = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, eye);
    renderer.setRenderTarget(to);
    renderer.shadowMap.autoUpdate = shadowsAuto;
    for (const p of parts) p.visible = false;
    for (const o of [...lights, ...batch]) o.layers.disable(UNSEEN_LAYER);
    batch.forEach((o, i) => (o.frustumCulled = was[i]));
  }

  return {
    frame() {
      const now = waiting;
      waiting = [];
      for (const resolve of now) resolve();
    },
    go(name) {
      if (!whole) want = name;
      return !whole;
    },
    /**
     * Gets the parts ready and brings them in. `shaders`: the started ones (shadersFirst.js),
     * `pending()`: whether some part is still on its
     * way; `target` and `overrides`: warmShaders's; `onWhole()`: the parts are in the scene, before
     * their first frame; `gust()`; `move(name)`: to the view asked for, `moving()`: whether it
     * is on its way; `startSky()`: the clouds' tables, worked out once it has arrived.
     */
    async load({ shaders, pending, target: into, overrides, onWhole, gust, move, moving, startSky }) {
      await nextFrame();
      gust();
      const watched = performance.now() + GUST;
      // Building ahead only saves stops: the parts come in whether it worked or not.
      await shaders?.startRest(nextFrame).catch(console.error);
      while (pending() && !gone) await nextFrame();
      parts.forEach((p, i) => {
        p.visible = false;
        homes[i].add(p);
      });
      const batches = byMaterial(parts);
      for (let i = 0; i < batches.length && !gone; i += AT_ONCE) {
        const some = batches.slice(i, i + AT_ONCE);
        // three only asks what it builds for to walk its objects
        const few = { traverse: (visit) => some.flat().forEach(visit), traverseVisible() {} };
        await warmShaders(renderer, few, camera, { target: into, overrides, lit: scene }).catch(console.error);
        await nextFrame();
      }
      for (const batch of batches) {
        if (gone) return;
        drawUnseen(batch);
        await nextFrame();
      }
      if (gone) return;
      for (const p of parts) p.visible = true;
      onWhole();
      for (let i = 0; i < SETTLE_FRAMES && !gone; i++) await nextFrame();
      target.dispose();
      if (gone) return;
      // the seat after the wind; another view the visitor asked for at once
      while (want === 'seat' && performance.now() < watched && !gone) await nextFrame();
      if (gone) return;
      whole = true;
      move(want);
      // The clouds last: working out their tables stops the picture for about a second.
      do await nextFrame();
      while (moving() && !gone);
      await shaders?.restBuilt(nextFrame).catch(console.error);
      if (gone) return;
      startSky();
      const late = performance.now() + LEFTOVERS;
      while (performance.now() < late && !gone) await nextFrame();
      if (!gone) shaders?.dropUnused();
    },
    dispose() {
      gone = true;
      target.dispose();
    },
  };
}
