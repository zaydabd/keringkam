// The Graphics panel's Outline detail (settings/quality.js inkDetail): fewer triangles in the ink
// pass's edge buffer (toon.js createOutline), the hidden ones first (the user, 2026-12-10: "we first
// reduce what the user cant see ... the bushes are 3d, so not every part of the 3d is visible").
//
// Each plant mesh the ink pass draws gets an ink-only twin: the same vertex data (shared, so the wind
// moves it the same), its triangles (or instances) in a new order, the ones least likely seen from
// `eye` first to go. A part's place is how far it sits towards the eye from its own centre (its
// leaf clump's `centre`, its copy's middle from `windRoot`, or the mesh's middle), times how far out
// from that centre it is: the back of a clump goes first, then its inside, then its sides, the front
// last. The twin draws the first share of that order, in place of its mesh, only while the edge
// buffer is drawn; the picture itself is unchanged.

import * as THREE from 'three';

const DEFAULT_NAME = /leaves/; // instanced meshes with this name are leaf cards (the vines)

/** Whether the ink pass's trim applies to `mesh`: a plant's parts, not solid things (the room, the bridge). */
function trimmable(mesh) {
  if (!mesh.isMesh || mesh.name.includes('(lite)')) return false;
  const a = mesh.geometry?.attributes;
  if (!a?.position) return false;
  if (mesh.isInstancedMesh) return DEFAULT_NAME.test(mesh.name);
  return !!(a.centre || a.windRoot);
}

const v = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3();

/** Each part's score (higher: more likely seen), for `count` parts, from its point and its centre. */
function scores(count, pointOf, centreOf, keyOf, eyeLocal) {
  const s = new Float32Array(count);
  const out = new Float32Array(count);
  const far = new Map(); // a centre's furthest part
  for (let i = 0; i < count; i++) {
    pointOf(i, v);
    centreOf(i, c);
    const d = v.distanceTo(c);
    out[i] = d;
    const k = keyOf(i);
    far.set(k, Math.max(far.get(k) ?? 0, d));
    e.copy(eyeLocal).sub(c).normalize();
    s[i] = d > 1e-6 ? v.sub(c).normalize().dot(e) : 0;
  }
  for (let i = 0; i < count; i++) s[i] *= out[i] / (far.get(keyOf(i)) || 1);
  return s;
}

/** The part order, best first (a stable sort: a card's two triangles stay together). */
const order = (s) => Uint32Array.from(s.keys()).sort((a, b) => s[b] - s[a] || a - b);

function twinOf(mesh, eye) {
  const g = mesh.geometry;
  const a = g.attributes;
  mesh.updateMatrixWorld(true);
  const eyeLocal = mesh.worldToLocal(new THREE.Vector3(...eye));
  const geo = new THREE.BufferGeometry();
  let twin;
  if (mesh.isInstancedMesh) {
    const n = mesh.count;
    const m = new THREE.Matrix4();
    if (!mesh.boundingSphere) mesh.computeBoundingSphere();
    const mid = mesh.boundingSphere.center;
    const s = scores(n, (i, out) => out.setFromMatrixPosition(mesh.getMatrixAt(i, m)), (i, out) => out.copy(mid), () => 0, eyeLocal);
    const o = order(s);
    for (const [name, attr] of Object.entries(a)) {
      if (!attr.isInstancedBufferAttribute) {
        geo.setAttribute(name, attr);
        continue;
      }
      const copy = new THREE.InstancedBufferAttribute(new attr.array.constructor(attr.array.length), attr.itemSize, attr.normalized, attr.meshPerAttribute);
      for (let k = 0; k < n; k++) copy.array.set(attr.array.subarray(o[k] * attr.itemSize, (o[k] + 1) * attr.itemSize), k * attr.itemSize);
      geo.setAttribute(name, copy);
    }
    geo.index = g.index;
    twin = new THREE.InstancedMesh(geo, mesh.material, n);
    for (let k = 0; k < n; k++) twin.setMatrixAt(k, mesh.getMatrixAt(o[k], m));
    if (mesh.instanceColor) {
      twin.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      for (let k = 0; k < n; k++) twin.instanceColor.array.set(mesh.instanceColor.array.subarray(o[k] * 3, o[k] * 3 + 3), k * 3);
    }
    twin.userData.parts = n;
  } else {
    for (const [name, attr] of Object.entries(a)) geo.setAttribute(name, attr);
    const index = g.index ? g.index.array : Uint32Array.from({ length: a.position.count }, (_, i) => i);
    const tris = index.length / 3;
    const P = a.position, C = a.centre, R = a.windRoot;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const mid = g.boundingSphere.center;
    const first = (t) => index[t * 3];
    const s = scores(
      tris,
      (t, out) => {
        const [i, j, k] = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
        // A card's corners share its point; a solid part's triangle sits at its middle.
        return C ? out.fromBufferAttribute(P, i) : out.fromBufferAttribute(P, i).add(c.fromBufferAttribute(P, j)).add(c.fromBufferAttribute(P, k)).divideScalar(3);
      },
      (t, out) => (C ? out.fromBufferAttribute(C, first(t)) : R ? out.set(R.getX(first(t)), R.getY(first(t)) + R.getW(first(t)) * 0.5, R.getZ(first(t))) : out.copy(mid)),
      (t) => (C ? `${C.getX(first(t))},${C.getY(first(t))},${C.getZ(first(t))}` : R ? `${R.getX(first(t))},${R.getZ(first(t))}` : ''),
      eyeLocal,
    );
    const o = order(s);
    const sorted = new (tris * 3 > 65535 ? Uint32Array : index.constructor === Uint16Array ? Uint16Array : Uint32Array)(tris * 3);
    for (let k = 0; k < tris; k++) sorted.set(index.subarray(o[k] * 3, o[k] * 3 + 3), k * 3);
    geo.setIndex(new THREE.BufferAttribute(sorted, 1));
    twin = new THREE.Mesh(geo, mesh.material);
    twin.userData.parts = tris;
  }
  geo.boundingSphere = g.boundingSphere?.clone() ?? null;
  geo.boundingBox = g.boundingBox?.clone() ?? null;
  twin.name = `${mesh.name} (ink)`;
  twin.matrixAutoUpdate = false;
  twin.frustumCulled = mesh.frustumCulled;
  twin.layers.mask = mesh.layers.mask;
  twin.onBeforeRender = mesh.onBeforeRender;
  twin.customDepthMaterial = mesh.customDepthMaterial;
  twin.visible = false;
  twin.userData.source = g;
  twin.userData.sourceCount = mesh.isInstancedMesh ? mesh.count : null;
  return twin;
}

