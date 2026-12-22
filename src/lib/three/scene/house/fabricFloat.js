// A fabric's view (stage/shots.js 'fabric-<name>'): its cloth lifts off the furniture and floats
// to a pole in the room, where the page leaves room for it on the screen (setBox: FabricPanel.svelte's
// empty box), and hangs there over the wooden pole, its top end down behind it, straight, in soft folds that sway a little. Leaving
// the view, it floats back down onto its piece, and the pole slides away.
//
// The cloth in flight is a copy of the settled mesh (house/fabricLoader.js): the same triangles,
// photo and colours, its own positions. Each point moves from where it lies on the furniture to
// its place on the hanging cloth, so a folded cloth unfolds on the way (its
// second layer carries the photo's next part: house/fabrics.js). The photo's top end leads, so it
// peels off, and lands on the pole as the pole slides in from the left. It hangs in the room, not
// on the lens: turned to face where the view stands (`frameOf`: the shot's eye, aim and
// lens), at most HANG m from it (its shot's `hang`), nearer where the furniture behind would reach it
// (clearDistance), so the view sees it as it would a real cloth on a stand. It is in the AO like
// the room (post/ao.js): left out, the room's AO behind it showed through it. While it flies,
// moving() asks for the AO again (not for the sway: that would work it out every frame).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAN } from '../world/plan.js';
import { fabricIndex } from '../world/fabrics.js';
import { fabrics as FABRIC_PHOTOS } from '../../common.js';

const LIFT_SECONDS = 1.6; // the flight, either way (the camera's move takes 2.2 s: stage/shots.js)
const LEAD = 0.35; // the share of the flight by which the photo's top end leads its bottom end
const ARC = 0.12; // m: how far it rises above the straight line, midway
const POLE_IN = [0.1, 0.72]; // the share of the flight over which the pole slides in (it is there before the cloth's top lands)
const CLEAR = { margin: 0.03, nearest: 0.26, rays: 320, poleRays: 9, crowd: 2000 }; // m kept from whatever is behind; the nearest it hangs (the lens's near plane is 0.2 m); rays cast over the cloth, along the pole; instanced things in more than this many are left out (grass)
const HANG = 1.2; // m in front of the view's eye, unless its shot says (`hang`): clear of the room in every fabric shot
const FILL = 0.94; // of the page's box the pole and cloth fill
const GROW = 1.25; // and then this much bigger: past the box, right and down, behind the cards and the arrows
// The hanging cloth and its pole, in the cloth's own metres (the pole's axis at the origin, along x).
const POLE = { radius: 0.02, overhang: 0.07, knob: 0.032, segments: 14 }; // past each side of the cloth; the round knob at each end
const GAP = 0.003; // m between the pole and the cloth over it
const FOLD = { width: 0.16, top: 0.014, bottom: 0.06, gather: 0.9, settle: 0.1 }; // a fold's width; its depth at the top and at the hem; the width kept; m below the pole they take to form
const WRAP = { front: 0.75, flare: 0.012, inset: 0.06 }; // the share of the cloth's length in front of the pole (the rest goes over it and hangs behind); how far the back's edge stands off (m); how much narrower the back is than the front at its height
const HEM = 0.018; // m: how uneven the hem is
const SWAY = { seconds: 5.5, swing: 0.022, ripple: 0.006, side: 0.006 }; // one sway; how far the hem swings back and forth, the ripple running across, the side drift (m)
const POLE_COLOUR = [1.0, 0.97, 0.93]; // its part colour (the ink tells it from the cloth by this: style/toon.js)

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
    const area =
      (onPhoto[b * 2] - onPhoto[a * 2]) * (onPhoto[c * 2 + 1] - onPhoto[a * 2 + 1]) -
      (onPhoto[b * 2 + 1] - onPhoto[a * 2 + 1]) * (onPhoto[c * 2] - onPhoto[a * 2]);
    out.set(area < 0 ? [a, c, b] : [a, b, c], k);
  }
  return new THREE.BufferAttribute(out, 1);
}

