// A fabric's view (stage/shots.js 'fabric-<name>'): its cloth lifts off the furniture and floats
// to the left of the screen, where the page leaves room for it (setBox: FabricPanel.svelte's empty
// box), and lies there almost flat, a little turned, as the photo shows it. Leaving the view, it
// floats back down onto its piece.
//
// The cloth in flight is a copy of the settled mesh (house/fabricLoader.js): the same triangles,
// photo and colours, its own positions. Each point moves from where it lies on the furniture to
// its place on the photo, laid out flat in front of the camera, so a folded cloth unfolds on the
// way (its second layer carries the photo's next part: house/fabrics.js). The photo's top end
// leads, so it peels off. Once it has landed it rides with the camera and stays still on the
// screen, whatever the pointer does. It is in the AO like the room (post/ao.js): left out, the
// room's AO behind it showed through it. While it flies, moving() asks for the AO again.

import * as THREE from 'three';
import { PLAN } from '../world/plan.js';
import { fabricIndex } from '../world/fabrics.js';
import { fabrics as FABRIC_PHOTOS } from '../../common.js';

const LIFT_SECONDS = 1.6; // the flight, either way (the camera's move takes 2.2 s: stage/shots.js)
const LEAD = 0.35; // the share of the flight by which the photo's top end leads its bottom end
const ARC = 0.12; // m: how far it rises above the straight line, midway
const DEPTH = 0.45; // m in front of the camera (its near plane is 0.2 m), nearer than the room in every fabric shot
const FILL = 0.9; // of the page's box it fills (it is turned, so its nearer side looks larger)
const ROLL = THREE.MathUtils.degToRad(-4); // turned like a photo laid down by hand
const YAW = THREE.MathUtils.degToRad(12); // its right side a little back, so it reads as cloth, not a picture
const RIPPLE = 0.015; // of its height: the soft waves it keeps

const ease = (x) => x * x * (3 - 2 * x);

/** Each point's place on the photo: across (0..1, left to right) and up (0..1, bottom to top). */
function uv(geometry, crop) {
  const src = geometry.attributes.uv.array;
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 2) {
    out[i] = (src[i] - crop.u0) / (crop.u1 - crop.u0);
    out[i + 1] = (src[i + 1] - crop.v0) / (crop.v1 - crop.v0);
  }
  return out;
}

/**
 * The triangles turned to face the camera once the cloth lies flat: the settled mesh's face one
 * way or the other (a flipped photo, its second layer, a fold across). Seen from behind, the AO's
 * own render (post/ao.js, one-sided) left them out and the room's AO showed through the cloth.
 */
function frontFacing(index, onPhoto) {
  const out = new Uint32Array(index.length);
  for (let k = 0; k < index.length; k += 3) {
    const [a, b, c] = [index[k], index[k + 1], index[k + 2]];
    const area = (onPhoto[b * 2] - onPhoto[a * 2]) * (onPhoto[c * 2 + 1] - onPhoto[a * 2 + 1]) - (onPhoto[b * 2 + 1] - onPhoto[a * 2 + 1]) * (onPhoto[c * 2] - onPhoto[a * 2]);
    out.set(area < 0 ? [a, c, b] : [a, b, c], k);
  }
  return new THREE.BufferAttribute(out, 1);
}

/**
 * The floating cloths. `fabrics`: the fabric loader (its settled meshes); `canvas`: for the
 * screen's size in CSS pixels. Returns { show(name | null), retry(), setBox(rect), update(dt),
 * moving(), dispose() }: update() goes after the camera's matrices are set for the frame.
 */
