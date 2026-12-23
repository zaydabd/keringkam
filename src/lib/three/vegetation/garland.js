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
  stems: 7,
  length: [0.36, 1.08], // the shortest and the longest stem
  long: 0, // the end its longest stems hang at: -1 left, 1 right (the rest shorter by steps, a swag), 0 mixed
  hang: { step: 0.045, gravity: 0.3, wander: 0.05, plane: 0.12 },
  spread: 0.42, // how far the outer stems lean out before they fall
  flick: 0.03, // m a tip turns out at its end
  fork: { count: [2, 4], along: [0.15, 0.75], angle: [0.3, 0.55], length: [0.18, 0.36], gravity: 0.22 },
  sprigs: { count: 12, length: [0.08, 0.2] }, // short leafy ones over the top
  stem: { runner: 0.0055, radius: 0.0054, fork: 0.0032, tip: 0.0013, radial: 4 },
  leaf: { spacing: 0.03, size: [0.08, 0.036], lean: [0.65, 1] }, // size at a stem's start and tip; lean: how far a leaf stands off its stem
  back: 0.05, // m the shaded stems hang behind the sunny ones
  tones: ['#1d4521', '#356d2c', '#64963f'], // the hedge's greens (plants/bougainvillea.js)
  // What a leaf's colour is in full light: behind, in front, and at the young tips. They go by where
  // the leaf is and not by chance, so a stem reads as one soft run from deep to fresh green.
  greens: ['#2c6237', '#4f8c3b', '#a6c653'],
  wood: ['#6e4530', '#86a04e'], // a stem's bark at its start, and its green tip
};

const TOP = 1.1;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * One leaf, 1 long from its stalk (the origin, on the stem) along +y: a slim oval with a point, curved a
 * little to one side. Its two halves are two flat tones, as one stroke of light down the leaf.
 */
function leafShape(steps = 5) {
  const half = (t) => 0.225 * Math.sin(Math.PI * t ** 0.8) ** 0.9;
  const bend = (t) => 0.09 * Math.sin(Math.PI * t);
  const position = [];
  const color = [];
  const index = [];
  for (const [side, tone] of [
    [-1, 0.66],
    [1, 1.14],
  ]) {
    const first = position.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const w = i === 0 || i === steps ? 0 : half(t);
      position.push(bend(t), t, 0, bend(t) + side * w, t, 0);
      color.push(tone, tone, tone, tone, tone, tone);
    }
    for (let i = 0; i < steps; i++) {
      const a = first + i * 2;
      const quad = [a, a + 1, a + 3, a, a + 3, a + 2]; // the first and the last are one triangle each
      const tris = i === 0 ? quad.slice(3) : i === steps - 1 ? quad.slice(0, 3) : quad;
      if (side < 0) tris.reverse();
      index.push(...tris);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  const flat = position.map((_, i) => (i % 3 === 2 ? 1 : 0));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(flat, 3));
  return g;
}