/**
 * The radius the cloth goes over the pole at. Its points lie only every few centimetres along it,
 * and the cloth is straight between them: laid at the pole's own radius, the straight bits cut
 * through the pole's top (it showed in front of the cloth). So it goes round a little wider, enough
 * that the middle of the longest straight bit still clears the pole by GAP.
 */
function wrapRadius(onPhoto, l) {
  const along = [
    ...new Set(Array.from({ length: onPhoto.length / 2 }, (_, i) => Math.round(onPhoto[i * 2 + 1] * 1e5))),
  ].sort((a, b) => a - b);
  let step = 0;
  for (let k = 1; k < along.length; k++) step = Math.max(step, ((along[k] - along[k - 1]) / 1e5) * l);
  const clear = POLE.radius + GAP;
  let R = clear;
  while (R * Math.cos(step / (2 * R)) < clear && R < 4 * clear) R += 0.0005;
  return R;
}

/**
 * Each point's place on the hanging cloth, still (x, y, z in the cloth's metres, the pole's axis at
 * the origin), how far down the front it is (0 at the pole, 1 at the hem) and the front's length. Like
 * a scarf over a rail: a quarter of it (the photo's top end) hangs behind the pole, goes over it,
 * and the rest (WRAP.front) falls in front, gathered into folds that deepen towards the hem.
 */
function hangShape(onPhoto, [w, l]) {
  const n = onPhoto.length / 2;
  const rest = new Float32Array(n * 3);
  const down = new Float32Array(n);
  const R = wrapRadius(onPhoto, l);
  const hanging = l * WRAP.front; // what falls in front
  const tail = Math.max(0, l - hanging - Math.PI * R); // what hangs behind
  const over = tail + Math.PI * R; // the top end: down behind the pole, then over it to its front
  const folds = Math.max(2, Math.round(w / FOLD.width));
  for (let i = 0; i < n; i++) {
    const a = onPhoto[i * 2];
    const s = (1 - onPhoto[i * 2 + 1]) * l; // m from the top edge, along the cloth
    let y, z;
    if (s < tail) {
      // Behind the pole, the top edge at the bottom: soft folds of its own, opening towards its edge,
      // and a little narrower than the front so it stays behind it.
      const k = 1 - s / tail;
      const wave = 0.7 * Math.sin(a * folds * Math.PI * 2 + 2.3) + 0.3 * Math.sin(a * folds * Math.PI * 3.7 + 0.9);
      y = -tail * k;
      z = -R - WRAP.flare * THREE.MathUtils.smoothstep(k, 0, 0.5) * (0.5 + 0.5 * wave);
      down[i] = 0;
    } else if (s < over) {
      // Over the pole, from its back to its front.
      const turn = (s - tail) / R;
      y = R * Math.sin(turn);
      z = -R * Math.cos(turn);
      down[i] = 0;
    } else {
      const below = s - over;
      down[i] = below / hanging; // the sway and the flight's lead go by this
      const formed = THREE.MathUtils.smoothstep(below, 0, FOLD.settle);
      const depth = (FOLD.top + (FOLD.bottom - FOLD.top) * down[i]) * formed;
      y = -below - HEM * down[i] ** 4 * (0.5 + 0.5 * Math.sin(a * 7.3 + 1.1));
      // Folds of uneven size: a second, smaller wave on the first.
      const wave = 0.75 * Math.sin(a * folds * Math.PI * 2 + 0.7) + 0.25 * Math.sin(a * folds * Math.PI * 4.6 + 2.1);
      z = R + depth * (0.5 + 0.5 * wave);
      y += depth * 0.35 * wave * down[i] ** 2; // the hem rises and falls with them
    }
    // The front gathers in as it falls; the back is kept narrower than the front at the same height,
    // so its edges never show beside the front's.
    const gathered = (d) => FOLD.gather + (1 - FOLD.gather) * (1 - Math.min(1, d * 4));
    const widthAt =
      s < tail
        ? gathered(-y / hanging) * (1 - WRAP.inset * THREE.MathUtils.smoothstep(-y, 0, 0.05))
        : gathered(down[i]);
    rest[i * 3] = (a - 0.5) * w * widthAt;
    rest[i * 3 + 1] = y;
    rest[i * 3 + 2] = z;
  }
  return { rest, down, hanging };
}