export function createFabricFloat({ scene, camera, canvas, fabrics }) {
  const floats = new Map(); // name -> one cloth's flight
  let wanted = null;
  let box = null; // { x, y, width, height } in CSS pixels, from the page
  const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const inverse = new THREE.Matrix4();
  const up = new THREE.Vector3();
  const p = new THREE.Vector3();
  const turn = new THREE.Matrix4().makeRotationY(YAW).premultiply(new THREE.Matrix4().makeRotationZ(ROLL));

  function make(name) {
    const source = fabrics.mesh(name);
    if (!source) return null; // not settled yet: show() is called again once it is (scene/index.js)
    const place = PLAN.fabrics.find((f) => f.name === name);
    const crop = FABRIC_PHOTOS[fabricIndex(place.fabric)].crop;
    const sg = source.geometry;
    const n = sg.attributes.position.count;
    const g = new THREE.BufferGeometry();
    g.setIndex(frontFacing(sg.index.array, uv(sg, crop)));
    g.setAttribute('uv', sg.attributes.uv);
    g.setAttribute('color', sg.attributes.color); // the ink tells it apart by this (style/toon.js)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    // Where each point lies on the furniture (world), and on the photo: a across, b up (0..1).
    source.updateMatrixWorld();
    const lying = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.fromBufferAttribute(sg.attributes.position, i).applyMatrix4(source.matrixWorld).toArray(lying, i * 3);
    const onPhoto = uv(sg, crop);
    // Its own material: the settled one's look without the wind and sun patches made for that mesh.
    const material = source.material.clone();
    material.userData = {}; // no wind label (windLabel.js): the wind and the ink's moving lines leave it alone
    const mesh = new THREE.Mesh(g, material);
    mesh.name = `fabric-float-${name}`;
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true; // lit as the room lights it: without the walls' shadow, the sun turned it white
    mesh.visible = false;
    scene.add(mesh);
    return { name, source, mesh, size: place.size, lying, onPhoto, flat: new Float32Array(n * 3), t: 0, dir: 0, landed: '' };
  }

  // The flat cloth in the camera's space: fitted into the page's box at DEPTH, turned, rippled.
  function layOut(f) {
    const W = canvas.clientWidth || 1;
    const H = canvas.clientHeight || 1;
    const b = box ?? { x: W * 0.06, y: H * 0.12, width: W * 0.3, height: H * 0.72 };
    const [w, l] = f.size; // m, unfolded
    const perPx = (2 * DEPTH * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / H; // camera-space m per CSS pixel at DEPTH
    const scale = Math.min(b.width / w, b.height / l) * FILL * perPx;
    const cx = (b.x + b.width / 2 - W / 2) * perPx;
    const cy = -(b.y + b.height / 2 - H / 2) * perPx;
    const key = [cx, cy, scale].map((x) => x.toFixed(5)).join();
    if (key === f.landed) return false;
    f.landed = key;
    const { onPhoto, flat } = f;
    for (let i = 0; i < onPhoto.length / 2; i++) {
      const a = onPhoto[i * 2];
      const v = onPhoto[i * 2 + 1];
      const z = RIPPLE * l * Math.sin(v * Math.PI * 3 + a * 1.7) * Math.sin(a * Math.PI);
      p.set((a - 0.5) * w, (v - 0.5) * l, z).multiplyScalar(scale).applyMatrix4(turn);
      flat[i * 3] = p.x + cx;
      flat[i * 3 + 1] = p.y + cy;
      flat[i * 3 + 2] = p.z - DEPTH;
    }
    return true;
  }

  /** Lifts `name`'s cloth (null: none) and sends any other back down. */
  function show(name) {
    wanted = name;
    if (name && !floats.has(name)) {
      const f = make(name);
      if (f) floats.set(name, f);
    }
    for (const f of floats.values()) {
      f.dir = f.name === name ? 1 : -1;
      if (f.dir > 0) {
        f.mesh.visible = true;
        f.source.visible = false;
      }
      if (reduced?.matches) f.t = f.dir > 0 ? 1 : 0;
    }
  }

  let wrote = false; // a cloth's shape changed this frame
  function update(dt) {
    wrote = false;
    for (const f of floats.values()) {
      if (!f.mesh.visible) continue;
      f.t = THREE.MathUtils.clamp(f.t + (f.dir * dt) / LIFT_SECONDS, 0, 1);
      if (f.t === 0 && f.dir < 0) {
        f.mesh.visible = false;
        f.source.visible = wrote = true;
        continue;
      }
      if (f.mesh.material.map !== f.source.material.map) {
        f.mesh.material.map = f.source.material.map; // the full photo, once loaded (fabricLoader.js showFull)
        f.mesh.material.needsUpdate = true;
      }
      const moved = layOut(f);
      const position = f.mesh.geometry.attributes.position;
      if (f.t < 1) {
        // In flight: from where it lies (brought into the camera's space) to its flat place.
        inverse.copy(camera.matrixWorld).invert();
        up.set(0, 1, 0).transformDirection(inverse);
        const { lying, flat, onPhoto } = f;
        const arr = position.array;
        for (let i = 0; i < arr.length / 3; i++) {
          const e = ease(THREE.MathUtils.clamp(f.t * (1 + LEAD) - LEAD * (1 - onPhoto[i * 2 + 1]), 0, 1));
          p.fromArray(lying, i * 3).applyMatrix4(inverse);
          const lift = Math.sin(Math.PI * e) * ARC;
          arr[i * 3] = p.x + (flat[i * 3] - p.x) * e + up.x * lift;
          arr[i * 3 + 1] = p.y + (flat[i * 3 + 1] - p.y) * e + up.y * lift;
          arr[i * 3 + 2] = p.z + (flat[i * 3 + 2] - p.z) * e + up.z * lift;
        }
        f.landed = ''; // lay it out again once it lands
        position.needsUpdate = wrote = true;
        f.mesh.geometry.computeVertexNormals();
      } else if (moved) {
        position.array.set(f.flat);
        position.needsUpdate = wrote = true;
        f.mesh.geometry.computeVertexNormals();
      }
      f.mesh.matrix.copy(camera.matrixWorld); // it rides with the camera
      f.mesh.matrixWorldNeedsUpdate = true;
    }
  }

  return {
    show,
    /** Re-tries the wanted cloth: for when the fabrics are settled after the view was chosen. */
    retry: () => show(wanted),
    /** The page's room for the floating cloth: { x, y, width, height } in CSS pixels. */
    setBox(rect) {
      box = rect && rect.width > 0 && rect.height > 0 ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null;
    },
    update,
    /** Whether a cloth moved this frame (in flight, landed, laid out again or put back). */
    moving: () => wrote,
    dispose() {
      for (const f of floats.values()) {
        scene.remove(f.mesh);
        f.mesh.material.dispose();
      }
      floats.clear();
    },
  };
}
