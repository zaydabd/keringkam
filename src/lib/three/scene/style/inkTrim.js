// The outlines' distance rule: with no ink on the view outside (Outlines Light), what stands past
// `farCut` metres from the window, where the lines have already faded out, is left out of the ink
// pass's edge buffer (toon.js createOutline). The picture is the same with less to draw.
//
// A mesh wholly past farCut is hidden while the edge buffer is drawn. One that reaches across it gets
// an ink-only twin: the same vertex data (shared, so the wind moves it the same) with only the
// triangles (or leaves, or instances) nearer than farCut, drawn in place of its mesh.

import * as THREE from 'three';
import { disposeTwinGeometry } from '../shared/twinGeometry.js';
import { drawParts, partCount, partPoint, pickItems, pickTriangles } from '../../geometry/parts.js';
import { sliceInstances } from '../../vegetation/leafInstances.js';

/** Whether the ink pass's trim may take a twin of `mesh`. */
function trimmable(mesh) {
  if (!mesh.isMesh || !mesh.layers.isEnabled(0) || mesh.name.includes('(lite)') || mesh.name.endsWith('(ink)'))
    return false;
  const g = mesh.geometry;
  if (!g?.attributes.position || Array.isArray(mesh.material) || g.groups.length > 0) return false;
  return true;
}

const point = new THREE.Vector3();

/** A mesh's parts (geometry/parts.js): how many, and which are within `farCut` m of `eye`. */
function nearParts(mesh, eye, farCut) {
  const n = partCount(mesh);
  const near = [];
  for (let i = 0; i < n; i++)
    if (partPoint(mesh, i, point).applyMatrix4(mesh.matrixWorld).distanceTo(eye) <= farCut) near.push(i);
  return { n, near };
}

/** The ink-only twin of `mesh`, its parts in `keep` (a list of part numbers). */
function twinOf(mesh, keep) {
  const g = mesh.geometry;
  let geo, twin;
  if (!mesh.isInstancedMesh && g.isInstancedBufferGeometry) {
    geo = sliceInstances(g, keep);
    twin = new THREE.Mesh(geo, mesh.material);
  } else {
    geo = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes))
      geo.setAttribute(name, mesh.isInstancedMesh && attr.isInstancedBufferAttribute ? pickItems(attr, keep) : attr);
    if (mesh.isInstancedMesh) {
      if (g.index) geo.setIndex(g.index);
      twin = new THREE.InstancedMesh(geo, mesh.material, 1);
      twin.instanceMatrix = pickItems(mesh.instanceMatrix, keep);
      if (mesh.instanceColor) twin.instanceColor = pickItems(mesh.instanceColor, keep);
      drawParts(twin, keep.length);
    } else {
      geo.setIndex(pickTriangles(g, keep));
      twin = new THREE.Mesh(geo, mesh.material);
    }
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
  let recs = null; // [{ mesh, source, hide, twin }]
  let dirty = true;
  const sphere = new THREE.Sphere();
  const stats = { meshes: 0, hidden: 0, twins: 0 };

  const drop = (rec) => {
    rec.twin?.removeFromParent();
    disposeTwinGeometry(rec.twin?.geometry, rec.source);
  };
  const isFresh = (rec) => rec.source === rec.mesh.geometry;
  const measure = (mesh) => {
    const rec = {
      mesh,
      source: mesh.geometry,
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
