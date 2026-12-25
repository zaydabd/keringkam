// The snow blown in at the open windows (the user, 2026-12-25: "there should also be snow buildup on the
// windows and around it.. cause we didnt close the windows"), with the Look panel's Snow switch: a bank
// on each back window's rail, heaped up in its corners, a drift on the floor inside, blown through the
// lattice, and a little along the side window's sill. Made when the snow is first on. Every number is a
// design choice, tuned in the seat and window views.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAN } from '../world/plan.js';
import { INTERIOR_THEME as THEME } from '../themes/index.js';

export const WINDOW_SNOW = {
  colour: [0.47, 0.54, 0.7], // linear, lit by the room's lights
  rail: { height: 0.085, lumps: 0.022, corner: 0.085, reach: 0.17, half: 0.052 }, // m: a bank, how much higher in the corners and how far along that goes, half its depth
  floor: { height: 0.13, reach: [0.36, 0.68], beside: 0.2 }, // m: at the wall, how far into the room, past the opening's sides
  sill: { height: 0.04, lumps: 0.012, corner: 0.05, reach: 0.12, half: 0.06 },
};
const S = WINDOW_SNOW;
const clamp = THREE.MathUtils.clamp;

/** Soft lumps along a line, about -1..1, each `seed` its own. */
const lumps = (x, seed) =>
  (Math.sin(x * 13 + seed) + Math.sin(x * 29 + seed * 2.3) * 0.6 + Math.sin(x * 5.3 - seed)) / 2.6;

/** A grid of (nu + 1) x (nv + 1) points at(u, v) → [x, y, z], facing up when x grows with u and z with v. */
function sheet(nu, nv, at) {
  const position = [];
  const index = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      position.push(...at(i / nu, j / nv));
      if (i === nu || j === nv) continue;
      const k = j * (nu + 1) + i;
      index.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A rounded bank along x from 0 to `length`, its foot at y = 0 and its middle on z = 0. */
export function bank(length, { height, lumps: uneven, corner, reach, half }, seed) {
  return sheet(Math.round(length / 0.025), 10, (u, v) => {
    const x = u * length;
    const end = Math.min(x, length - x);
    const h = height + uneven * lumps(x, seed) + corner * Math.max(0, 1 - end / reach) ** 2;
    const s = v * 2 - 1;
    const wide = half * (1 + 0.14 * lumps(x * 1.3, seed + 4));
    return [x, h * Math.sqrt(1 - Math.abs(s) ** 2.4) - 0.01 * Math.abs(s) ** 6, s * wide];
  });
}

/** A drift on the floor inside a window `width` wide: x from its left side, z from the wall into the room. */
export function drift(width, { height, reach, beside }, seed) {
  const deep = reach[1] + 0.06;
  return sheet(Math.round((width + 2 * beside) / 0.035), 18, (u, v) => {
    const x = -beside + u * (width + 2 * beside);
    const z = v * deep;
    const side = clamp(Math.min(x + beside, width + beside - x) / (beside + 0.12), 0, 1); // thins out past the opening
    const far = THREE.MathUtils.lerp(reach[0], reach[1], 0.5 + 0.5 * lumps(x * 0.8, seed)) * Math.sqrt(side);
    const t = far > 0 ? z / far : 1;
    const h = t < 1 ? height * side * (1 - t) ** 1.7 * (1 + 0.16 * lumps(x + z * 1.7, seed + 2)) : 0;
    return [x, h + 0.012 * (1 - t) - (t < 1 ? 0 : 0.012), z]; // its edge goes under the floor
  });
}

/** Every window's snow, in `material` (the room's own for plain painted things: no shader of its own). */
export function createWindowSnow(material) {
  const { z0, x1 } = PLAN.room;
  const parts = [];
  PLAN.backWindows.forEach((w, i) => {
    const width = w.x1 - w.x0;
    const rail = PLAN.window.lattice + 0.055; // room.js: the lattice rail's top
    parts.push(bank(width, S.rail, i * 2.7 + 1).translate(w.x0, rail, z0 - 0.018));
    parts.push(drift(width, S.floor, i * 3.9 + 2).translate(w.x0, 0, z0 - 0.05));
  });
  const s = PLAN.sideWindow;
  parts.push(
    bank(s.z1 - s.z0, S.sill, 7)
      .rotateY(-Math.PI / 2)
      .translate(x1 - 0.045, s.y0 + 0.013, s.z0),
  );
  const base = new THREE.Color(THEME.materials.plain).toArray(); // what the material multiplies by
  parts.forEach((g, part) => {
    // each part a shade apart: the ink tells parts by their colour (style/toon.js)
    const c = S.colour.map((v, k) => (v * (1 - part * 0.006)) / base[k]);
    const n = g.attributes.position.count;
    g.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(
        Array.from({ length: n * 3 }, (_, i) => c[i % 3]),
        3,
      ),
    );
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  for (const g of parts) g.dispose();
  mesh.name = 'window snow';
  mesh.receiveShadow = true;
  return mesh;
}
