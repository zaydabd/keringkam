// The vines hanging at the house's windows and from its eaves (scene/house/garden), after the curtain
// creeper (Tarlmounia elliptica) that hangs from buildings all over Malaysia, Kuching included. From
// the photos (research/CREDITS.md, "Window vines"): many thin stems of all lengths that arch out of a
// thick leafy top and fall, forking on the way into thinner side stems; narrow leaves, left and right
// by turns, that stand off the stem and leave it to be seen; everything smaller, greener and lighter
// towards the tips (the user, 2026-12-23: the older vines "look better regarding its branches", "real
// in Kuching ... reference from there").
//
// Drawn as the bougainvillea under them is: every leaf one flat shape in the hedge's three greens, with
// no fold, no veins and no ink (the user: the outlines on the real-leaf vines "kinda ugly").
//
// Its own space is the other vines' (hangingVine.js): hung from y = 1.1, about 1.1 m long, which the
// wind counts on (scene/wind/settings.js W.vine). Sizes are read off the photos by eye.

import * as THREE from 'three';
import { mulberry32, range, shuffled } from '../../utils/rng.js';
import { addTube, createMeshWriter } from './tube.js';
import { createCelLeafMaterial, setCelLeafAttributes, setLeafJoints } from './celFoliage.js';
import { branchJoint, growHanging, pointAt, taper } from './grow.js';
import { labelWind } from '../windLabel.js';

export const GARLAND = {
  width: 0.4, // m between the outermost stems' starts
  stems: 6,
  length: [0.45, 1.08], // the shortest and the longest stem
  hang: { step: 0.045, gravity: 0.2, wander: 0.035, plane: 0.12 },
  spread: 0.36, // how far the outer stems lean out before they fall
  fork: { count: [2, 4], along: [0.18, 0.8], angle: [0.35, 0.65], length: [0.16, 0.34], gravity: 0.13 },
  sprigs: { count: 12, length: [0.08, 0.2] }, // short leafy ones over the top
  stem: { runner: 0.0045, radius: 0.0044, fork: 0.0028, tip: 0.0013, radial: 4 },
  leaf: { spacing: 0.03, size: [0.078, 0.036], lean: [0.8, 1.5] }, // size at a stem's start and tip; lean: how far a leaf stands off its stem
  tones: ['#1d4521', '#356d2c', '#64963f'], // the hedge's greens (plants/bougainvillea.js)
  wood: ['#8a7a5c', '#8fa65a'], // a stem's bark at its start, and its green tip
};

const TOP = 1.1;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** One leaf, 1 long from its stalk (the origin, on the stem) along +y: a narrow oval, blunt at the tip. */
function leafShape(steps = 5) {
  const half = (t) => 0.235 * Math.sin(Math.PI * t ** 0.9) ** 0.85;
  const position = [];
  const color = [];
  const index = [];
  const put = (x, y, tone) => {
    position.push(x, y, 0);
    color.push(tone, tone, tone);
  };
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = i === 0 || i === steps ? 0 : half(t);
    put(-w, t, 0.78);
    put(0, t, 1);
    put(w, t, 0.78);
  }
  for (let i = 0; i < steps; i++)
    for (const k of [0, 1]) {
      const a = i * 3 + k;
      if (i > 0) index.push(a, a + 1, a + 4);
      if (i < steps - 1) index.push(a, a + 4, a + 3);
      if (i === 0) index.push(...(k ? [1, a + 4, a + 3] : [1, a + 4, a + 3]));
      if (i === steps - 1) index.push(a, a + 1, i * 3 + 4);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      position.map((_, i) => (i % 3 === 2 ? 1 : 0)),
      3,
    ),
  );
  return g;
}