export function createGarland({ seed = 1, spec = GARLAND } = {}) {
  const rand = mulberry32(seed * 101 + 7);
  const { leaf: L, hang: H, stem: S } = spec;
  const stems = createMeshWriter({ wind: true });
  const [bark, green] = spec.wood.map((c) => new THREE.Color(c));
  const light = new THREE.Color(spec.tones[2]);
  // as shares of the lightest tone, which the leaf's material multiplies them by
  const [deep, mid, fresh] = spec.greens.map((c) => {
    const g = new THREE.Color(c);
    return g.setRGB(g.r / light.r, g.g / light.g, g.b / light.b);
  });
  const leaves = [];
  let stemTris = 0;

  const basis = new THREE.Matrix4();
  const x = new THREE.Vector3();
  const z = new THREE.Vector3();
  /**
   * A leaf at `at` growing along `y`, on the `out` side of its stem. Its face is turned to the room
   * (+z) more than outwards, so from the windows every leaf shows its shape and none its edge.
   */
  const place = (at, y, out, size, { young, shade }, limb) => {
    y.normalize();
    z.set(out.x * 0.35, 0.3, 1);
    z.addScaledVector(y, -z.dot(y)).normalize();
    x.crossVectors(y, z);
    const tint = mid
      .clone()
      .lerp(deep, shade)
      .lerp(fresh, 0.85 * young ** 1.6 * (1 - 0.6 * shade));
    tint.multiplyScalar(range(rand, 0.93, 1.07));
    leaves.push({
      position: at.clone(),
      quaternion: new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(x, y, z)),
      scale: size,
      proxy: new THREE.Vector3(0, 1, 0.6).normalize(), // all one way: the vine goes light or dark with the sun as one
      depth: 1,
      tint,
      limb,
    });
  };

  // The runner the ropes hang from, sagging a little; it stays still in the wind (no limb).
  const runner = Array.from({ length: 13 }, (_, i) => {
    const u = i / 12 - 0.5;
    return new THREE.Vector3(u * spec.width, TOP - 0.03 - 0.012 * Math.cos(u * Math.PI * 2), 0);
  });

  /**
   * One stem and its leaves, left and right by turns. `limb`: the stem it swings with; `age`: how young
   * it starts (0 old wood .. 1 a tip); `shade`: 1 behind the others .. 0 in front.
   */
  const grow = (points, radius, limb, { age = 0, shade = 0 } = {}) => {
    const at = (t) => age + (1 - age) * t;
    stemTris += addTube(stems, points, taper(points.length, radius, S.tip), {
      radial: S.radial,
      colorAt: (v, u, t) => bark.clone().lerp(green, THREE.MathUtils.smoothstep(at(t), 0.35, 0.95)),
      wind: { limb, twig: null },
    });
    const length = branchJoint(points)[3];
    let side = rand() < 0.5 ? -1 : 1;
    for (let d = L.spacing * range(rand, 0.3, 1); d < length;) {
      const t = d / length;
      const { point, tangent } = pointAt(points, t);
      const size = THREE.MathUtils.lerp(...L.size, at(t)) * range(rand, 0.9, 1.12);
      side = -side;
      const a = range(rand, -0.6, 0.6); // round the stem, most to its sides as seen from the room
      const out = new THREE.Vector3(side * Math.cos(a), range(rand, -0.3, 0.05), Math.sin(a) * 0.5);
      const y = tangent.clone().addScaledVector(out, range(rand, ...L.lean));
      place(point, y, out, size, { young: at(t), shade }, limb);
      d += L.spacing * (size / L.size[0] + 0.25) * range(rand, 0.9, 1.1);
    }
    const end = pointAt(points, 1);
    const out = new THREE.Vector3(range(rand, -0.4, 0.4), 0, 1);
    place(end.point, end.tangent.clone(), out, L.size[1], { young: 1, shade }, limb);
  };
  /** A hanging stem whose last part turns out a little to `side`. */
  const hanging = (from, dir, side, options) => {
    const points = growHanging(rand, from, dir, { ...H, ...options });
    points.forEach((p, i) => (p.x += side * spec.flick * Math.max(0, (i / (points.length - 1) - 0.6) / 0.4) ** 2));
    return points;
  };

  grow(runner, S.runner, null, { shade: 0.3 }); // leaves on the runner too, so no bare twig shows on top

  // The stems, along the runner; every other one hangs behind, in the shade, and shorter.
  const n = spec.stems;
  const order = shuffled(
    rand,
    Array.from({ length: n }, (_, i) => i / Math.max(1, n - 1)),
  );
  for (let i = 0; i < n; i++) {
    const u = (i + range(rand, 0.2, 0.8)) / n;
    const across = u - 0.5;
    const shade = i % 2;
    const e = spec.long ? 0.5 + (i / (n - 1) - 0.5) * spec.long : order[i]; // 1 at the longest
    const length = THREE.MathUtils.lerp(...spec.length, e ** 1.2) * (shade ? 0.82 : 1);
    const start = pointAt(runner, u).point;
    const lean = across * 2 * spec.spread + range(rand, -0.12, 0.12);
    const points = hanging(start, new THREE.Vector3(lean, -0.3, shade ? -0.35 : -0.05), Math.sign(lean), { length });
    if (shade) points.forEach((p, j) => (p.z -= spec.back * Math.min(1, j / 4)));
    const limb = branchJoint(points);
    grow(points, S.radius, limb, { shade });
    const F = spec.fork;
    const forks = Math.round(range(rand, ...F.count) * (length / spec.length[1]));
    let side = Math.sign(lean) || 1;
    for (let k = 0; k < forks; k++) {
      const t = THREE.MathUtils.lerp(...F.along, (k + range(rand, 0.2, 0.8)) / forks);
      const { point, tangent } = pointAt(points, t);
      const d = tangent.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), side * range(rand, ...F.angle));
      // no fork hangs below the longest stem
      const most = length * (1 - t) + 0.05;
      const shoot = hanging(point, d, side, {
        gravity: F.gravity,
        length: Math.min(most, range(rand, ...F.length)),
      });
      grow(shoot, S.fork, limb, { age: 0.35 + 0.3 * t, shade });
      side = -side;
    }
  }
  // The leafy top: short sprigs off the runner, to all sides.
  for (let i = 0; i < spec.sprigs.count; i++) {
    const { point } = pointAt(runner, i / (spec.sprigs.count - 1)); // one at each end, over the runner
    const a = i * GOLDEN;
    const dir = new THREE.Vector3(Math.cos(a), range(rand, -0.5, 0.05), Math.sin(a) * 0.4);
    const points = growHanging(rand, point, dir, { ...H, step: 0.02, length: range(rand, ...spec.sprigs.length) });
    grow(points, S.fork, branchJoint(points), { age: 0.1, shade: (i % 3) / 3 });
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