/** The pole for a cloth `width` wide, along x in the cloth's metres: a round rod with a knob at each end. */
function poleGeometry(width) {
  const { radius, overhang, knob, segments } = POLE;
  const length = width + 2 * overhang;
  const rod = new THREE.CylinderGeometry(radius, radius, length, segments, 1);
  const uv = rod.attributes.uv;
  const pos = rod.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getY(i), uv.getX(i) * Math.PI * 2 * radius); // in metres, the grain along it (as house/builder.js pole)
  rod.rotateZ(Math.PI / 2);
  const knobs = [-1, 1].map((side) =>
    new THREE.SphereGeometry(knob, segments, 10).translate((side * length) / 2, 0, 0),
  );
  const g = mergeGeometries([rod, ...knobs]);
  for (const part of [rod, ...knobs]) part.dispose();
  const colours = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colours.length; i += 3) colours.set(POLE_COLOUR, i);
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return g;
}

/**
 * The floating cloths. `fabrics`: the fabric loader (its settled meshes); `wood`: the furniture's
 * material, for the pole; `canvas`: for the screen's size in CSS pixels; `frameOf(name)`: the view
 * of a cloth, { eye, at, fov, hang } (stage/shots.js), where it is laid out from. `onMake(mesh)`: each floating cloth
 * as it is made. Returns { show(name | null),
 * retry(), setBox(rect), update(dt), moving(), dispose() }: update() goes after the camera's
 * matrices are set for the frame.
 */
