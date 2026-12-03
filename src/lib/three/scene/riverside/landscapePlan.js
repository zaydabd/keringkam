// Placeholders for the far bank planting plan (farBankPlan.js; research/far-bank-plan). ?layout=plan
// shows it: every tree on the far bank, the ones already planted and the ones the plan adds, becomes
// a simple trunk and ball (bushes and beds a ball), coloured by its role, so the layout can be judged
// from the window and from above before any real plant goes in. The first test layout that was here
// (2026-11-26) gave way to the plan, which starts from what the house window sees.
import * as THREE from 'three';

// Role → colour. Proposed plants are bright; trees already planted are muted.
export const ROLE_COLOUR = {
  rain: '#8fdc4f', kapok: '#e0c84a', pedada: '#33c7c0', bush: '#2f6e37', bed: '#ff4fa3',
  existing: '#7f8f76', existingFlower: '#c48aa8',
};

/**
 * The Assembly's base as seen from above: for each of 180 directions round its centre, the
 * furthest point of the building within 3 m of the ground (m). `building` is its SlotWriter, in
 * the building's own frame (index.js only moves it).
 */
export function assemblyFootprint(building, bins = 180) {
  const r = new Array(bins).fill(0);
  for (const s of building.slots.values())
    for (let i = 0; i < s.position.length; i += 3) {
      if (s.position[i + 1] > 3) continue;
      const x = s.position[i], z = s.position[i + 2];
      const k = Math.floor(((Math.atan2(z, x) / (2 * Math.PI) + 1) % 1) * bins) % bins;
      r[k] = Math.max(r[k], Math.hypot(x, z));
    }
  return r;
}

/** The placeholders as two instanced meshes (trunks, crowns), from `existing` tree entries and `plan`. */
export function buildLayoutPlaceholders(existing, plan) {
  const items = [
    ...existing.map((e) => ({ role: e.seed === 3 ? 'existingFlower' : 'existing', at: e.at, height: e.height, width: e.width })),
    ...plan,
  ];
  const group = new THREE.Group();
  group.name = 'layout placeholders';
  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 1, 6).translate(0, 0.5, 0);
  const ballGeo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#6b4f3a' });
  const trees = items.filter((p) => p.height > 2);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  const balls = new THREE.InstancedMesh(ballGeo, mat, items.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  trees.forEach((p, i) => trunks.setMatrixAt(i, m.makeScale(1, p.height * 0.5, 1).setPosition(...p.at)));
  items.forEach((p, i) => {
    const tall = p.height > 2;
    const ry = tall ? p.height * 0.28 : p.height * 0.5;
    m.makeScale(p.width / 2, ry, p.width / 2).setPosition(p.at[0], p.at[1] + (tall ? p.height - ry : ry * 0.9), p.at[2]);
    balls.setMatrixAt(i, m);
    balls.setColorAt(i, c.set(ROLE_COLOUR[p.role]));
  });
  group.add(trunks, balls);
  const counts = {};
  for (const p of plan) counts[p.role] = (counts[p.role] ?? 0) + 1;
  return { group, counts, dispose: () => [trunkGeo, ballGeo, mat, trunkMat].forEach((x) => x.dispose()) };
}
