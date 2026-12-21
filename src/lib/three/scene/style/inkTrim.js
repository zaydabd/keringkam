// The Graphics panel's Outline detail (settings/quality.js inkDetail): fewer triangles in the ink
// pass's edge buffer (toon.js createOutline), what the user cannot see first (the user, 2026-12-10:
// "we first reduce what the user cant see ... the bushes are 3d, so not every part of the 3d is
// visible"; "if the vines lose their lines then reduce others").
//
// Each mesh the ink pass draws may get an ink-only twin: the same vertex data (shared, so the wind
// moves it the same), its triangles (or instances) in a new order, and the twin draws the first part
// of that order in place of its mesh, only while the edge buffer is drawn: the picture is unchanged.
//
// Every part (a triangle, a leaf card, an instance) gets a score; one threshold over all of them
// keeps the slider's share, so the cut falls where it is least seen, whatever mesh that is in:
// - past `farCut` metres from the eye (Light outlines: the lines have faded out by then), always cut;
// - a plant's parts: how far towards the eye they sit from their clump's or copy's centre, times how
//   far out from it (the back of a clump first, then its inside, its sides, its front), times how
//   strong the lines are at their distance (they fade from FADE[0] to FADE[1] m): 0..1;
// - the vines by the window: 1..2, so they lose theirs only after every other plant;
// - solid things (the room, the furniture, the banks): never cut by the slider (SOLID).

import * as THREE from 'three';
import { disposeTwinGeometry } from '../shared/twinGeometry.js';
import { sliceInstances } from '../../vegetation/leafInstances.js';

const FADE = [7, 26]; // m: where the ink's lines fade (toon.js `fade`)
const SOLID = 10; // a solid thing's score: over any plant's, so the slider never takes them
const VINES = /vine/; // a mesh under a group with this name is one of the vines by the window
const PLANT = (mesh) =>
  !!(
    mesh.geometry.attributes.centre ||
    mesh.geometry.attributes.windRoot ||
    (mesh.isInstancedMesh && /leaves/.test(mesh.name))
  );

/** Whether the ink pass's trim may take a twin of `mesh`. */
function trimmable(mesh) {
  if (!mesh.isMesh || !mesh.layers.isEnabled(0) || mesh.name.includes('(lite)') || mesh.name.endsWith('(ink)'))
    return false;
  const g = mesh.geometry;
  if (!g?.attributes.position || Array.isArray(mesh.material) || g.groups.length > 0) return false;
  return true;
}

const isVine = (mesh) => {
  for (let q = mesh.parent; q; q = q.parent) if (VINES.test(q.name)) return true;
  return false;
};

const v = new THREE.Vector3(),
  c = new THREE.Vector3(),
  e = new THREE.Vector3(),
  w = new THREE.Vector3();
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * A mesh's parts: their scores (higher: more seen) and distances from the eye (m), in its own
 * order. `pointOf(i, out)` and `centreOf(i, out)` in the mesh's space; `keyOf(i)` groups the parts
 * of one clump or copy.
 */
function partsOf(mesh, count, pointOf, centreOf, keyOf, eye) {
  const score = new Float32Array(count);
  const dist = new Float32Array(count);
  const out = new Float32Array(count);
  const plant = PLANT(mesh);
  const vine = plant && isVine(mesh);
  const eyeLocal = mesh.worldToLocal(eye.clone());
  const far = new Map();
  for (let i = 0; i < count; i++) {
    pointOf(i, v);
    dist[i] = w.copy(v).applyMatrix4(mesh.matrixWorld).distanceTo(eye);
    if (!plant) continue;
    centreOf(i, c);
    const d = v.distanceTo(c);
    out[i] = d;
    const k = keyOf(i);
    far.set(k, Math.max(far.get(k) ?? 0, d));
    e.copy(eyeLocal).sub(c).normalize();
    score[i] = d > 1e-6 ? v.sub(c).normalize().dot(e) : 0;
  }
  for (let i = 0; i < count; i++) {
    if (!plant) {
      score[i] = SOLID;
      continue;
    }
    const facing = (score[i] * (out[i] / (far.get(keyOf(i)) || 1)) + 1) / 2; // 0 back .. 1 front
    score[i] = vine ? 1 + facing : facing * (1 - smooth(FADE[0], FADE[1], dist[i]));
  }
  return { score, dist };
}

