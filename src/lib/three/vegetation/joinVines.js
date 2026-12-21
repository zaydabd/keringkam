// The garden's vines joined into fewer meshes (the user, 2026-12-16: "drwas beed to go under 150
// altogether", "the rest are good"): every hanging vine and vine curtain is its own group, with its
// own stems mesh and leaves (an InstancedMesh), so the window's vines were 13 draws in the picture and
// 13 again in the ink. Here the vines' stems become one mesh and their leaves one InstancedMesh per
// material: each vine's place baked into its vertices (and its leaves' matrices), and its own origin
// and scale kept beside them (`windOrigin`), which the wind reads where it read the vine's own matrix
// (wind/shader/vines.js), so each vine still swings on its own, as before.

import * as THREE from 'three';
import { windLabelOf } from '../windLabel.js';
import { materialKey } from './joinMeshes.js';

/** Whether a mesh is a vine's part (its wind label: the stems 'vine', the leaves 'vineLeaf'). */
const isVine = (o) =>
  o.isMesh && !Array.isArray(o.material) && (windLabelOf(o.material)?.kind ?? '').startsWith('vine');

const attributeKey = (g) =>
  Object.entries(g.attributes)
    .map(([n, a]) => `${n}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}:${!!a.isInstancedBufferAttribute}`)
    .sort()
    .join(',') + `|${!!g.index}`;

/** A vine's frame for the wind: its origin (world) and its scale (its y axis's length), [x, y, z, k]. */
function frameOf(o) {
  const e = o.matrixWorld.elements;
  return [e[12], e[13], e[14], Math.hypot(e[4], e[5], e[6])];
}

/** The stems of `list` (meshes) in one geometry, in world space. */
function joinStems(list) {
  const out = new THREE.BufferGeometry();
  const g0 = list[0].geometry;
  let vertices = 0,
    indices = 0;
  for (const o of list) {
    vertices += o.geometry.attributes.position.count;
    indices += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
  }
  const normal = new THREE.Matrix3();
  const v = new THREE.Vector3();
  for (const [name, a] of Object.entries(g0.attributes)) {
    const arr = new a.array.constructor(vertices * a.itemSize);
    let o = 0;
    for (const m of list) {
      const src = m.geometry.attributes[name];
      if (name === 'position' || name === 'normal') {
        normal.getNormalMatrix(m.matrixWorld);
        for (let i = 0; i < src.count; i++) {
          v.fromBufferAttribute(src, i);
          if (name === 'position') v.applyMatrix4(m.matrixWorld);
          else v.applyMatrix3(normal).normalize();
          arr.set([v.x, v.y, v.z], o + i * 3);
        }
      } else arr.set(src.array.subarray(0, src.count * a.itemSize), o);
      o += src.count * a.itemSize;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  const frames = new Float32Array(vertices * 4);
  let at = 0;
  for (const m of list) {
    const f = frameOf(m);
    for (let i = 0; i < m.geometry.attributes.position.count; i++) frames.set(f, (at + i) * 4);
    at += m.geometry.attributes.position.count;
  }
  out.setAttribute('windOrigin', new THREE.BufferAttribute(frames, 4));
  const index = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);
  let o = 0,
    base = 0;
  for (const m of list) {
    const g = m.geometry,
      n = g.attributes.position.count;
    if (g.index) for (let i = 0; i < g.index.count; i++) index[o + i] = g.index.array[i] + base;
    else for (let i = 0; i < n; i++) index[o + i] = i + base;
    o += g.index ? g.index.count : n;
    base += n;
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.computeBoundingSphere();
  return out;
}

/** The leaves of `list` (InstancedMeshes of one leaf card) as one InstancedMesh, each leaf's matrix in world space. */
function joinLeaves(list, material) {
  const g0 = list[0].geometry;
  const count = list.reduce((n, m) => n + m.count, 0);
  const out = new THREE.InstancedBufferGeometry();
  const normal = new THREE.Matrix3();
  const v = new THREE.Vector3();
  for (const [name, a] of Object.entries(g0.attributes)) {
    if (!a.isInstancedBufferAttribute) {
      out.setAttribute(name, a.clone()); // its own copy: the vines' own geometries are disposed below
      continue;
    }
    const arr = new a.array.constructor(count * a.itemSize);
    let o = 0;
    for (const m of list) {
      const src = m.geometry.attributes[name];
      if (name === 'proxyNormal') {
        // the leaf's mass's normal, in the vine's space: turned with it (celFoliage.js reads it unturned)
        normal.getNormalMatrix(m.matrixWorld);
        for (let i = 0; i < m.count; i++)
          arr.set(v.fromBufferAttribute(src, i).applyMatrix3(normal).normalize().toArray(), o + i * 3);
      } else arr.set(src.array.subarray(0, m.count * a.itemSize), o);
      o += m.count * a.itemSize;
    }
    out.setAttribute(name, new THREE.InstancedBufferAttribute(arr, a.itemSize, a.normalized));
  }
  const frames = new Float32Array(count * 4);
  let at = 0;
  for (const m of list) {
    const f = frameOf(m);
    for (let i = 0; i < m.count; i++) frames.set(f, (at + i) * 4);
    at += m.count;
  }
  out.setAttribute('windOrigin', new THREE.InstancedBufferAttribute(frames, 4));
  out.setIndex(g0.index?.clone() ?? null);
  const mesh = new THREE.InstancedMesh(out, material, count);
  const local = new THREE.Matrix4(),
    world = new THREE.Matrix4(),
    c = new THREE.Color();
  at = 0;
  for (const m of list) {
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, local);
      mesh.setMatrixAt(at + i, world.multiplyMatrices(m.matrixWorld, local));
      if (m.instanceColor) mesh.setColorAt(at + i, m.getColorAt(i, c));
    }
    at += m.count;
  }
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * Joins the vines under `root` (each its own group, garden.js) by material and part: the joined
 * meshes go on `root`, with the first one's shadows, layers and labels. `onJoined(geometry)` for each
 * new geometry. Returns { before, after }.
 */
export function joinVines(root, { onJoined = null } = {}) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  let before = 0;
  root.traverse((o) => {
    if (!isVine(o) || !o.visible) return;
    before++;
    const g = o.geometry;
    const card = o.isInstancedMesh
      ? `${g.index?.array.join()}|${g.attributes.position.array.join()}|${g.attributes.uv?.array.join()}`
      : '';
    const key = [
      materialKey(o.material),
      materialKey(o.customDepthMaterial) ?? '',
      o.isInstancedMesh,
      attributeKey(g),
      card,
      o.layers.mask,
      o.castShadow,
      o.receiveShadow,
      JSON.stringify(o.userData),
    ].join('#');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  const joined = [];
  for (const list of groups.values()) {
    const [head] = list;
    const mesh = head.isInstancedMesh
      ? joinLeaves(list, head.material)
      : new THREE.Mesh(joinStems(list), head.material);
    mesh.name = `${head.parent?.name ?? 'vine'} ${head.name} (joined ${list.length})`;
    for (const k of [
      'castShadow',
      'receiveShadow',
      'frustumCulled',
      'renderOrder',
      'customDepthMaterial',
      'customDistanceMaterial',
    ])
      mesh[k] = head[k];
    mesh.layers.mask = head.layers.mask;
    mesh.userData = { ...head.userData };
    onJoined?.(mesh.geometry);
    joined.push([mesh, list]);
  }
  for (const [mesh, list] of joined) {
    root.add(mesh);
    for (const o of list) {
      o.removeFromParent();
      o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
    }
  }
  return { before, after: joined.length };
}
