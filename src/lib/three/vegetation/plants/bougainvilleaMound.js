// The far bank's bougainvillea: a full, round mound in the garden hedge's flat leaves and flowers
// (bougainvilleaHedge.js; the user's revamp, 2026-12-23), down to the ground, so it needs no stems. Its
// cards are bigger than the hedge's: it is seen from 90 m and more. All sizes are design choices.

import * as THREE from 'three';
import { mulberry32, range } from '../../../utils/rng.js';
import { boundsOf } from '../../../utils/three.js';
import { HEDGE, createHedgeFoliage } from './bougainvilleaHedge.js';

const MOUND = { width: 2.7, height: 1.55, lump: 0.48, rings: [9, 7, 4, 1] };
const LOOK = { ...HEDGE, lump: MOUND.lump, card: 0.32, bract: 0.9, density: 1.7, pink: 0.62, crown: 0.45 };

function create({ seed = 1 } = {}) {
  const rand = mulberry32(seed * 31 + 7);
  const lumps = [];
  MOUND.rings.forEach((n, ring) => {
    const up = (ring / (MOUND.rings.length - 1)) * (Math.PI / 2); // 0 at the ground, a quarter turn at the top
    for (let i = 0; i < n; i++) {
      const a = ((i + (ring % 2) * 0.5 + range(rand, -0.2, 0.2)) / n) * Math.PI * 2;
      const normal = new THREE.Vector3(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up));
      const r = MOUND.lump * range(rand, 0.85, 1.2);
      const centre = new THREE.Vector3(
        normal.x * (MOUND.width / 2 - r * 0.8),
        0.28 + normal.y * (MOUND.height - 0.28 - r * 0.8),
        normal.z * (MOUND.width / 2 - r * 0.8),
      );
      lumps.push({ centre, normal, r, b: LOOK.pink * range(rand, 0.6, 1.2) });
    }
  });
  const cards = createHedgeFoliage(seed, lumps, LOOK);
  const group = new THREE.Group();
  group.name = 'bougainvillea mound';
  group.add(cards.mesh);
  return {
    group,
    stats: {
      seed,
      leaves: cards.leaves,
      bracts: cards.bracts,
      triangles: { leaves: cards.tris, total: cards.tris },
      bounds: boundsOf(group),
    },
    dispose: () => cards.dispose(),
  };
}

export const plant = {
  id: 'bougainvilleaMound',
  label: 'Bougainvillea mound (far bank)',
  create,
  switchAt: Infinity,
  target: [0, 0.8, 0],
  distance: 6,
};
