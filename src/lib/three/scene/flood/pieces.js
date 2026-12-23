// The furniture afloat. The room's parts are one mesh per material (house/builder.js), so the first
// time the river comes in each piece's own triangles are picked out by where it stands (PLAN): the
// same vertices with an index of their own. Then the armchairs and the low table lift off the floor
// with their fabrics, turn a little and drift, never into each other. The settee, the jar, the
// stand and the table that holds a plant are too heavy: they stay.

import * as THREE from 'three';
import { PLAN } from '../world/plan.js';

// Per piece: how high it hangs (m), how it leans (rad, about x, y and z), which way it drifts (m,
// x and z), and its own time.
const PIECES = [
  { at: PLAN.chairs[0], cloth: 'left-chair', up: 0.42, lean: [0.1, 0.16, 0.13], to: [-0.3, 0.12], late: 0 },
  { at: PLAN.chairs[1], cloth: 'right-chair', up: 0.6, lean: [-0.14, -0.2, 0.1], to: [0.2, 0.06], late: 1.9 },
  { at: PLAN.chairs[2], cloth: 'armchair', up: 0.3, lean: [0.12, 0.22, -0.13], to: [0.06, -0.15], late: 3.7 },
  { at: PLAN.tables[1], cloth: 'table', up: 0.3, lean: [0.07, -0.1, -0.08], to: [0.05, 0.1], late: 5.1 },
];
const PARTS = ['wood', 'top', 'plain']; // the meshes the furniture is in
const MARGIN = { chair: [0.1, 0.24], table: [0.06, 0.06] }; // m round a piece's own size: its arms' scrolls, its leaning back

/** Whether (x, z) is over the piece `at`. */
function over(at, x, z) {
  if (at.x0 !== undefined) {
    const [mx, mz] = MARGIN.table;
    return x > at.x0 - mx && x < at.x1 + mx && z > at.z0 - mz && z < at.z1 + mz;
  }
  const dx = x - at.x,
    dz = z - at.z,
    c = Math.cos(at.ry),
    s = Math.sin(at.ry);
  return (
    Math.abs(dx * c - dz * s) < at.w / 2 + MARGIN.chair[0] && Math.abs(dx * s + dz * c) < at.d / 2 + MARGIN.chair[1]
  );
}

/**
 * The pieces of `room` (the group of merged meshes), and the fabrics on them (`fabric(name)`, a mesh
 * or null). Returns { places ([x, y, z, reach] of each, for the fish to go round), show(on),
 * update(t, level, share), dispose() }: show puts the split parts in place of the whole ones, and back.
 */
export function createPieces(room, fabric) {
  const swaps = []; // { mesh, whole, rest }
  const pieces = PIECES.map((p) => ({
    ...p,
    centre:
      p.at.x0 !== undefined
        ? new THREE.Vector3((p.at.x0 + p.at.x1) / 2, p.at.h * 0.6, (p.at.z0 + p.at.z1) / 2)
        : new THREE.Vector3(p.at.x, 0.45, p.at.z),
    meshes: [],
    matrix: new THREE.Matrix4(),
    place: new THREE.Vector4(0, 0, 0, p.at.x0 !== undefined ? 0.62 : 0.6),
  }));
  const group = new THREE.Group();
  group.name = 'afloat';
  for (const name of PARTS) {
    const mesh = room.getObjectByName(name);
    const g = mesh?.geometry;
    const from = g?.index?.array;
    if (!from) continue;
    const P = g.attributes.position;
    const lists = [[], ...pieces.map(() => [])];
    for (let i = 0; i < from.length; i += 3) {
      const [a, b, c] = [from[i], from[i + 1], from[i + 2]];
      const x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3,
        z = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3,
        y = P.getY(a);
      const k = y < 1.3 && y > -0.005 ? pieces.findIndex((p) => over(p.at, x, z)) : -1;
      lists[k + 1].push(a, b, c);
    }
    const part = (list) => {
      const own = new THREE.BufferGeometry();
      for (const [key, value] of Object.entries(g.attributes)) own.setAttribute(key, value);
      own.setIndex(new THREE.BufferAttribute(new from.constructor(list), 1));
      return own;
    };
    swaps.push({ mesh, whole: g, rest: part(lists[0]) });
    pieces.forEach((p, k) => {
      if (!lists[k + 1].length) return;
      const m = new THREE.Mesh(part(lists[k + 1]), mesh.material);
      m.name = `${name} afloat`;
      m.matrixAutoUpdate = false;
      m.frustumCulled = false; // its vertices are the whole room's
      m.receiveShadow = mesh.receiveShadow;
      m.castShadow = mesh.castShadow;
      m.customDepthMaterial = mesh.customDepthMaterial;
      m.layers.mask = mesh.layers.mask;
      m.userData.noAO = true; // the AO is kept while the view holds still (post/ao.js)
      p.meshes.push(m);
      group.add(m);
    });
  }
  let on = false;
  const [turn, back, spin, at] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Euler(), new THREE.Vector3()];
  return {
    places: pieces.map((p) => p.place),
    show(next) {
      if (next === on) return;
      on = next;
      for (const s of swaps) s.mesh.geometry = on ? s.rest : s.whole;
      if (on) room.add(group);
      else group.removeFromParent();
      for (const p of pieces) {
        const cloth = fabric(p.cloth);
        if (!cloth) continue;
        cloth.matrixAutoUpdate = !on;
        if (!on) cloth.matrix.identity();
        cloth.matrixWorldNeedsUpdate = true;
      }
    },
    /** `share`: how far they lift, 0 (they stay on the floor) .. 1. */
    update(t, level, share = 1) {
      if (!on) return;
      for (const p of pieces) {
        // Wood lifts when the water is well up its legs, and more as it deepens.
        const k = share * THREE.MathUtils.smoothstep(level, 0.22, 1.25);
        const s = t * 0.42 + p.late;
        const [lx, ly, lz] = p.lean;
        spin.set(
          k * (lx + 0.05 * Math.sin(s * 1.1)),
          k * (ly + 0.09 * Math.sin(s * 0.47 + 1)),
          k * (lz + 0.05 * Math.cos(s * 0.9)),
        );
        at.copy(p.centre);
        at.x += k * (p.to[0] + 0.03 * Math.sin(s * 0.6));
        at.z += k * (p.to[1] + 0.03 * Math.cos(s * 0.53));
        at.y += k * (p.up + 0.05 * Math.sin(s * 0.8));
        turn.makeRotationFromEuler(spin).setPosition(at);
        back.makeTranslation(-p.centre.x, -p.centre.y, -p.centre.z);
        p.matrix.multiplyMatrices(turn, back);
        p.place.set(at.x, at.y + 0.1, at.z, p.place.w);
        for (const m of p.meshes) m.matrix.copy(p.matrix);
        const cloth = fabric(p.cloth);
        if (cloth) {
          cloth.matrixAutoUpdate = false;
          cloth.matrix.copy(p.matrix);
          cloth.matrixWorldNeedsUpdate = true;
        }
        for (const m of p.meshes) m.matrixWorldNeedsUpdate = true;
      }
    },
    dispose() {
      this.show(false);
      for (const s of swaps) s.rest.dispose();
      for (const p of pieces) for (const m of p.meshes) m.geometry.dispose();
    },
  };
}
