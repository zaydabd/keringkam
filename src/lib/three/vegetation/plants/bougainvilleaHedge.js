// A trimmed bougainvillea hedge on its own, for the preview (#/vegetation?plant=bougainvilleaHedge),
// to try its look before it goes round the house (the user, 2026-11-25: "rebuild the bush
// isolated just to see how it looks").
//
// Layered like the trees in ../tree.js: the hedge is built from overlapping leaf lumps, in rows
// laid like bricks over a box with rounded edges. Each lump shades as one ball with the trees'
// plain light (no wrap), so it has a light top, a mid middle and a dark underside, and the lump
// above throws its dark underside over the light top of the one below. Flowers are tucked into
// the lumps and shade with them.
// The cards are painted sprigs and flower bunches (hedgeAtlas.js), the flowers gathered in bunches,
// and flowering stems arch out of the top (the user's revamp, 2026-12-23).
//
// All sizes are guesses, tuned by eye. The garden's hedges (scene/house/garden) are made from this.

import * as THREE from 'three';
import { mulberry32, range } from '../../../utils/rng.js';
import { valueFbm } from '../../../utils/noise.js';
import { writeCards, writeStems } from './bougainvillea.js';
import { createHedgeAtlas } from './bougainvillea/hedgeAtlas.js';
import { branchJoint, taper } from '../grow.js';

export const HEDGE = {
  size: [3, 0.84, 1.1], // w, d, h (m): a piece of the hedge under the windows
  round: 0.14, // edge radius of the trimmed box
  lump: 0.26, // lump radius
  step: 0.3, // lump spacing over the surface
  inset: 0.3, // how far a lump's centre sits inside the cut, as a share of its radius
  grow: 0.12, // how far lumps grow out past the cut, in patches
  growScale: 1.6, // patch noise per metre
  card: 0.17, // a sprig's card: its leaves come out 5 to 7 cm long, as the plant's
  bract: 0.95, // a flower bunch's card, as a share of a sprig's
  density: 2.4, // how many times a lump's surface is covered by cards
  pink: 0.4, // flower share (the user: 60 green, 40 pink)
  bunch: { scale: 4.6, from: 0.46, to: 0.6, in: 2.1, out: 0.22 }, // the flowers gather in bunches: noise per metre, where a bunch starts and is full, and the flower share in it and between, times `pink`
  atlas: 512, // px a cell (hedgeAtlas.js)
  // Flowering stems arching out of the top: a metre's worth, their length, how thick, how far they
  // rise over the cut at most, all m.
  canes: { perM: 2.6, length: [0.34, 0.58], radius: 0.0045, rise: 0.22 },
  crown: 0.25, // as the trees: mostly the lump's own round, a little of the hedge's
  wrap: 0, // as the trees: plain N.L
};

/** Lump centres over a rounded box standing on y = 0, rows offset like bricks. */
export function hedgeLumps([w, d, h], seed, H = HEDGE) {
  const rand = mulberry32(seed);
  const hw = w / 2;
  const hd = d / 2;
  const r = Math.min(H.round, hd, h / 2);
  const out = [];
  const q = new THREE.Vector3();
  const add = (x, y, z) => {
    q.set(
      THREE.MathUtils.clamp(x, -hw + r, hw - r),
      THREE.MathUtils.clamp(y, r, h - r),
      THREE.MathUtils.clamp(z, -hd + r, hd - r),
    );
    const n = new THREE.Vector3(x, y, z).sub(q);
    if (n.lengthSq() < 1e-8) return;
    n.normalize();
    const lr = H.lump * range(rand, 0.7, 1.25);
    const patch = THREE.MathUtils.smoothstep(valueFbm((x + z) * H.growScale, y * H.growScale, seed, 3), 0.3, 0.85);
    const K = H.bunch;
    const at = q.clone().addScaledVector(n, r);
    const flowers = THREE.MathUtils.smoothstep(
      valueFbm((at.x + at.y * 0.4) * K.scale, (at.z + at.y) * K.scale, seed + 7, 2),
      K.from,
      K.to,
    );
    const centre = q.clone().addScaledVector(n, r + H.grow * patch - lr * H.inset * range(rand, 0.8, 1.2));
    out.push({ centre, normal: n, r: lr, b: H.pink * THREE.MathUtils.lerp(K.out, K.in, flowers) });
  };
  const steps = (len) => Math.max(1, Math.round(len / H.step));
  const jit = () => (rand() - 0.5) * H.step * 0.6;
  const nx = steps(w);
  const ny = steps(h);
  const nz = steps(d);
  const y0 = H.lump * 0.5;
  for (let j = 0; j <= ny; j++) {
    const y = y0 + (j / ny) * (h - y0);
    const off = j % 2 ? 0.5 : 0; // brick rows: each lump sits over the gap between two below
    for (let i = 0; i <= nx; i++) {
      const x = -hw + ((i + off) / nx) * w;
      if (x > hw) continue;
      add(x + jit(), y + jit(), -hd); // front and back
      add(x + jit(), y + jit(), hd);
    }
    for (let k = 0; k <= nz; k++) {
      const z = -hd + ((k + off) / nz) * d;
      if (z > hd) continue;
      add(-hw, y + jit(), z + jit()); // the two ends
      add(hw, y + jit(), z + jit());
    }
  }
  for (let i = 0; i <= nx; i++) {
    for (let k = 1; k < nz; k++) add(-hw + ((i + (k % 2) * 0.5) / nx) * w + jit(), h, -hd + (k / nz) * d + jit()); // top
  }
  return out;
}

