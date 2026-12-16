// The plants' meshes joined into fewer (the user, 2026-12-16: "lets join meshes together .. for
// trees and busehes lets try keep it below 100"): every tree shape baked its own meshes with its
// own materials (each tree made its own, the same in all but the object), so one square of ground
// held a mesh per shape and part. Here the meshes whose materials are the same in every value (the
// shaders, the uniforms, the textures' pixels), on the same layers, with the same shadows and the
// same vertex layout, in the same square, become one mesh with one of those materials: one draw
// call where there were many. The look does not change: the same triangles, the same material.

import * as THREE from 'three';

const textureKeys = new WeakMap();
/** A texture by what it shows: its pixels (sampled), size and how it is read. */
function textureKey(t) {
  if (textureKeys.has(t)) return textureKeys.get(t);
  const img = t.image;
  let k = `${t.constructor.name}:${img?.width}x${img?.height}x${img?.depth ?? 1}`;
  const d = img?.data;
  if (d) {
    let h = 0;
    for (let i = 0; i < d.length; i += 3) h = (Math.imul(h, 31) + d[i]) | 0;
    k += `:${d.length}:${h}`;
  } else k += `:${t.uuid}`; // a picture: the same only if the same texture
  k += `:${t.repeat.x},${t.repeat.y},${t.offset.x},${t.offset.y},${t.wrapS},${t.wrapT},${t.magFilter},${t.minFilter},${t.colorSpace},${t.flipY}`;
  textureKeys.set(t, k);
  return k;
}
const valueKey = (v) => {
  if (v == null || typeof v !== 'object') return typeof v === 'number' ? +v.toPrecision(7) : v;
  if (v.isTexture) return textureKey(v);
  if (v.isColor) return [v.r, v.g, v.b].map(valueKey);
  if (v.toArray) return v.toArray().map(valueKey);
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return Array.from(v, valueKey);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, valueKey(x)]));
};
const SKIP = new Set(['uuid', 'id', 'name', 'version', 'uniforms', 'userData', 'type', 'isMaterial']);
const materialKeys = new WeakMap();
/** A material by every value it draws with (null: one that cannot be compared, kept apart). */
export function materialKey(m) {
  if (!m || Array.isArray(m)) return null;
  if (materialKeys.has(m)) return materialKeys.get(m);
  const own = {};
  for (const [k, v] of Object.entries(m)) {
    if (SKIP.has(k) || k.startsWith('_') || typeof v === 'function') continue;
    own[k] = valueKey(v);
  }
  const uniforms = m.uniforms ? Object.fromEntries(Object.entries(m.uniforms).map(([k, u]) => [k, valueKey(u.value)])) : null;
  const k = JSON.stringify([m.type, own, uniforms, m.userData, m.onBeforeCompile?.toString(), m.customProgramCacheKey?.toString()]);
  materialKeys.set(m, k);
  return k;
}

const attributeKey = (g) =>
  Object.entries(g.attributes)
    .map(([n, a]) => `${n}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}:${!!a.isInstancedBufferAttribute}:${!!a.isFloat16BufferAttribute}`)
    .sort()
    .join(',') + `|${!!g.index}|${Object.keys(g.morphAttributes).length}`;

/** The vertices and index a mesh draws (its draw range: a prefix of its copies), or null for none. */
function drawnPart(g) {
  if (g.isInstancedBufferGeometry) {
    const n = Math.min(g.instanceCount, g.attributes[Object.keys(g.attributes).find((k) => g.attributes[k].isInstancedBufferAttribute)]?.count ?? 0);
    return n > 0 ? { instances: n } : null;
  }
  const index = g.index?.array;
  const total = index ? index.length : g.attributes.position.count;
  const start = g.drawRange.start, count = Math.min(total - start, g.drawRange.count);
  if (count <= 0) return null;
  let vertices = g.attributes.position.count;
  if (index && start === 0) {
    let max = -1;
    for (let i = 0; i < count; i++) if (index[i] > max) max = index[i];
    vertices = max + 1;
  }
  return { start, count, vertices };
}

