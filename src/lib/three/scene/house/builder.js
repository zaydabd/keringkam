// Geometry helpers for the room: the seeded dice (one random stream per piece), and the Builder
// that collects parts per material and merges them into one mesh each.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { INTERIOR_THEME as THEME } from '../themes/index.js';
import { mulberry32 } from '../../../utils/rng.js';
import { V } from '../../../utils/three.js';
import { segmentsAt } from '../shared/roundness.js';

export { V }; // (utils/three.js) for the house's builders

export const Q = (rx = 0, ry = 0, rz = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));

export const ONE = V(1, 1, 1);

export const M = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(V(x, y, z), Q(rx, ry, rz), ONE);

/** A hex colour as linear [r, g, b], for a part's own colour (Builder.add). */
export const linear = (hex) => new THREE.Color(hex).toArray();

// Randomness, the way 3D tools split it (SpeedTree generators, Blender Random Value Seed/ID,
// Unreal PCG seeds): one master seed; one job per thing that makes a set of similar pieces
// ('room/floor', 'vines', 'look/furniture'…); and a number per piece. dice(job, ...id) is that
// piece's own little stream, so a piece's rolls never depend on what was built before it: adding a
// leaf or changing the build order leaves every other piece as it was.
export const MASTER = 7;

/** FNV-1a, 32-bit: a string to a seed. */
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** The random stream of one piece: `job` names the set it belongs to, `id` numbers it in that set. */
export function dice(job, ...id) {
  return mulberry32(hash(`${MASTER}|${job}|${id.join(',')}`));
}

// Geometry: boxes are collected per material, given a slightly different tint each (so every
// plank is its own colour, like painted wood), then merged into one mesh per material.

export class Builder {
  /** `roundness`: how finely round parts are made (quality.js MODELS); their makers ask `round(n)` for the sides to use. */
  constructor({ roundness = 1 } = {}) {
    this.round = segmentsAt(roundness);
    this.parts = new Map();
    this.object = 'room'; // whose parts are being added: names their 'look/…' job (see as())
    this.counts = new Map(); // parts added so far, per object: the part's number in its look job
  }
  /** Names the object whose parts follow, e.g. buildRoom(b.as('room')). */
  as(object) {
    this.object = object;
    return this;
  }
  /** `colour` ([r, g, b], linear) dyes the part, for the materials that are white (plain, weave). */
  add(key, geometry, tint = 0.08, jitterUV = true, colour = null) {
    const n = geometry.attributes.position.count;
    // This part's own rolls: its object's look job, numbered by the parts that object added before.
    const k = this.counts.get(this.object) ?? 0;
    this.counts.set(this.object, k + 1);
    const rand = dice('look/' + this.object, k);
    // Shift each part's UVs, so no two planks show the same stretch of painted grain.
    const uv = geometry.attributes.uv;
    if (uv && jitterUV) {
      const du = rand() * 20;
      const dv = rand() * 2;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
    }
    const colors = new Float32Array(n * 3);
    const shade = 1 - tint / 2 + rand() * tint;
    const warm = (rand() - 0.5) * tint * THEME.partWarmth;
    for (let i = 0; i < n; i++) {
      colors[i * 3] = shade + warm;
      colors[i * 3 + 1] = shade;
      colors[i * 3 + 2] = shade - warm;
    }
    if (colour) for (let i = 0; i < colors.length; i++) colors[i] *= colour[i % 3];
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(geometry);
  }
  /** Adds a geometry after moving it by the matrix m (for parts built in a local frame). */
  place(key, geometry, m, tint, jitterUV, colour) {
    geometry.applyMatrix4(m);
    this.add(key, geometry, tint, jitterUV, colour);
  }
  /** A box of size (w, h, d) centred at (x, y, z), turned by the Euler angles (rx, ry, rz). */
  box(key, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, tint) {
    const g = boxWithGrainUVs(w, h, d);
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    this.add(key, g, tint);
  }
  /** A beam of cross-section (w, h) from point a to point b. */
  beam(key, a, b, w, h, tint) {
    const len = a.distanceTo(b);
    const g = boxWithGrainUVs(w, h, len);
    const m = new THREE.Matrix4().lookAt(
      a,
      b,
      Math.abs(b.y - a.y) > len * 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0),
    );
    m.setPosition(a.clone().add(b).multiplyScalar(0.5));
    g.applyMatrix4(m);
    this.add(key, g, tint);
  }
  /** A round pole of radius r from a to b; UVs in metres, along the pole (grain) and around it. */
  pole(key, a, b, r, tint, segs = 7) {
    const len = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(r, r, len, segs, 1, false); // capped: no hollow log ends
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getY(i), uv.getX(i) * Math.PI * 2 * r);
    g.rotateX(Math.PI / 2); // axis along +z, ready for lookAt
    const m = new THREE.Matrix4().lookAt(
      a,
      b,
      Math.abs(b.y - a.y) > len * 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0),
    );
    m.setPosition(a.clone().add(b).multiplyScalar(0.5));
    g.applyMatrix4(m);
    this.add(key, g, tint);
  }
  build(materials) {
    const meshes = [];
    for (const [key, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), materials[key]);
      for (const g of list) g.dispose();
      mesh.receiveShadow = true; // what casts: its maker's shadow label (shadowLabel.js)
      mesh.name = key;
      meshes.push(mesh);
    }
    return meshes;
  }
}

/**
 * boxWithGrainUVs with rounded edges of radius r (one segment: a 45° strip with smooth normals),
 * for furniture seen up close: real sawn and sanded wood never has a razor edge, and the strip
 * catches a thin highlight. Indexed, like BoxGeometry, so it merges with the other parts.
 */
export function roundedBoxWithGrainUVs(w, h, d, r) {
  const g = new RoundedBoxGeometry(w, h, d, 1, r);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const size = [w, h, d];
  const perSide = pos.count / 6; // BoxGeometry's side order: +x, -x, +y, -y, +z, -z
  for (let i = 0; i < pos.count; i++) {
    const axis = Math.floor(i / perSide) >> 1;
    const [a, b] = [0, 1, 2].filter((k) => k !== axis);
    const [long, short] = size[a] >= size[b] ? [a, b] : [b, a];
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    uv.setXY(i, p[long], p[short]);
  }
  return indexed(g);
}

/**
 * Geometry without an index (extrusions, RoundedBoxGeometry) given one, and its material groups
 * cleared: mergeGeometries needs all parts indexed alike, and the Builder merges per material.
 */
export function indexed(g) {
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  g.clearGroups();
  return g;
}

/** A box whose UVs are in metres and run along the box's longest side on each face, like wood grain. */
export function boxWithGrainUVs(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  const size = [w, h, d];
  for (let i = 0; i < pos.count; i++) {
    const n = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
    const axis = n.indexOf(Math.max(...n));
    const [a, b] = [0, 1, 2].filter((k) => k !== axis);
    const [long, short] = size[a] >= size[b] ? [a, b] : [b, a];
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    uv.setXY(i, p[long], p[short]);
  }
  return g;
}
