// The outlines' distance rule: with no ink on the view outside (Outlines Light), what stands past
// `farCut` metres from the window, where the lines have already faded out, is left out of the ink
// pass's edge buffer (toon.js createOutline). The picture is the same with less to draw.
//
// A mesh wholly past farCut is hidden while the edge buffer is drawn. One that reaches across it gets
// an ink-only twin: the same vertex data (shared, so the wind moves it the same) with only the
// triangles (or leaves, or instances) nearer than farCut, drawn in place of its mesh.

import * as THREE from 'three';
import { disposeTwinGeometry } from '../shared/twinGeometry.js';
import { sliceInstances } from '../../vegetation/leafInstances.js';

/** Whether the ink pass's trim may take a twin of `mesh`. */
function trimmable(mesh) {
  if (!mesh.isMesh || !mesh.layers.isEnabled(0) || mesh.name.includes('(lite)') || mesh.name.endsWith('(ink)'))
    return false;
  const g = mesh.geometry;
  if (!g?.attributes.position || Array.isArray(mesh.material) || g.groups.length > 0) return false;
  return true;
}

const v = new THREE.Vector3(),
  c = new THREE.Vector3(),
  m = new THREE.Matrix4();

/** A mesh's parts (its triangles, leaves or instances): how many, and which are within `farCut` m of `eye`. */
function nearParts(mesh, eye, farCut) {
  const g = mesh.geometry;
  const P = g.attributes.position;
  let n, pointOf;
  if (mesh.isInstancedMesh) {
    n = mesh.count;
    pointOf = (i) => v.setFromMatrixPosition(mesh.getMatrixAt(i, m));
  } else if (g.isInstancedBufferGeometry) {
    n = g.instanceCount; // leaves drawn as one shared card (vegetation/leafInstances.js)
    pointOf = (i) => v.fromBufferAttribute(P, i);
  } else {
    const index = g.index?.array;
    n = (index ? index.length : P.count) / 3;
    const at = (t, k) => (index ? index[t * 3 + k] : t * 3 + k);
    pointOf = (t) =>
      v
        .fromBufferAttribute(P, at(t, 0))
        .add(c.fromBufferAttribute(P, at(t, 1)))
        .add(c.fromBufferAttribute(P, at(t, 2)))
        .divideScalar(3);
  }
  const near = [];
  for (let i = 0; i < n; i++) if (pointOf(i).applyMatrix4(mesh.matrixWorld).distanceTo(eye) <= farCut) near.push(i);
  return { n, near };
}

/** The ink-only twin of `mesh`, its parts in `keep` (a list of part numbers). */
function twinOf(mesh, keep) {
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
      if (attr.isFloat16BufferAttribute) copy.isFloat16BufferAttribute = true;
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
 * set({ farCut }): the distance (m, or Infinity: nothing is cut) past which every part is left out.
 * The outline calls swap(true) before drawing its edge buffer and swap(false) after. Meshes are
 * measured when first needed and again when their geometry was swapped (the trees' detail:
 * vegetation/stylised.js setTrees). Returns { set, swap, stats, dispose }.
 */
export function createInkTrim(roots, eye) {
  const E = new THREE.Vector3(...eye);
  let farCut = Infinity;
  let recs = null; // [{ mesh, source, count, hide, twin }]
  let dirty = true;
  const sphere = new THREE.Sphere();
  const stats = { meshes: 0, hidden: 0, twins: 0 };

  const drop = (rec) => {
    rec.twin?.removeFromParent();
    disposeTwinGeometry(rec.twin?.geometry, rec.source);
  };
  const isFresh = (rec) =>
    rec.source === rec.mesh.geometry && (!rec.mesh.isInstancedMesh || rec.count === rec.mesh.count);
  const measure = (mesh) => {
    const rec = {
      mesh,
      source: mesh.geometry,
      count: mesh.isInstancedMesh ? mesh.count : null,
      hide: false,
      twin: null,
    };
    if (mesh.isInstancedMesh) {
      if (!mesh.boundingSphere) mesh.computeBoundingSphere();
      sphere.copy(mesh.boundingSphere);
    } else {
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      sphere.copy(mesh.geometry.boundingSphere);
    }
    sphere.applyMatrix4(mesh.matrixWorld);
    const d = sphere.center.distanceTo(E);
    if (d - sphere.radius > farCut) rec.hide = true;
    else if (d + sphere.radius > farCut) {
      const { n, near } = nearParts(mesh, E, farCut);
      if (!near.length) rec.hide = true;
      else if (near.length < n) {
        rec.twin = twinOf(mesh, near);
        mesh.parent?.add(rec.twin);
      }
    }
    return rec;
  };
  const refresh = () => {
    if (!recs) {
      recs = [];
      for (const root of roots) root?.updateMatrixWorld(true);
      for (const root of roots) root?.traverse((o) => trimmable(o) && recs.push({ mesh: o, source: null }));
    }
    recs = recs.map((rec) => {
      if (!dirty && isFresh(rec)) return rec;
      drop(rec);
      return measure(rec.mesh);
    });
    stats.meshes = recs.length;
    stats.hidden = recs.filter((r) => r.hide).length;
    stats.twins = recs.filter((r) => r.twin).length;
    dirty = false;
  };

  const shown = [];
  return {
    stats,
    set({ farCut: f = Infinity } = {}) {
      if (f === farCut) return;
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
      if (farCut === Infinity) return;
      if (dirty || !recs.every(isFresh)) refresh();
      for (const { mesh, hide, twin } of recs) {
        if (!mesh.visible || !mesh.parent || (!hide && !twin)) continue;
        if (twin) {
          twin.matrix.copy(mesh.matrix);
          twin.matrixWorld.copy(mesh.matrixWorld);
          twin.visible = true;
        }
        mesh.visible = false;
        shown.push([mesh, twin]);
      }
    },
    dispose() {
      for (const rec of recs ?? []) drop(rec);
    },
  };
}
