// Floating water hyacinth (Eichhornia crassipes): loose green clumps that drift down the Sarawak
// River on the current, often with a pale lilac flower spike. The user's choice (2026-12-03, "go"
// on making the river more aesthetic). A stylisation: a clump is a rosette of glossy rounded leaves
// with a flower on top, one instanced mesh, moved on the CPU each frame (the mirror and the ink pass
// see the same places). Sizes, counts and lanes are design choices, not a survey: ESTIMATES.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SITE, rgb } from '../world/site.js';
import { OUTSIDE_THEME } from '../themes/index.js';
import { builtPiers, inRiver } from './bridgePlace.js';
import { FLOW, WIND } from './water.js';
import { createContract } from './contract.js';

export const HYACINTH = {
  count: 28,
  // z bands they drift in: inside the river for every x of the drift, clear of the tower pier by the
  // Assembly (its block reaches about 13.4 m from its centre; ours is not built) and of our bank's foam line
  lanes: [
    [-31, -22],
    [-82, -64],
  ],
  x: [-160, 15], // where they drift, upstream to downstream (the river bends towards us past x 20)
  width: [0.9, 2.2], // a clump's width (m)
  fade: 8, // metres at each end of the drift over which a clump grows from nothing or shrinks away
  bob: 0.03, // m, up and down on the ripples
  spin: 0.04, // rad/s at most, a slow turn as it drifts
  flowers: 0.6, // the share of clumps in flower
  clear: 15, // m: no lane comes nearer a tower pier's centre than this
  windDrift: 0.3, // m/s more drift at full wind, along the wind's push down the river
};

/** One clump, 1 m across at the water (y = 0): a rosette of leaves, and the flower spike if `flower`. */
function clumpGeometry(flower, colours) {
  const parts = [];
  const paint = (g, c) => {
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c).flat(), 3));
    return g.toNonIndexed();
  };
  const leaf = (angle, out, lift, tilt, c) => {
    const g = new THREE.SphereGeometry(0.2, 7, 4).scale(1, 0.4, 0.75);
    g.rotateZ(tilt).translate(out, lift, 0).rotateY(angle);
    parts.push(paint(g, c));
  };
  const [dark, light] = colours.leaf;
  for (let i = 0; i < 6; i++) leaf((i / 6) * Math.PI * 2, 0.3, 0.06, 0.35, i % 2 ? dark : light);
  for (let i = 0; i < 3; i++) leaf((i / 3) * Math.PI * 2 + 0.5, 0.12, 0.16, 0.7, light);
  if (flower) {
    parts.push(paint(new THREE.CylinderGeometry(0.018, 0.025, 0.42, 5).translate(0, 0.3, 0), dark));
    for (let i = 0; i < 4; i++) {
      const g = new THREE.SphereGeometry(0.07, 5, 4).scale(1, 0.75, 1);
      g.translate(0.05 * Math.cos(i * 1.9), 0.42 + i * 0.07, 0.05 * Math.sin(i * 1.9));
      parts.push(paint(g, i === 1 ? colours.heart : colours.flower));
    }
  }
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

/** Where each clump starts and how it drifts, from `rand` (0..1). */
export function planHyacinth(rand) {
  const H = HYACINTH;
  return Array.from({ length: H.count }, (_, i) => {
    const lane = H.lanes[i % H.lanes.length];
    return {
      x0: H.x[0] + rand() * (H.x[1] - H.x[0]),
      z: lane[0] + rand() * (lane[1] - lane[0]),
      width: H.width[0] + rand() * (H.width[1] - H.width[0]),
      yaw: rand() * Math.PI * 2,
      spin: (rand() * 2 - 1) * H.spin,
      phase: rand() * Math.PI * 2,
      flower: rand() < H.flowers,
    };
  });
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
      for (const dz of [-k.width / 2, k.width / 2]) if (!inRiver([x, k.z + dz])) off++;
      for (const [px, pz] of piers) near = Math.min(near, Math.hypot(x - px, k.z - pz));
    }
  }
  c.is('clumps', plan.length, H.count);
  c.is('drift samples off the river', off, 0);
  c.min('nearest to a tower pier centre (m)', near, H.clear);
  return c.assert();
}

/**
 * The clumps: one instanced mesh per kind (in flower or not) with `material` (the scene's toon
 * paint, vertex colours), on the water at `level`. update(t, wind) moves them down the river:
 * the current plus a push from the wind ({ strength, dir }, water.js WIND), bobbing more as it blows.
 */
export function createHyacinth({ level, material, rand, layers = [] }) {
  const H = HYACINTH;
  const colours = {
    leaf: OUTSIDE_THEME.hyacinth.leaf.map(rgb),
    flower: rgb(OUTSIDE_THEME.hyacinth.flower),
    heart: rgb(OUTSIDE_THEME.hyacinth.heart),
  };
  const plan = planHyacinth(rand);
  const contract = checkHyacinth(plan);
  const group = new THREE.Group();
  group.name = 'hyacinth';
  const kinds = [false, true].map((flower) => {
    const list = plan.filter((k) => k.flower === flower);
    const mesh = new THREE.InstancedMesh(clumpGeometry(flower, colours), material, list.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // they drift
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
        pos.set(x, level + bob * Math.sin(t * (0.8 + wind.strength) + k.phase), k.z);
        q.setFromAxisAngle(up, k.yaw + k.spin * t);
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
    report: { contract, clumps: plan.length, flowering: kinds[1].list.length, triangles },
    dispose() {
      for (const { mesh } of kinds) mesh.geometry.dispose();
    },
  };
}
