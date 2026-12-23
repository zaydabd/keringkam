// Floating water hyacinth (Eichhornia crassipes): loose green clumps that drift down the Sarawak
// River on the current, often with a pale lilac flower spike. The user's choice (2026-12-03, "go"
// on making the river more aesthetic). Redrawn 2026-12-23 (Zayd's "go" on the river and sky plan):
// a plant is a rosette of flat round leaves on short stalks, some with a spike of flat lilac flowers,
// and the plants float in small rafts. One instanced mesh per kind, moved on the CPU each frame (the
// mirror and the ink pass see the same places). Simple shapes on purpose, not realistic ones; sizes,
// counts and lanes are design choices, not a survey: ESTIMATES.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SITE, rgb } from '../world/site.js';
import { OUTSIDE_THEME } from '../themes/index.js';
import { builtPiers, inRiver } from './bridgePlace.js';
import { FLOW, WIND } from './water.js';
import { createContract } from './contract.js';

export const HYACINTH = {
  rafts: 18,
  plants: [2, 5], // in a raft
  spread: 0.75, // how far apart a raft's plants float, times their widths
  // z bands they drift in: inside the river for every x of the drift, clear of the tower pier by the
  // Assembly (its block reaches about 13.4 m from its centre; ours is not built) and of our bank's foam line
  lanes: [
    [-31, -22],
    [-82, -64],
  ],
  x: [-160, 15], // where they drift, upstream to downstream (the river bends towards us past x 20)
  width: [1.5, 2.6], // a plant's width (m)
  fade: 8, // metres at each end of the drift over which a raft grows from nothing or shrinks away
  bob: 0.03, // m, up and down on the ripples
  spin: 0.04, // rad/s at most, a slow turn as it drifts
  flowers: 0.6, // the share of plants in flower
  clear: 15, // m: no lane comes nearer a tower pier's centre than this
  windDrift: 0.3, // m/s more drift at full wind, along the wind's push down the river
};

/** One plant, 1 m across at the water (y = 0): a rosette of leaves, and the flower spike if `flower`. */
function plantGeometry(flower, colours) {
  const parts = [];
  const paint = (g, c) => {
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c).flat(), 3));
    return g.index ? g.toNonIndexed() : g;
  };
  const [dark, light] = colours.leaf;
  // A leaf: a flat round blade on its stalk, standing `tilt` rad up from the water, its two halves in two greens.
  const leaf = (angle, out, lift, tilt, size) => {
    for (const [start, c] of [
      [0, light],
      [Math.PI, dark],
    ]) {
      const blade = new THREE.CircleGeometry(size, 5, start, Math.PI).rotateX(-Math.PI / 2).scale(1.1, 1, 1);
      parts.push(paint(blade.rotateZ(tilt).translate(out, lift, 0).rotateY(angle), c));
    }
    const stalk = new THREE.PlaneGeometry(0.05, lift).translate(out * 0.75, lift / 2, 0);
    parts.push(paint(stalk.rotateY(angle), colours.stem));
  };
  for (let i = 0; i < 6; i++) leaf((i / 6) * Math.PI * 2, 0.32, 0.09 + 0.03 * (i % 2), 0.4, 0.17);
  for (let i = 0; i < 4; i++) leaf((i / 4) * Math.PI * 2 + 0.5, 0.15, 0.24, 0.8, 0.15);
  if (flower) {
    parts.push(paint(new THREE.CylinderGeometry(0.018, 0.025, 0.4, 3, 1, true).translate(0, 0.3, 0), colours.stem));
    // flat flowers round the spike, facing out, smaller to the top
    const rows = [
      [0.42, 0.12, 4],
      [0.55, 0.11, 4],
      [0.67, 0.085, 3],
      [0.76, 0.06, 1],
    ];
    rows.forEach(([y, size, n], row) => {
      for (let i = 0; i < n; i++) {
        const angle = ((i + row * 0.5) / n) * Math.PI * 2;
        const place = (g, out) =>
          g
            .rotateX(-0.35)
            .translate(0, y, n > 1 ? out : 0)
            .rotateY(angle);
        parts.push(
          paint(place(new THREE.CircleGeometry(size, 6), 0.07), (i + row) % 3 ? colours.flower : colours.flowerDeep),
        );
        if (row === 1) parts.push(paint(place(new THREE.CircleGeometry(size * 0.35, 4), 0.08), colours.heart));
      }
    });
  }
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