/** A mesh's parts measured, sorted best first: { mesh, source, n, order, score, dist } (sorted). */
function measure(mesh, eye) {
  const g = mesh.geometry;
  const a = g.attributes;
  let parts;
  if (mesh.isInstancedMesh) {
    const m = new THREE.Matrix4();
    if (!mesh.boundingSphere) mesh.computeBoundingSphere();
    const mid = mesh.boundingSphere.center;
    parts = partsOf(
      mesh,
      mesh.count,
      (i, out) => out.setFromMatrixPosition(mesh.getMatrixAt(i, m)),
      (i, out) => out.copy(mid),
      () => 0,
      eye,
    );
  } else if (g.isInstancedBufferGeometry) {
    // Leaves drawn as one shared card (vegetation/leafInstances.js): a part is a leaf.
    const P = a.position,
      C = a.centre;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const mid = g.boundingSphere.center;
    parts = partsOf(
      mesh,
      g.instanceCount,
      (i, out) => out.fromBufferAttribute(P, i),
      (i, out) => (C ? out.fromBufferAttribute(C, i) : out.copy(mid)),
      (i) => (C ? `${C.getX(i)},${C.getY(i)},${C.getZ(i)}` : ''),
      eye,
    );
  } else {
    const index = g.index ? g.index.array : null;
    const at = (t, k) => (index ? index[t * 3 + k] : t * 3 + k);
    const tris = (index ? index.length : a.position.count) / 3;
    const P = a.position,
      C = a.centre,
      R = a.windRoot;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const mid = g.boundingSphere.center;
    parts = partsOf(
      mesh,
      tris,
      // A card's corners share its point; any other triangle sits at its middle.
      (t, out) =>
        C
          ? out.fromBufferAttribute(P, at(t, 0))
          : out
              .fromBufferAttribute(P, at(t, 0))
              .add(c.fromBufferAttribute(P, at(t, 1)))
              .add(c.fromBufferAttribute(P, at(t, 2)))
              .divideScalar(3),
      (t, out) =>
        C
          ? out.fromBufferAttribute(C, at(t, 0))
          : R
            ? out.set(R.getX(at(t, 0)), R.getY(at(t, 0)) + R.getW(at(t, 0)) * 0.5, R.getZ(at(t, 0)))
            : out.copy(mid),
      (t) =>
        C
          ? `${C.getX(at(t, 0))},${C.getY(at(t, 0))},${C.getZ(at(t, 0))}`
          : R
            ? `${R.getX(at(t, 0))},${R.getZ(at(t, 0))}`
            : '',
      eye,
    );
  }
  const n = parts.score.length;
  // A stable sort, best first: a card's two triangles (one score) stay together.
  const order = Uint32Array.from({ length: n }, (_, i) => i).sort((x, y) => parts.score[y] - parts.score[x] || x - y);
  return {
    mesh,
    source: g,
    count: mesh.isInstancedMesh ? mesh.count : null,
    n,
    order,
    score: Float32Array.from(order, (i) => parts.score[i]),
    dist: Float32Array.from(order, (i) => parts.dist[i]),
    twin: null,
    list: null,
  };
}

/** The ink-only twin of a measured mesh, its parts in `keep` (a list of part numbers, best first). */
function twinOf(rec, keep) {
  const { mesh } = rec;
  const g = mesh.geometry;
  const geo = new THREE.BufferGeometry();
  let twin;
  const n = keep.length;
  if (!mesh.isInstancedMesh && g.isInstancedBufferGeometry) {
    twin = new THREE.Mesh(sliceInstances(g, keep), mesh.material);
  } else if (mesh.isInstancedMesh) {
    for (const [name, attr] of Object.entries(g.attributes)) {
      if (!attr.isInstancedBufferAttribute) {
        geo.setAttribute(name, attr);
        continue;
      }
      const copy = new THREE.InstancedBufferAttribute(
        new attr.array.constructor(Math.max(1, n) * attr.itemSize),
        attr.itemSize,
        attr.normalized,
        attr.meshPerAttribute,
      );
      keep.forEach((i, k) =>
        copy.array.set(attr.array.subarray(i * attr.itemSize, (i + 1) * attr.itemSize), k * attr.itemSize),
      );
      geo.setAttribute(name, copy);
    }
    if (g.index) geo.setIndex(g.index);
    twin = new THREE.InstancedMesh(geo, mesh.material, Math.max(1, n));
    const m = new THREE.Matrix4();
    keep.forEach((i, k) => twin.setMatrixAt(k, mesh.getMatrixAt(i, m)));
    if (mesh.instanceColor) {
      twin.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
      keep.forEach((i, k) => twin.instanceColor.array.set(mesh.instanceColor.array.subarray(i * 3, i * 3 + 3), k * 3));
    }
    twin.count = n;
  } else {
    for (const [name, attr] of Object.entries(g.attributes)) geo.setAttribute(name, attr);
    const index = g.index?.array;
    const big = (index ? index.length : g.attributes.position.count) > 65535;
    const out = new (big ? Uint32Array : Uint16Array)(Math.max(3, n * 3));
    keep.forEach((t, k) => {
      for (let j = 0; j < 3; j++) out[k * 3 + j] = index ? index[t * 3 + j] : t * 3 + j;
    });
    geo.setIndex(new THREE.BufferAttribute(out, 1));
    geo.setDrawRange(0, n * 3);
    twin = new THREE.Mesh(geo, mesh.material);
  }
  geo.boundingSphere = g.boundingSphere?.clone() ?? null;
  geo.boundingBox = g.boundingBox?.clone() ?? null;
  twin.name = `${mesh.name} (ink)`;
  twin.matrixAutoUpdate = false;
  twin.frustumCulled = mesh.frustumCulled;
  twin.layers.mask = mesh.layers.mask;
  twin.onBeforeRender = mesh.onBeforeRender;
  twin.visible = false;
  return twin;
}