export function createGarland({ seed = 1, spec = GARLAND } = {}) {
  const rand = mulberry32(seed * 101 + 7);
  const { leaf: L, hang: H, stem: S } = spec;
  const stems = createMeshWriter({ wind: true });
  const [bark, green] = spec.wood.map((c) => new THREE.Color(c));
  const leaves = [];
  let stemTris = 0;

  const basis = new THREE.Matrix4();
  const x = new THREE.Vector3();
  const z = new THREE.Vector3();
  /**
   * A leaf at `at` growing along `y`, on the `out` side of its stem. Its face is turned to the room
   * (+z) more than outwards, so from the windows every leaf shows its shape and none its edge.
   */
  const place = (at, y, out, size, young, limb) => {
    y.normalize();
    z.set(out.x * 0.35, 0.3, 1);
    z.addScaledVector(y, -z.dot(y)).normalize();
    x.crossVectors(y, z);
    const tone = range(rand, 0.86, 1.08) + 0.14 * young;
    leaves.push({
      position: at.clone(),
      quaternion: new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(x, y, z)),
      scale: size,
      // each a little its own way, so light, mid and dark leaves lie side by side as in the hedge
      proxy: new THREE.Vector3(out.x, range(rand, -0.1, 1.5), out.z * 0.8).normalize(),
      depth: 0.6 + 0.4 * rand(),
      tint: new THREE.Color(tone * (range(rand, 0.96, 1.08) + 0.12 * young), tone, tone * range(rand, 0.9, 1)),
      limb,
    });
  };

  // The runner the ropes hang from, sagging a little; it stays still in the wind (no limb).
  const runner = Array.from({ length: 13 }, (_, i) => {
    const u = i / 12 - 0.5;
    return new THREE.Vector3(u * spec.width, TOP - 0.03 - 0.012 * Math.cos(u * Math.PI * 2), 0);
  });
  stemTris += addTube(stems, runner, taper(runner.length, S.runner, S.runner), {
    radial: 5,
    color: bark,
    closeStart: true,
    wind: { limb: null, twig: null },
  });

  /** One stem and its leaves, left and right by turns. `limb`: the stem it swings with. */
  const grow = (points, radius, limb, age = 0) => {
    const at = (t) => age + (1 - age) * t; // 0 old wood .. 1 a young tip
    stemTris += addTube(stems, points, taper(points.length, radius, S.tip), {
      radial: S.radial,
      colorAt: (v, u, t) => bark.clone().lerp(green, THREE.MathUtils.smoothstep(at(t), 0.1, 0.7)),
      wind: { limb, twig: null },
    });
    const length = branchJoint(points)[3];
    let side = rand() < 0.5 ? -1 : 1;
    for (let d = L.spacing * range(rand, 0.3, 1); d < length;) {
      const t = d / length;
      const { point, tangent } = pointAt(points, t);
      const size = THREE.MathUtils.lerp(...L.size, at(t)) * range(rand, 0.8, 1.2);
      side = -side;
      const a = range(rand, -0.8, 0.8); // round the stem, most to its sides as seen from the room
      const out = new THREE.Vector3(side * Math.cos(a), range(rand, -0.15, 0.35), Math.sin(a) * 0.5);
      place(point, tangent.clone().addScaledVector(out, range(rand, ...L.lean)), out, size, at(t), limb);
      d += L.spacing * (size / L.size[0] + 0.25) * range(rand, 0.75, 1.25);
    }
    const end = pointAt(points, 1);
    place(end.point, end.tangent.clone(), new THREE.Vector3(range(rand, -0.4, 0.4), 0, 1), L.size[1], 1, limb);
  };

  // The stems, along the runner in twos and threes rather than evenly; long and short side by side.
  const n = spec.stems;
  const lengths = shuffled(
    rand,
    Array.from({ length: n }, (_, i) => THREE.MathUtils.lerp(spec.length[1], spec.length[0], i / Math.max(1, n - 1))),
  );
  lengths.forEach((length, i) => {
    const u = (i + range(rand, 0.1, 0.9)) / n;
    const across = u - 0.5;
    const start = pointAt(runner, u).point;
    const dir = new THREE.Vector3(across * 2 * spec.spread + range(rand, -0.25, 0.25), -0.55, range(rand, -0.4, 0));
    const points = growHanging(rand, start, dir, { ...H, length });
    const limb = branchJoint(points);
    grow(points, S.radius, limb);
    const F = spec.fork;
    const forks = Math.round(range(rand, ...F.count) * (length / spec.length[1]));
    let side = rand() < 0.5 ? -1 : 1;
    for (let k = 0; k < forks; k++) {
      const t = THREE.MathUtils.lerp(...F.along, (k + rand()) / forks);
      const { point, tangent } = pointAt(points, t);
      side = -side;
      const d = tangent.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), side * range(rand, ...F.angle));
      // no fork hangs below the longest stem
      const most = length * (1 - t) + 0.05;
      grow(
        growHanging(rand, point, d, { ...H, gravity: F.gravity, length: Math.min(most, range(rand, ...F.length)) }),
        S.fork,
        limb,
        0.35 + 0.3 * t,
      );
    }
  });
  // The leafy top: short sprigs off the runner, to all sides.
  for (let i = 0; i < spec.sprigs.count; i++) {
    const { point } = pointAt(runner, (i + rand()) / spec.sprigs.count);
    const a = i * GOLDEN;
    const dir = new THREE.Vector3(Math.cos(a), range(rand, -0.5, 0.05), Math.sin(a) * 0.4);
    const points = growHanging(rand, point, dir, { ...H, step: 0.02, length: range(rand, ...spec.sprigs.length) });
    grow(points, S.fork, branchJoint(points), 0.1);
  }

  const group = new THREE.Group();
  group.name = 'garland';
  const stemGeometry = stems.toGeometry();
  const stemMaterial = labelWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 'vine');
  const stemMesh = new THREE.Mesh(stemGeometry, stemMaterial);
  stemMesh.name = 'stems';
  const leafGeometry = leafShape();
  const leafMaterial = createCelLeafMaterial({ tones: spec.tones, paintRef: '#ffffff', proxyWeight: 0.8 });
  setCelLeafAttributes(leafGeometry, leaves);
  setLeafJoints(leafGeometry, leaves);
  const leafMesh = new THREE.InstancedMesh(leafGeometry, leafMaterial, leaves.length);
  leafMesh.name = 'leaves';
  const m = new THREE.Matrix4();
  const sc = new THREE.Vector3();
  leaves.forEach((l, i) => {
    leafMesh.setMatrixAt(i, m.compose(l.position, l.quaternion, sc.setScalar(l.scale)));
    leafMesh.setColorAt(i, l.tint);
  });
  leafMesh.computeBoundingSphere();
  group.add(stemMesh, leafMesh);

  const leafTris = (leafGeometry.index.count / 3) * leaves.length;
  return {
    group,
    stats: {
      seed,
      leaves: leaves.length,
      triangles: { stems: stemTris, leaves: leafTris, total: stemTris + leafTris },
    },
    dispose() {
      for (const o of [stemGeometry, stemMaterial, leafGeometry, leafMaterial, leafMesh]) o.dispose();
    },
  };
}