export function createFabricFloat({ scene, canvas, fabrics, wood, frameOf, onMake }) {
  const floats = new Map(); // name -> one cloth's flight
  let wanted = null;
  let box = null; // { x, y, width, height } in CSS pixels, from the page
  let clock = 0;
  const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const poleMaterial = wood ?? new THREE.MeshToonMaterial({ color: 0x8a5a32, vertexColors: true });
  const p = new THREE.Vector3();
  const hang = new THREE.Matrix4(); // the cloth's metres to the world, where it hangs
  const WORLD_UP = new THREE.Vector3(0, 1, 0);

  function make(name) {
    const source = fabrics.mesh(name);
    if (!source) return null; // not settled yet: show() is called again once it is (scene/index.js)
    const spot = PLAN.fabrics.find((f) => f.name === name);
    const crop = FABRIC_PHOTOS[fabricIndex(spot.fabric)].crop;
    const sg = source.geometry;
    const n = sg.attributes.position.count;
    const onPhoto = uv(sg, crop);
    const g = new THREE.BufferGeometry();
    g.setIndex(frontFacing(sg.index.array, onPhoto));
    g.setAttribute('uv', sg.attributes.uv);
    g.setAttribute('color', sg.attributes.color); // the ink tells it apart by this (style/toon.js)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    // Where each point lies on the furniture (world).
    source.updateMatrixWorld();
    const lying = new Float32Array(n * 3);
    for (let i = 0; i < n; i++)
      p.fromBufferAttribute(sg.attributes.position, i)
        .applyMatrix4(source.matrixWorld)
        .toArray(lying, i * 3);
    // Its own material: the settled one's look without the wind and sun patches made for that mesh.
    const material = source.material.clone();
    material.userData = {}; // no wind label (windLabel.js): the wind and the ink's moving lines leave it alone
    const mesh = new THREE.Mesh(g, material);
    onMake?.(mesh);
    const pole = new THREE.Mesh(poleGeometry(spot.size[0]), poleMaterial);
    for (const [m, label] of [
      [mesh, 'cloth'],
      [pole, 'pole'],
    ]) {
      m.name = `fabric-float-${name}-${label}`;
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      m.receiveShadow = true; // lit as the room lights it: without the walls' shadow, the sun turned the cloth white
      m.visible = false;
      scene.add(m);
    }
    return {
      name,
      source,
      mesh,
      pole,
      size: spot.size,
      lying,
      onPhoto,
      ...hangShape(onPhoto, spot.size),
      t: 0,
      dir: 0,
    };
  }

  // Where it hangs: the page's box seen from the view's eye (its shot, not the camera now, so the
  // pointer turning the view moves past it as past the room), at its distance; the scale fits the
  // pole and the cloth in the box. Returns the pole's middle (world), its scale, the view's right
  // and how far along it the pole starts, out of sight.
  function layOut(f) {
    const frame = frameOf(f.name);
    const W = canvas.clientWidth || 1;
    const H = canvas.clientHeight || 1;
    const b = box ?? { x: W * 0.06, y: H * 0.08, width: W * 0.4, height: H * 0.8 };
    const key = `${W}x${H} ${b.x} ${b.y} ${b.width} ${b.height}`;
    if (f.clear?.key !== key) f.clear = { key, distance: clearDistance(f, frame, W, H, b) };
    return place(f, frame, f.clear.distance, W, H, b);
  }

  // The layout at `distance` m from the view's eye: the same on screen at any distance, only nearer
  // or further, and bigger or smaller with it.
  function place(f, { eye, at, fov }, distance, W, H, b) {
    const [w] = f.size;
    const wide = w + 2 * (POLE.overhang + POLE.knob);
    const tall = f.hanging + HEM + 2 * POLE.knob;
    const perPx = (2 * distance * Math.tan(THREE.MathUtils.degToRad(fov / 2))) / H; // m per CSS pixel at that distance
    const fit = Math.min(b.width / wide, b.height / tall) * FILL * perPx;
    const scale = fit * GROW;
    const forward = new THREE.Vector3().subVectors(at, eye).normalize();
    const right = new THREE.Vector3().crossVectors(forward, WORLD_UP).normalize();
    const viewUp = new THREE.Vector3().crossVectors(right, forward);
    // Fitted, the whole centred in the box; grown, its left end and its pole stay where they were.
    const x = (b.x + b.width / 2 - W / 2) * perPx + ((scale - fit) * wide) / 2;
    const y = -(b.y + b.height / 2 - H / 2) * perPx + (fit * tall) / 2 - scale * POLE.knob;
    const middle = eye.clone().addScaledVector(forward, distance).addScaledVector(right, x).addScaledVector(viewUp, y);
    return { middle, scale, eye, right, offScreen: (W / 2) * perPx + (scale * wide) / 2 };
  }

  /**
   * How far from the eye the cloth can hang, at most its shot's `hang`, so that it and its pole stay
   * in front of everything behind them: the furniture, the walls, the other cloths. Laid out at 1 m,
   * every point of it is on a ray from the eye, and at any other distance it is on the same ray,
   * that many times as far; so a ray through each of a few hundred of its points (its farthest
   * sway) and along its pole finds the first thing behind, and the cloth hangs CLEAR.margin in
   * front of the nearest. Worked out once a view and a screen size (layOut), not every frame.
   */
  function clearDistance(f, frame, W, H, b) {
    const most = frame.hang ?? HANG;
    const at = place(f, frame, 1, W, H, b);
    hangAt(at, 0);
    const own = new Set([f.source]);
    for (const g of floats.values()) own.add(g.mesh).add(g.pole);
    const points = [];
    const { rest, down } = f;
    const n = down.length;
    const step = Math.max(1, Math.floor(n / CLEAR.rays));
    const back = SWAY.swing + SWAY.ripple; // the most the sway takes it away from the eye
    for (let i = 0; i < n; i += step) {
      const d = down[i];
      points.push(new THREE.Vector3(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2] - back * d).applyMatrix4(hang));
    }
    const half = f.size[0] / 2 + POLE.overhang;
    for (let k = 0; k < CLEAR.poleRays; k++) {
      const x = -half + (2 * half * k) / (CLEAR.poleRays - 1);
      points.push(new THREE.Vector3(x, 0, -POLE.radius).applyMatrix4(hang));
    }
    for (const side of [-1, 1]) points.push(new THREE.Vector3(side * half, 0, -POLE.knob).applyMatrix4(hang));
    // What could be in the way: the triangles of solid things (no lines, points or sprites, no
    // light shafts or glows, which write no depth) in the space the rays cross, copied into one
    // small mesh. Not the grass and such, in tens of thousands.
    const region = new THREE.Box3().expandByPoint(at.eye);
    for (const q of points) region.expandByPoint(p.copy(q).sub(at.eye).multiplyScalar(most).add(at.eye));
    region.expandByScalar(CLEAR.margin);
    const near = [];
    const box = new THREE.Box3();
    const sphere = new THREE.Sphere();
    const m4 = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const local = new THREE.Box3();
    const inverse = new THREE.Matrix4();
    // A geometry's triangles that reach into the region, in the world: tested in its own space (the
    // region turned into it, a little bigger), and only those kept are moved to the world.
    const take = (g, matrix) => {
      local.copy(region).applyMatrix4(inverse.copy(matrix).invert());
      const { min, max } = local;
      const pos = g.attributes.position.array;
      const stride = g.attributes.position.isInterleavedBufferAttribute ? g.attributes.position.data.stride : 3;
      const offset = g.attributes.position.offset ?? 0;
      const index = g.index?.array;
      const count = index ? index.length : pos.length / stride;
      const vertex = (j) => (index ? index[j] : j) * stride + offset;
      for (let j = 0; j + 2 < count; j += 3) {
        const a = vertex(j);
        const b2 = vertex(j + 1);
        const c = vertex(j + 2);
        if (Math.max(pos[a], pos[b2], pos[c]) < min.x || Math.min(pos[a], pos[b2], pos[c]) > max.x) continue;
        if (
          Math.max(pos[a + 1], pos[b2 + 1], pos[c + 1]) < min.y ||
          Math.min(pos[a + 1], pos[b2 + 1], pos[c + 1]) > max.y
        )
          continue;
        if (
          Math.max(pos[a + 2], pos[b2 + 2], pos[c + 2]) < min.z ||
          Math.min(pos[a + 2], pos[b2 + 2], pos[c + 2]) > max.z
        )
          continue;
        for (const k of [a, b2, c]) {
          v.set(pos[k], pos[k + 1], pos[k + 2]).applyMatrix4(matrix);
          near.push(v.x, v.y, v.z);
        }
      }
    };
    scene.traverseVisible((o) => {
      if (!o.isMesh || own.has(o) || (o.isInstancedMesh && o.count > CLEAR.crowd)) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.depthWrite === false) return;
      // Some meshes let go of their copy in memory once it is on the GPU (onUpload): nothing to read.
      if (!o.geometry.attributes.position?.array || (o.isInstancedMesh && !o.instanceMatrix.array)) return;
      if (o.isInstancedMesh) {
        if (!o.boundingBox) o.computeBoundingBox();
        if (!box.copy(o.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(region)) return;
        for (let k = 0; k < o.count; k++)
          take(o.geometry, m4.fromArray(o.instanceMatrix.array, k * 16).premultiply(o.matrixWorld));
        return;
      }
      // The sphere first: worked out already for the lens's culling, a box would be new for most.
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (!sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld).intersectsBox(region)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(region))
        take(o.geometry, o.matrixWorld);
    });
    if (!near.length) return most;
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(near, 3));
    const blocker = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const ray = new THREE.Raycaster();
    const hits = [];
    let distance = most;
    for (const q of points) {
      const r = q.distanceTo(at.eye);
      ray.set(at.eye, q.clone().sub(at.eye).divideScalar(r));
      ray.far = r * most + CLEAR.margin;
      hits.length = 0;
      blocker.raycast(ray, hits);
      for (const hit of hits) distance = Math.min(distance, (hit.distance - CLEAR.margin) / r);
    }
    g.dispose();
    blocker.material.dispose();
    return Math.max(CLEAR.nearest, distance);
  }

  /**
   * The cloth's metres to the world: its front turned to the eye, at `middle` (moved `along` the
   * view's right). Turned up to the eye too, a little off plumb: plumb, so near a view looking down,
   * it read as a trapezoid, its hem much wider than its top.
   */
  function hangAt({ middle, scale, eye, right }, along) {
    const front = new THREE.Vector3().subVectors(eye, middle).normalize();
    const side = new THREE.Vector3().crossVectors(WORLD_UP, front).normalize();
    const upright = new THREE.Vector3().crossVectors(front, side);
    return hang
      .makeBasis(side, upright, front)
      .scale(p.setScalar(scale))
      .setPosition(middle.clone().addScaledVector(right, along));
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
        f.mesh.visible = f.pole.visible = true;
        f.source.visible = false;
      }
      if (reduced?.matches) f.t = f.dir > 0 ? 1 : 0;
    }
  }

  let reshaped = false; // a cloth flew, landed or went back this frame
  function update(dt) {
    reshaped = false;
    clock += dt;
    const phase = (clock / SWAY.seconds) * Math.PI * 2;
    for (const f of floats.values()) {
      if (!f.mesh.visible) continue;
      const was = f.t;
      f.t = THREE.MathUtils.clamp(f.t + (f.dir * dt) / LIFT_SECONDS, 0, 1);
      if (f.t !== was) reshaped = true;
      if (f.t === 0 && f.dir < 0) {
        f.mesh.visible = f.pole.visible = false;
        f.source.visible = true;
        continue;
      }
      if (f.mesh.material.map !== f.source.material.map) {
        if (f.mesh.material.bumpMap) f.mesh.material.bumpMap = f.source.material.map;
        f.mesh.material.map = f.source.material.map; // the full photo, once loaded (fabricLoader.js showFull)
        f.mesh.material.needsUpdate = true;
      }
      const at = layOut(f);
      // The pole slides in from the left (and out again).
      const slid = ease(THREE.MathUtils.clamp((f.t - POLE_IN[0]) / (POLE_IN[1] - POLE_IN[0]), 0, 1));
      f.pole.matrix.copy(hangAt(at, -(1 - slid) * at.offScreen));
      f.pole.matrixWorldNeedsUpdate = true;
      // The cloth (world points): its hanging shape with the sway, and in flight, on its way there
      // from the furniture.
      hangAt(at, 0);
      const flying = f.t < 1;
      const { rest, down, lying, onPhoto } = f;
      const arr = f.mesh.geometry.attributes.position.array;
      const swing = Math.sin(phase);
      for (let i = 0; i < down.length; i++) {
        const d = down[i];
        const a = onPhoto[i * 2];
        p.set(
          rest[i * 3] + SWAY.side * d * d * Math.sin(phase * 0.8 + 1),
          rest[i * 3 + 1],
          rest[i * 3 + 2] + SWAY.swing * d ** 1.5 * swing + SWAY.ripple * d * Math.sin(phase * 1.7 + a * 6 - d * 3),
        ).applyMatrix4(hang);
        if (!flying) {
          p.toArray(arr, i * 3);
          continue;
        }
        const e = ease(THREE.MathUtils.clamp(f.t * (1 + LEAD) - LEAD * d, 0, 1));
        const lift = Math.sin(Math.PI * e) * ARC;
        for (let k = 0; k < 3; k++)
          arr[i * 3 + k] = lying[i * 3 + k] + (p.getComponent(k) - lying[i * 3 + k]) * e + (k === 1 ? lift : 0);
      }
      f.mesh.geometry.attributes.position.needsUpdate = true;
      f.mesh.geometry.computeVertexNormals();
    }
  }

  return {
    show,
    /** Re-tries the wanted cloth: for when the fabrics are settled after the view was chosen. */
    retry: () => show(wanted),
    /** The page's room for the floating cloth: { x, y, width, height } in CSS pixels. */
    setBox(rect) {
      box =
        rect && rect.width > 0 && rect.height > 0
          ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
          : null;
    },
    update,
    /** Whether a cloth flew, landed or went back this frame (the AO is worked out again: post/ao.js). */
    moving: () => reshaped,
    dispose() {
      for (const f of floats.values()) {
        scene.remove(f.mesh, f.pole);
        f.mesh.material.dispose();
      }
      if (!wood) poleMaterial.dispose();
      floats.clear();
    },
  };
}