/**
 * The ink trim for the meshes under `roots`, as seen from `eye` ([x, y, z], world). set(amount):
 * 0..1 of each trimmed mesh's parts kept in the edge buffer (1: all, no twins drawn). The outline
 * calls swap(true) before drawing its edge buffer and swap(false) after. Twins are made when first
 * needed and again when a mesh's geometry was swapped (the trees' detail: vegetation/stylised.js
 * setTrees). Returns { set, swap, stats, dispose }.
 */
export function createInkTrim(roots, eye) {
  let amount = 1;
  const twins = new Map(); // mesh → twin
  const stats = { meshes: 0, parts: 0, kept: 0 };
  const meshes = () => {
    const list = [];
    for (const root of roots) root?.traverse((o) => trimmable(o) && list.push(o));
    return list;
  };
  let list = null;
  const twinFor = (mesh) => {
    let t = twins.get(mesh);
    if (t && (t.userData.source !== mesh.geometry || (mesh.isInstancedMesh && t.userData.sourceCount !== mesh.count))) {
      t.removeFromParent();
      t.geometry.dispose();
      t = null;
    }
    if (!t) {
      t = twinOf(mesh, eye);
      mesh.parent.add(t);
      twins.set(mesh, t);
    }
    return t;
  };
  const shown = [];
  return {
    stats,
    set(f) {
      amount = Math.min(1, Math.max(0, f));
      if (amount < 1 && !list) list = meshes();
      stats.meshes = list?.length ?? 0;
    },
    swap(on) {
      if (!on) {
        for (const [mesh, twin] of shown) {
          twin.visible = false;
          mesh.visible = true;
        }
        shown.length = 0;
        return;
      }
      if (amount >= 1 || !list) return;
      let parts = 0, kept = 0;
      for (const mesh of list) {
        if (!mesh.visible || !mesh.parent) continue;
        const twin = twinFor(mesh);
        const n = twin.userData.parts;
        const keep = Math.round(n * amount);
        if (twin.isInstancedMesh) twin.count = keep;
        else twin.geometry.setDrawRange(0, keep * 3);
        twin.matrix.copy(mesh.matrix);
        twin.matrixWorld.copy(mesh.matrixWorld);
        twin.matrixWorldNeedsUpdate = true;
        twin.visible = keep > 0;
        mesh.visible = false;
        shown.push([mesh, twin]);
        parts += n;
        kept += keep;
      }
      stats.parts = parts;
      stats.kept = kept;
    },
    dispose() {
      for (const t of twins.values()) {
        t.removeFromParent();
        t.geometry.dispose();
      }
      twins.clear();
    },
  };
}
