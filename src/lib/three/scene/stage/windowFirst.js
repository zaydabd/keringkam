// The opening (the user, 2026-12-24: "we enter the look from window first which then blows wind.. then
// it goes to the room view.. this would allow the room to load while the window is showing", and "what's
// supposed to load is the window view original"): the page opens on the view out of the window as soon as
// that can be drawn, its clouds too. What it does not see (the furniture's cloths, the pot plants) is got
// ready meanwhile, a little a frame. With nothing left to do a push of wind comes in, and the camera moves
// back to the seat.
// ?first=all waits for everything instead, as do the addresses that ask for a view or a measurement.

import * as THREE from 'three';
import { drawn, warmShaders, waysDrawn } from './warmShaders.js';

const AT_ONCE = 4; // materials whose shaders are built side by side meanwhile
const SETTLE_FRAMES = 4; // frames drawn with everything in before the camera moves
const GUST = 1000; // ms the push of wind is watched from the window before the camera moves
const UNSEEN_LAYER = 30; // drawUnseen's own
const ASKS_FOR_ALL = ['view', 'stage', 'perf', 't', 'shot', 'off', 'eye', 'cam', 'yaw', 'pitch', 'fov', 'look'];

/** Whether an address (its options) opens at the window. */
export const opensAtWindow = (params) =>
  params.get('first') !== 'all' &&
  !ASKS_FOR_ALL.some((k) => params.has(k)) &&
  ['1', null].includes(params.get('debug'));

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

  // Draws `batch` alone, unseen, in one of the ways it will be drawn: its buffers and textures go to the
  // graphics card, and a driver that finishes a shader only at its first draw (OpenGL's) does it now.
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const lights = [];
  scene.traverse((o) => o.isLight && lights.push(o));
  function drawUnseen(batch, eye) {
    const shining = lights.filter((light) => light.layers.test(eye.layers));
    eye.layers.set(UNSEEN_LAYER);
    const was = batch.map((o) => o.frustumCulled);
    for (const o of batch) o.frustumCulled = false;
    for (const o of [...shining, ...batch]) o.layers.enable(UNSEEN_LAYER);
    for (const p of parts) p.visible = true;
    const shadowsAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; // the shadows are drawn with the picture, not here
    const to = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, eye);
    renderer.setRenderTarget(to);
    renderer.shadowMap.autoUpdate = shadowsAuto;
    for (const p of parts) p.visible = false;
    for (const o of [...shining, ...batch]) o.layers.disable(UNSEEN_LAYER);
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
     * `pending()`: whether some part is still on its way; `target` and `overrides`: warmShaders's; `onWhole()`: the parts are in the scene, before
     * their first frame; `gust()`; `move(name)`: to the view asked for, `moving()`: whether it
     * is on its way; `onArrived()`: it has got there.
     */
    async load({ shaders, pending, target: into, overrides, onWhole, gust, move, moving, onArrived }) {
      await nextFrame();
      while (pending() && !gone) await nextFrame();
      parts.forEach((p, i) => {
        p.visible = false;
        homes[i].add(p);
      });
      const batches = byMaterial(parts);
      for (let i = 0; i < batches.length && !gone; i += AT_ONCE) {
        const some = batches.slice(i, i + AT_ONCE);
        const few = { traverse: (visit) => some.flat().forEach(visit) };
        // building ahead only saves stops: the parts come in whether it worked or not
        await warmShaders(renderer, few, camera, { target: into, overrides, lit: scene }).catch(console.error);
        await nextFrame();
      }
      const eye = camera.clone();
      for (const batch of batches)
        for (const run of waysDrawn(batch, eye, { overrides, lit: scene })) {
          if (gone) return;
          run((objects) => drawUnseen(objects, eye));
          await nextFrame();
        }
      if (gone) return;
      // In the picture one after another: each brings its shadows, a stop for all of them together (OpenGL's
      // driver: 0.5 s).
      const shown = batches.flat().filter((o) => o.visible);
      for (const o of shown) o.visible = false;
      for (const p of parts) p.visible = true;
      for (const batch of batches) {
        for (const o of batch) o.visible = shown.includes(o);
        await nextFrame();
      }
      if (gone) return;
      onWhole();
      for (let i = 0; i < SETTLE_FRAMES && !gone; i++) await nextFrame();
      target.dispose();
      if (gone) return;
      // the seat after the wind; another view the visitor asked for at once
      gust();
      const watched = performance.now() + GUST;
      while (want === 'seat' && performance.now() < watched && !gone) await nextFrame();
      if (gone) return;
      whole = true;
      move(want);
      do await nextFrame();
      while (moving() && !gone);
      if (gone) return;
      onArrived();
      shaders?.dropUnused();
    },
    dispose() {
      gone = true;
      target.dispose();
    },
  };
}