/**
 * The ink trim for the meshes under `roots`, as seen from `eye` ([x, y, z], world).
 * set({ amount, farCut }): `amount` 0..1 of the plants' parts kept in the edge buffer, the least
 * seen going first (1: all); `farCut` (m, or Infinity) the distance past which every part is left
 * out. The outline calls swap(true) before drawing its edge buffer and swap(false) after. Meshes are
 * measured when first needed and again when their geometry was swapped (the trees' detail:
 * vegetation/stylised.js setTrees). Returns { set, swap, stats, dispose }.
 */
export function createInkTrim(roots, eye) {
  const E = new THREE.Vector3(...eye);
  let amount = 1;
  let farCut = Infinity;
  let recs = null; // [measure()]
  let threshold = -Infinity; // the plants' parts scoring at or under it are cut
  let dirty = true;
  const sphere = new THREE.Sphere();
  const stats = { meshes: 0, parts: 0, kept: 0, twins: 0 };

  const refresh = () => {
    if (!recs) {
      recs = [];
      for (const root of roots) root?.updateMatrixWorld(true);
      for (const root of roots) root?.traverse((o) => trimmable(o) && recs.push({ mesh: o, source: null }));
    }
    for (let r = 0; r < recs.length; r++) {
      const rec = recs[r];
      if (rec.source === rec.mesh.geometry && (!rec.mesh.isInstancedMesh || rec.count === rec.mesh.count)) continue;
      rec.twin?.removeFromParent();
      disposeTwinGeometry(rec.twin?.geometry, rec.source);
      // Wholly past farCut: left out whole. A solid thing wholly within it: kept whole. Else measured.
      const { mesh } = rec;
      if (mesh.isInstancedMesh) {
        if (!mesh.boundingSphere) mesh.computeBoundingSphere();
        sphere.copy(mesh.boundingSphere);
      } else {
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
        sphere.copy(mesh.geometry.boundingSphere);
      }
      sphere.applyMatrix4(mesh.matrixWorld);
      const d = sphere.center.distanceTo(E);
      const whole = { mesh, source: mesh.geometry, count: mesh.isInstancedMesh ? mesh.count : null, n: 0, twin: null };
      if (d - sphere.radius > farCut) recs[r] = { ...whole, hide: true };
      else if (!PLANT(mesh) && d + sphere.radius <= farCut) recs[r] = whole;
      else recs[r] = measure(mesh, E);
    }
    // One threshold for all the plants' parts within farCut: the slider's share of them kept.
    const all = [];
    for (const rec of recs)
      for (let i = 0; i < rec.n; i++) if (rec.score[i] < SOLID && rec.dist[i] <= farCut) all.push(rec.score[i]);
    all.sort((a, b) => b - a);
    const keep = Math.round(all.length * amount);
    threshold = amount >= 1 || !all.length ? -Infinity : keep > 0 ? all[keep - 1] - 1e-6 : Infinity;
    let parts = 0,
      kept = 0,
      twins = 0;
    for (const rec of recs) {
      if (!rec.order) continue;
      const list = [];
      for (let k = 0; k < rec.n; k++)
        if (rec.dist[k] <= farCut && (rec.score[k] >= SOLID || rec.score[k] > threshold)) list.push(rec.order[k]);
      parts += rec.n;
      kept += list.length;
      rec.twin?.removeFromParent();
      disposeTwinGeometry(rec.twin?.geometry, rec.source);
      rec.twin = null;
      if (list.length < rec.n) {
        rec.twin = twinOf(rec, list);
        rec.mesh.parent?.add(rec.twin);
        twins++;
      }
    }
    Object.assign(stats, { meshes: recs.length, parts, kept, twins });
    dirty = false;
  };

  const shown = [];
  return {
    stats,
    set({ amount: a = 1, farCut: f = Infinity } = {}) {
      a = Math.min(1, Math.max(0, a));
      if (a === amount && f === farCut) return;
      amount = a;
      farCut = f;
      dirty = true;
    },
    swap(on) {
      if (!on) {
        for (const [mesh, twin] of shown) {
          if (twin) twin.visible = false;
          mesh.visible = true;
        }
        shown.length = 0;
        return;
      }
      if (amount >= 1 && farCut === Infinity) return;
      if (dirty || recs.some((r) => r.source && r.source !== r.mesh.geometry)) refresh();
      for (const rec of recs) {
        const { mesh, twin } = rec;
        if (rec.hide && mesh.visible) {
          mesh.visible = false;
          shown.push([mesh, null]);
          continue;
        }
        if (!twin || !mesh.visible || !mesh.parent) continue;
        twin.matrix.copy(mesh.matrix);
        twin.matrixWorld.copy(mesh.matrixWorld);
        twin.visible = (twin.isInstancedMesh ? twin.count : twin.geometry.drawRange.count) > 0;
        mesh.visible = false;
        shown.push([mesh, twin]);
      }
    },
    dispose() {
      for (const rec of recs ?? []) {
        rec.twin?.removeFromParent();
        disposeTwinGeometry(rec.twin?.geometry, rec.source);
      }
    },
  };
}
