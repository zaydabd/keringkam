// The opening (the user, 2026-12-24: "loading the outside view first.. then load the room view"):
// the page opens on the view out of the window as soon as the outside alone can be drawn, and the
// room's shaders are built behind it, a few at a time. Then a still of the outside covers the first
// frames with the room in them and fades, a push of wind comes in, and the camera moves back to the seat.
// ?first=all waits for everything instead, as do the addresses that ask for a view or a measurement.

import * as THREE from 'three';
import { warmShaders } from './warmShaders.js';

const AT_ONCE = 4; // shaders' materials built side by side while the outside is shown
const SETTLE_FRAMES = 4; // frames drawn with the room under the still before it fades
const FADE = 1200; // ms, the still's
const GUST = 2400; // ms the push of wind is watched from the window before the camera moves
const ASKS_FOR_ALL = ['view', 'stage', 'perf', 't', 'shot', 'off', 'eye', 'cam', 'yaw', 'pitch', 'fov', 'look'];

/** Whether an address (its options) opens on the outside. */
export const opensOutside = (params) =>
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
 * Takes `parts` (the room's groups) out of `scene` at once. `outside`: the group shown meanwhile.
 * Returns { bare, frame(), load({...}), go(name), dispose() }: `bare` until the room is in the picture;
 * frame() after each drawn frame; load() once the outside is on screen; go() keeps a view asked for
 * meanwhile, and says whether it did.
 */
export function createOpening({ renderer, scene, camera, canvas, parts, outside }) {
  let bare = true;
  let gone = false;
  let want = 'seat';
  let still = null;
  let waiting = [];
  for (const p of parts) scene.remove(p);

  const nextFrame = () => new Promise((resolve) => waiting.push(resolve));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // Draws `batch` alone, unseen: its buffers and textures go to the graphics card, and a driver that
  // finishes a shader only at its first draw does it now.
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  function drawUnseen(batch, all) {
    const eye = camera.clone();
    eye.layers.enableAll();
    const was = all.map((o) => [o, o.visible, o.frustumCulled]);
    for (const o of all) o.visible = o.visible && batch.includes(o);
    for (const o of batch) o.frustumCulled = false;
    for (const p of parts) p.visible = true;
    const outsideShown = outside.visible;
    outside.visible = false;
    const shadowsAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; // the shadows are drawn with the picture, not here
    const to = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, eye);
    renderer.setRenderTarget(to);
    renderer.shadowMap.autoUpdate = shadowsAuto;
    outside.visible = outsideShown;
    for (const p of parts) p.visible = false;
    for (const [o, visible, culled] of was) Object.assign(o, { visible, frustumCulled: culled });
  }

  // What is on the canvas now, laid over it. Only right after a frame is drawn: the canvas is then cleared.
  function coverWithStill() {
    still = document.createElement('canvas');
    still.width = canvas.width;
    still.height = canvas.height;
    still.getContext('2d').drawImage(canvas, 0, 0);
    Object.assign(still.style, {
      position: 'absolute',
      left: `${canvas.offsetLeft}px`,
      top: `${canvas.offsetTop}px`,
      width: `${canvas.offsetWidth}px`,
      height: `${canvas.offsetHeight}px`,
      pointerEvents: 'none',
      transition: `opacity ${FADE}ms ease`,
    });
    canvas.after(still);
  }

  return {
    get bare() {
      return bare;
    },
    frame() {
      const now = waiting;
      waiting = [];
      for (const resolve of now) resolve();
    },
    go(name) {
      if (bare) want = name;
      return bare;
    },
    /**
     * Loads the room and brings it in. `shaders`: the started ones (shadersFirst.js),
     * `onShaders()` when the rest of them are built; `pending()`: whether some of it is still on its way; `target`
     * and `overrides`: warmShaders's; `onRoom()`: it is in the scene, before its first frame;
     * `gust()`; `move(name)`: to the view asked for.
     */
    async load({ shaders, onShaders, pending, target: into, overrides, onRoom, gust, move }) {
      await nextFrame();
      // Building ahead only saves stops: the room comes in whether it worked or not.
      await shaders?.startRest(nextFrame).catch(console.error);
      onShaders();
      while (pending() && !gone) await nextFrame();
      for (const p of parts) {
        p.visible = false;
        scene.add(p);
      }
      const batches = byMaterial(parts);
      const all = batches.flat();
      for (let i = 0; i < batches.length && !gone; i += AT_ONCE) {
        const some = batches.slice(i, i + AT_ONCE);
        // three only asks what it builds for to walk its objects
        const few = { traverse: (visit) => some.flat().forEach(visit), traverseVisible() {} };
        await warmShaders(renderer, few, camera, { target: into, overrides, lit: scene }).catch(console.error);
        await nextFrame();
      }
      for (const batch of batches) {
        if (gone) return;
        drawUnseen(batch, all);
        await nextFrame();
      }
      if (gone) return;
      coverWithStill();
      for (const p of parts) p.visible = true;
      bare = false;
      onRoom();
      for (let i = 0; i < SETTLE_FRAMES && !gone; i++) await nextFrame();
      if (gone) return;
      gust();
      still.style.opacity = '0';
      await wait(FADE);
      still?.remove();
      still = null;
      target.dispose();
      await wait(want === 'seat' ? GUST - FADE : 0);
      if (!gone) move(want);
    },
    dispose() {
      gone = true;
      still?.remove();
      target.dispose();
    },
  };
}