/** One geometry of `list` ([geometry, its drawnPart]), all with the same layout. */
function joinGeometries(list) {
  const [first] = list;
  const g0 = first[0];
  if (g0.isInstancedBufferGeometry) {
    // The leaf cards (leafInstances.js): the card is shared, the leaves follow one another.
    const out = new THREE.InstancedBufferGeometry();
    let n = 0;
    for (const [, p] of list) n += p.instances;
    for (const [name, a] of Object.entries(g0.attributes)) {
      if (!a.isInstancedBufferAttribute) {
        out.setAttribute(name, a);
        continue;
      }
      const arr = new a.array.constructor(n * a.itemSize);
      let o = 0;
      for (const [g, p] of list) {
        arr.set(g.attributes[name].array.subarray(0, p.instances * a.itemSize), o);
        o += p.instances * a.itemSize;
      }
      const joined = new THREE.InstancedBufferAttribute(arr, a.itemSize, a.normalized);
      if (a.isFloat16BufferAttribute) joined.isFloat16BufferAttribute = true;
      out.setAttribute(name, joined);
    }
    out.setIndex(g0.index);
    out.instanceCount = n;
    return out;
  }
  const out = new THREE.BufferGeometry();
  let vertices = 0, indices = 0;
  for (const [, p] of list) {
    vertices += p.vertices;
    indices += p.count;
  }
  for (const [name, a] of Object.entries(g0.attributes)) {
    const arr = new a.array.constructor(vertices * a.itemSize);
    let o = 0;
    for (const [g, p] of list) {
      arr.set(g.attributes[name].array.subarray(0, p.vertices * a.itemSize), o);
      o += p.vertices * a.itemSize;
    }
    const joined = new THREE.BufferAttribute(arr, a.itemSize, a.normalized);
    if (a.isFloat16BufferAttribute) joined.isFloat16BufferAttribute = true;
    out.setAttribute(name, joined);
  }
  if (g0.index) {
    const index = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);
    let o = 0, base = 0;
    for (const [g, p] of list) {
      const src = g.index.array;
      for (let i = 0; i < p.count; i++) index[o + i] = src[p.start + i] + base;
      o += p.count;
      base += p.vertices;
    }
    out.setIndex(new THREE.BufferAttribute(index, 1));
  }
  return out;
}

/**
 * Joins the meshes directly under `root` that can be one: the same material values (materialKey),
 * layers, shadows, culling, vertex layout, and the same `cellOf(mesh)` (a square of ground: the
 * camera still skips the squares out of view). Meshes that draw nothing go. Only meshes with no
 * transform of their own (baked in place), no children and their page copy still there. `onJoined(geometry)`
 * for each new geometry. Returns { before, after } (the meshes).
 */
export function joinMeshes(root, { cellOf = () => '', onJoined = null } = {}) {
  const groups = new Map();
  const meshes = root.children.filter((o) => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.children.length === 0);
  let before = 0, dropped = 0;
  const identity = new THREE.Matrix4();
  for (const mesh of meshes) {
    const g = mesh.geometry;
    if (!mesh.visible) continue;
    before++;
    const part = drawnPart(g);
    if (!part) {
      mesh.removeFromParent();
      g.dispose();
      dropped++;
      continue;
    }
    const mk = materialKey(mesh.material);
    if (!mk || !g.attributes.position?.array || !mesh.matrix.equals(identity) || mesh.onBeforeRender !== THREE.Mesh.prototype.onBeforeRender) continue;
    const key = [
      mk,
      materialKey(mesh.customDepthMaterial) ?? '',
      materialKey(mesh.customDistanceMaterial) ?? '',
      mesh.layers.mask,
      mesh.castShadow,
      mesh.receiveShadow,
      mesh.frustumCulled,
      mesh.renderOrder,
      attributeKey(g),
      g.isInstancedBufferGeometry ? `${g.index?.array.join()}|${g.attributes.uv?.array.join()}|${g.attributes.corner?.array.join()}` : '',
      JSON.stringify(mesh.userData),
      cellOf(mesh),
    ].join('#');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([mesh, part]);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const [head] = list[0];
    const geometry = joinGeometries(list.map(([m, p]) => [m.geometry, p]));
    const spheres = list.map(([m]) => (m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere)));
    const box = new THREE.Box3();
    for (const s of spheres) if (s.radius >= 0) box.union(new THREE.Box3().setFromCenterAndSize(s.center, new THREE.Vector3().setScalar(2 * s.radius)));
    const sphere = new THREE.Sphere();
    box.getCenter(sphere.center);
    for (const s of spheres) if (s.radius >= 0) sphere.radius = Math.max(sphere.radius, sphere.center.distanceTo(s.center) + s.radius);
    geometry.boundingSphere = sphere;
    onJoined?.(geometry);
    const mesh = new THREE.Mesh(geometry, head.material);
    mesh.name = `${head.name.replace(/^\S+ /, '')} (joined ${list.length})`;
    for (const k of ['castShadow', 'receiveShadow', 'frustumCulled', 'renderOrder', 'customDepthMaterial', 'customDistanceMaterial']) mesh[k] = head[k];
    mesh.layers.mask = head.layers.mask;
    mesh.userData = { ...head.userData };
    root.add(mesh);
    for (const [m] of list) {
      m.removeFromParent();
      m.geometry.dispose();
    }
  }
  let after = 0;
  for (const o of root.children) if (o.isMesh && o.visible) after++;
  return { before, after, dropped };
}