/** Where each raft starts and how it drifts, and its plants (dx, dz from its middle), from `rand` (0..1). */
export function planHyacinth(rand) {
  const H = HYACINTH;
  const span = H.x[1] - H.x[0];
  const between = ([a, b]) => a + rand() * (b - a);
  const plan = [];
  for (let i = 0; i < H.rafts; i++) {
    const lane = H.lanes[i % H.lanes.length];
    const n = Math.round(between(H.plants));
    const room = H.width[1] * (0.5 + H.spread * 1.25); // the furthest a raft reaches from its middle
    const raft = {
      x0: H.x[0] + ((i + rand()) / H.rafts) * span, // spread along the river, so no two lie together
      z: between([lane[0] + room, lane[1] - room]),
      yaw: rand() * Math.PI * 2,
      spin: (rand() * 2 - 1) * H.spin,
      phase: rand() * Math.PI * 2,
    };
    for (let j = 0; j < n; j++) {
      const width = between(H.width) * (j ? 0.85 : 1);
      const away = j ? H.width[1] * H.spread * (0.75 + 0.5 * rand()) : 0;
      const angle = (j / Math.max(n - 1, 1)) * Math.PI * 2 + rand() * 0.6;
      plan.push({
        ...raft,
        dx: away * Math.cos(angle),
        dz: away * Math.sin(angle),
        reach: away + width / 2,
        width,
        turn: rand() * Math.PI * 2,
        flower: rand() < H.flowers,
      });
    }
  }
  return plan;
}

/** Every lane on the river for the whole drift and clear of the tower piers. */
export function checkHyacinth(plan, place = SITE.bridge) {
  const H = HYACINTH,
    c = createContract('water hyacinth');
  const piers = builtPiers(place);
  let off = 0,
    near = Infinity;
  for (const k of plan) {
    for (let x = H.x[0]; x <= H.x[1]; x += 5) {
      for (const dz of [-k.reach, k.reach]) if (!inRiver([x, k.z + dz])) off++;
      for (const [px, pz] of piers) near = Math.min(near, Math.hypot(x - px, k.z - pz) - k.reach);
    }
  }
  c.min('plants', plan.length, H.rafts * H.plants[0]);
  c.is('drift samples off the river', off, 0);
  c.min('nearest to a tower pier centre (m)', near, H.clear);
  return c.assert();
}

/**
 * The plants: one instanced mesh per kind (in flower or not) with `material` (the scene's toon
 * paint, vertex colours), on the water at `level`. update(t, wind) moves them down the river:
 * the current plus a push from the wind ({ strength, dir }, water.js WIND), bobbing more as it blows.
 */
export function createHyacinth({ level, material, rand, layers = [] }) {
  const H = HYACINTH;
  const colours = {
    leaf: OUTSIDE_THEME.hyacinth.leaf.map(rgb),
    stem: rgb(OUTSIDE_THEME.hyacinth.stem),
    flower: rgb(OUTSIDE_THEME.hyacinth.flower),
    flowerDeep: rgb(OUTSIDE_THEME.hyacinth.flowerDeep),
    heart: rgb(OUTSIDE_THEME.hyacinth.heart),
  };
  const plan = planHyacinth(rand);
  const contract = checkHyacinth(plan);
  const group = new THREE.Group();
  group.name = 'hyacinth';
  const kinds = [false, true].map((flower) => {
    const list = plan.filter((k) => k.flower === flower);
    const mesh = new THREE.InstancedMesh(plantGeometry(flower, colours), material, list.length);
    mesh.name = flower ? 'hyacinth-flowering' : 'hyacinth';
    mesh.frustumCulled = false; // they move along the whole river
    for (const l of layers) mesh.layers.enable(l);
    group.add(mesh);
    return { mesh, list };
  });
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    pos = new THREE.Vector3(),
    scale = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0);
  const span = H.x[1] - H.x[0];
  let drift = 0,
    last = 0; // metres drifted so far: the sum of each frame's speed, so a change of wind never jumps
  function update(t, wind = WIND) {
    const push = Math.max(0, wind.dir[0] / Math.hypot(...wind.dir)) * wind.strength * H.windDrift;
    drift += Math.max(0, t - last) * (FLOW.speed * FLOW.dir[0] + push);
    last = t;
    const bob = H.bob * (0.5 + 1.5 * wind.strength);
    for (const { mesh, list } of kinds) {
      list.forEach((k, i) => {
        const x = H.x[0] + ((((k.x0 - H.x[0] + drift) % span) + span) % span);
        const grow = Math.max(0, Math.min(1, (x - H.x[0]) / H.fade, (H.x[1] - x) / H.fade));
        const yaw = k.yaw + k.spin * t; // the raft turns as one
        const c = Math.cos(yaw),
          s = Math.sin(yaw);
        pos.set(
          x + (k.dx * c + k.dz * s) * grow,
          level + bob * Math.sin(t * (0.8 + wind.strength) + k.phase),
          k.z + (k.dz * c - k.dx * s) * grow,
        );
        q.setFromAxisAngle(up, yaw + k.turn);
        scale.setScalar(Math.max(k.width * grow, 1e-4));
        mesh.setMatrixAt(i, m.compose(pos, q, scale));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  update(0);
  const triangles = kinds.reduce(
    (a, { mesh, list }) => a + (mesh.geometry.attributes.position.count / 3) * list.length,
    0,
  );
  return {
    mesh: group,
    update,
    report: { contract, rafts: H.rafts, plants: plan.length, flowering: kinds[1].list.length, triangles },
    dispose() {
      for (const { mesh } of kinds) mesh.geometry.dispose();
    },
  };
}
