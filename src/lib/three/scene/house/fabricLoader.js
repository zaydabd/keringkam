// The fabrics in the room (scene/index.js, after house/fabrics.js): settled in Workers while the
// rest loads, then placed with their 512 px photos. A fabric's 2048 px photo loads when its view
// is chosen (showFull), and every one once the room is shown (roomShown) unless only previews are
// wanted: before it, unpacking them held the picture up.

import * as THREE from 'three';
import { toonGradient } from '../../../utils/three.js';
import { PLAN } from '../world/plan.js';
import { drapeAll, fabricGeometry, partColour, fabricIndex } from './fabrics.js';
import { createTextureStore, fabrics as FABRIC_PHOTOS } from '../../common.js';
import { clayMaterial, FLAT_GREY } from '../shared/debugMaterials.js';
import { labelWind } from '../../windLabel.js';
import { labelShadow } from '../../shadowLabel.js';
import { clothHang } from './clothHang.js';

/**
 * Starts settling the fabrics and adds their group to `scene`. `onMade(meshes)` is called once they
 * are made, before their shaders are built (the wind patches them then: scene/wind/), then
 * `warm(group)` builds those (a promise; it may be left out); `after`: a promise to wait for first, or null;
 * `onPlaced(stats)` once they are in the room (or with null if that failed); `onFull()` once
 * every full photo is shown.
 * Returns { group, pending, showFull(name), roomShown(), mesh(name), dispose() }: mesh() is a fabric's settled
 * mesh once it is in the room (house/fabricFloat.js lifts a copy of it).
 */
export function loadFabrics({
  renderer,
  scene,
  theme,
  clay,
  flat,
  stage,
  previewsOnly,
  after = null,
  warm = null,
  onMade,
  onPlaced,
  onFull,
}) {
  const group = new THREE.Group();
  group.visible = !stage;
  scene.add(group);
  const store = clay ? null : createTextureStore(renderer);
  const meshes = new Map();
  // The room's light ramp, in grey: its bands are tinted (warm lights, rosy darks), which turned a
  // lilac photo yellow-green. The cloth keeps the photo's own hues.
  let gradient = null;
  let pending = true;
  let destroyed = false;
  const at = performance.now();
  let roomShown;
  const room = new Promise((resolve) => (roomShown = resolve));

  // With the window view on screen (`after`), a cloth at a time: together they stopped it for 0.3 s.
  const pause = () => (after ? new Promise((resolve) => requestAnimationFrame(resolve)) : null);

  const settling = drapeAll();
  Promise.all([settling, after])
    .then(async ([results]) => {
      if (destroyed) return;
      const settledMs = performance.now() - at;
      const maps = clay ? [] : await Promise.all(PLAN.fabrics.map((f) => store.get(fabricIndex(f.fabric), 'preview')));
      if (destroyed) return;
      const staged = new THREE.Group();
      gradient = toonGradient(
        theme.shading.bands.map((b) => Array(3).fill((b[0] + b[1] + b[2]) / 3)),
        { smooth: theme.shading.smooth },
      );
      for (const [k, f] of PLAN.fabrics.entries()) {
        await pause();
        if (destroyed) return;
        const g = fabricGeometry(results[k], FABRIC_PHOTOS[fabricIndex(f.fabric)].crop, f);
        partColour(g, k);
        const material = clay
          ? clayMaterial({ fog: false, side: THREE.DoubleSide })
          : new THREE.MeshToonMaterial({
              map: flat ? null : maps[k],
              color: flat ? new THREE.Color(FLAT_GREY) : new THREE.Color(...theme.fabric.balance),
              gradientMap: gradient,
              fog: false,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 1,
              depthWrite: true, // opaque, as in the photos: at 0.95 the chair showed through the black scarf (5% of a lit chair is half the cloth's own value)
              // The photo's own colours (no part tint; the ink still reads the part id from the
              // colour attribute). Alpha 0 in the scene buffer marks the cloth, so the ink, the
              // pigment and the grade leave it close to its photo (theme.fabric).
              blending: THREE.CustomBlending,
              blendSrc: THREE.SrcAlphaFactor,
              blendDst: THREE.OneMinusSrcAlphaFactor,
              blendSrcAlpha: THREE.ZeroFactor,
              blendDstAlpha: THREE.ZeroFactor,
            });
        // It moves in the wind (scene/wind/cloth.js) where it hangs free of its piece (clothHang,
        // worked out when the wind asks); over the window rail, only on the room's side.
        let hangs = null;
        const hang = () => (hangs ??= clothHang(g, f.on));
        await pause();
        if (after) hang();
        labelWind(material, 'cloth', {
          name: f.name,
          onWindow: f.on.startsWith('window'),
          hang,
        });
        const mesh = new THREE.Mesh(g, material);
        mesh.name = `fabric-${f.name}`;
        mesh.receiveShadow = true;
        labelShadow(mesh, { lights: ['sun', 'sky', 'side'] }); // like the furniture it lies on
        mesh.userData.aoBothSides = true; // seen from its back, the AO showed the chair behind through it (post/ao.js)
        staged.add(mesh);
        meshes.set(f.name, mesh);
      }
      await pause();
      if (destroyed) return;
      onMade?.([...meshes.values()]);
      // Their shaders are built off the frame (in parallel where the driver can) before they join the room.
      const compileAt = performance.now();
      await warm?.(staged).catch(console.error);
      if (destroyed) return;
      const compileMs = performance.now() - compileAt;
      group.add(...staged.children);
      pending = false;
      onPlaced({
        settledMs: Math.round(settledMs),
        compileMs: Math.round(compileMs),
        readyMs: Math.round(performance.now() - at),
        steps: results.map((r) => r.steps),
        simMs: results.map((r) => Math.round(r.ms)),
      });
      // Then every fabric's full photo, one after another, so the room views show them sharp too
      // (the 512 px previews blur at a laptop's 2x).
      if (!previewsOnly)
        (async () => {
          await room;
          for (const name of meshes.keys()) if (!destroyed) await showFull(name);
          onFull?.();
        })();
    })
    .catch((e) => {
      console.error('fabrics', e);
      pending = false;
      onPlaced(null);
    });

  /** Swaps a fabric's 512 px photo for its full one (once loaded); resolves when it is shown. */
  function showFull(name) {
    const mesh = meshes.get(name);
    if (!store || !mesh || flat) return Promise.resolve();
    const place = PLAN.fabrics.find((f) => f.name === name);
    return store.get(fabricIndex(place.fabric), 'full').then((t) => {
      if (!t || destroyed) return;
      mesh.material.map = t;
      mesh.material.needsUpdate = true;
    });
  }

  return {
    group,
    showFull,
    roomShown,
    mesh: (name) => (pending ? null : (meshes.get(name) ?? null)),
    get pending() {
      return pending;
    },
    dispose() {
      destroyed = true;
      for (const m of meshes.values()) m.material.dispose();
      gradient?.dispose();
      store?.dispose();
    },
  };
}