/**
 * Flowering stems that grow out of the hedge's top and arch over, away from the house (-z) and to the
 * sides: { stems, lumps }, the stems for writeStems and the leaves and flowers on them for
 * createHedgeFoliage. `x`: from where to where, `y`: the hedge's top, `z`: its middle.
 */
export function hedgeCanes(seed, { x: [x0, x1], y, z }, H = HEDGE) {
  const rand = mulberry32(seed * 613 + 5);
  const C = H.canes;
  const stems = [];
  const lumps = [];
  const n = Math.round((x1 - x0) * C.perM);
  const STEPS = 12;
  for (let i = 0; i < n; i++) {
    const length = range(rand, ...C.length);
    const side = range(rand, -0.75, 0.75);
    const d = new THREE.Vector3(side, 1.15, range(rand, -0.75, -0.1)).normalize();
    const p = new THREE.Vector3(
      x0 + ((i + 0.5 + range(rand, -0.4, 0.4)) / n) * (x1 - x0),
      y - 0.1,
      z + range(rand, -0.28, 0.2),
    );
    const points = [p.clone()];
    for (let k = 0; k < STEPS; k++) {
      // bends over more the further out it is, and always before it rises past its height
      const near = THREE.MathUtils.smoothstep(p.y - y, C.rise * 0.2, C.rise);
      d.y -= 0.1 + 0.16 * (k / STEPS) + 0.5 * near * Math.max(0, d.y);
      d.normalize();
      p.addScaledVector(d, length / STEPS);
      points.push(p.clone());
    }
    const limb = branchJoint(points);
    const wind = { limb, twig: null };
    stems.push({ level: 1, points, radii: taper(points.length, C.radius, C.radius * 0.35), wind });
    for (let k = 2; k <= STEPS; k++) {
      const t = k / STEPS;
      const r = 0.05 - 0.015 * t;
      lumps.push({
        centre: points[k].clone(),
        r,
        b: t < 0.45 ? 0.1 : 1.4,
        cards: t < 0.45 ? 3 : 4,
        scale: 0.72 - 0.15 * t,
        wind,
      });
    }
  }
  return { stems, lumps };
}

/** The canes' wood (one mesh). */
export const createHedgeStems = (stems) => writeStems(stems, { radial: [5, 5, 3] });

/** The hedge's leaves and flowers on the given lumps (any space). */
export function createHedgeFoliage(seed, lumps, H = HEDGE, keep) {
  return writeCards(mulberry32(seed * 7919 + 53), lumps, {
    radius: H.lump,
    count: (r) => Math.max(16, Math.round((H.density * 4 * Math.PI * r * r) / (H.card * H.card))),
    leafCard: H.card,
    bractCard: H.card * H.bract,
    cells: [0, 1],
    variants: 2,
    atlas: createHedgeAtlas(H.atlas),
    bractBias: 1.7,
    tuck: true,
    crown: H.crown,
    wrap: H.wrap,
    keep,
  });
}

function create({ seed = 1 } = {}) {
  const lumps = hedgeLumps(HEDGE.size, 101 + seed);
  const [w, , h] = HEDGE.size;
  const canes = hedgeCanes(seed, { x: [-w / 2 + 0.2, w / 2 - 0.2], y: h, z: 0 });
  const wood = createHedgeStems(canes.stems);
  const cards = createHedgeFoliage(seed, [...lumps, ...canes.lumps]);
  const group = new THREE.Group();
  group.name = 'bougainvillea hedge';
  group.add(wood.mesh, cards.mesh);
  const bounds = new THREE.Box3()
    .setFromObject(group)
    .getSize(new THREE.Vector3())
    .toArray()
    .map((v) => +v.toFixed(2));
  return {
    group,
    stats: {
      seed,
      lumps: lumps.length,
      leaves: cards.leaves,
      bracts: cards.bracts,
      pink: +(cards.bracts / (cards.leaves + cards.bracts)).toFixed(2),
      triangles: { stems: wood.tris, leaves: cards.tris, total: wood.tris + cards.tris },
      bounds,
    },
    dispose: () => (wood.dispose(), cards.dispose()),
  };
}

export const plant = {
  id: 'bougainvilleaHedge',
  label: 'Bougainvillea hedge (trimmed)',
  create,
  target: [0, 0.55, 0],
  distance: 4.2,
};
