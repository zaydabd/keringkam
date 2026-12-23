// The vines hanging at the house's windows and from its eaves (scene/house/garden): leafy ropes,
// each a stem hidden in overlapping leaves, big and close at the top and small at the tip, some long
// and some short. Drawn as the bougainvillea under them is: every leaf one flat shape in the hedge's
// three greens, with no fold, no veins and no ink, so a rope reads as its leaves and not as lines
// (the user, 2026-12-23: the outlines on the real-leaf vines "kinda ugly", "try a different approach").
//
// Its own space is the other vines' (hangingVine.js): hung from y = 1.1, about 1.1 m long, which the
// wind counts on (scene/wind/settings.js W.vine). All sizes are guesses, tuned by eye.

import * as THREE from 'three';
import { mulberry32, range, shuffled } from '../../utils/rng.js';
import { addTube, createMeshWriter } from './tube.js';
import { createCelLeafMaterial, setCelLeafAttributes, setLeafJoints } from './celFoliage.js';
import { branchJoint, growHanging, pointAt, taper } from './grow.js';
import { labelWind } from '../windLabel.js';

export const GARLAND = {
  width: 0.4, // m between the outermost ropes
  ropes: 5,
  length: [0.32, 1.05], // the shortest and the longest rope
  hang: { step: 0.04, gravity: 0.6, wander: 0.13, plane: 0.15 },
  stem: { runner: 0.006, radius: 0.0028, tip: 0.0015, radial: 4 },
  leaf: { spacing: 0.021, size: [0.088, 0.046], out: 0.95 }, // size at the top and at the tip; out: how far a leaf leans off the rope
  crown: { leaves: 34, size: 0.1 }, // the leaves along the top, over the ropes' starts
  tones: ['#1d4521', '#356d2c', '#64963f'], // the hedge's greens (plants/bougainvillea.js)
  wood: '#5f8a3c',
};

const TOP = 1.1;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * One leaf, 1 long from its stalk (the origin, on the stem) along +y: the hedge's broad oval with a
 * short point. It bows out in front of the stem at once and hides it, but shades as a flat one.
 */
function leafShape(steps = 8) {
  const half = (t) => 0.45 * Math.sin(Math.PI * t ** 0.62) ** 0.75 * (1 - 0.35 * t ** 3);
  const bow = (t) => 0.15 * THREE.MathUtils.smoothstep(t, 0, 0.3);
  const position = [];
  const color = [];
  const index = [];
  const put = (x, y, tone) => {
    position.push(x, y, bow(y));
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
  const wood = new THREE.Color(spec.wood);
  const leaves = [];
  let stemTris = 0;

  const basis = new THREE.Matrix4();
  const x = new THREE.Vector3();
  const z = new THREE.Vector3();
  /**
   * A leaf at `at` hanging along `y`, on the `out` side of its rope. Its face is turned to the room
   * (+z) more than outwards, so from the windows every leaf shows its shape and none its edge.
   */
  const place = (at, y, out, size, depth, limb) => {
    y.normalize();
    z.set(out.x * 0.3, 0.42, 1); // tipped a little up, so its tip lies over the next leaf down, as roof tiles
    z.addScaledVector(y, -z.dot(y)).normalize();
    x.crossVectors(y, z);
    const tone = range(rand, 0.86, 1.1);
    leaves.push({
      position: at.clone(),
      quaternion: new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(x, y, z)),
      scale: size,
      // each a little its own way, so light, mid and dark leaves lie side by side as in the hedge
      proxy: new THREE.Vector3(out.x, range(rand, -0.1, 1.5), out.z * 0.8).normalize(),
      depth,
      tint: new THREE.Color(tone * range(rand, 0.96, 1.08), tone, tone * range(rand, 0.9, 1)),
      limb,
    });
  };

  // The runner the ropes hang from, sagging a little; it stays still in the wind (no limb).
  const runner = Array.from({ length: 13 }, (_, i) => {
    const u = i / 12 - 0.5;
    return new THREE.Vector3(u * (spec.width + 0.06), TOP - 0.03 - 0.012 * Math.cos(u * Math.PI * 2), 0);
  });
  stemTris += addTube(stems, runner, taper(runner.length, S.runner, S.runner), {
    radial: 5,
    color: wood,
    closeStart: true,
    wind: { limb: null, twig: null },
  });

  // The ropes, evenly along it; lengths shuffled so long and short ones hang side by side.
  const lengths = shuffled(
    rand,
    Array.from({ length: spec.ropes }, (_, i) =>
      THREE.MathUtils.lerp(spec.length[1], spec.length[0], i / Math.max(1, spec.ropes - 1)),
    ),
  );
  lengths.forEach((length, i) => {
    const across = spec.ropes > 1 ? i / (spec.ropes - 1) - 0.5 : 0;
    const start = pointAt(runner, 0.5 + (across * spec.width) / (spec.width + 0.06)).point;
    const points = growHanging(rand, start, new THREE.Vector3(across * 0.4, -1, range(rand, -0.2, 0.2)), {
      ...H,
      length,
    });
    const limb = branchJoint(points);
    stemTris += addTube(stems, points, taper(points.length, S.radius, S.tip), {
      radial: S.radial,
      color: wood,
      wind: { limb, twig: null },
    });
    let turn = range(rand, 0, Math.PI * 2);
    for (let s = 0; s < length;) {
      const t = s / length;
      const at = pointAt(points, t);
      const size = THREE.MathUtils.lerp(...L.size, t ** 0.8) * range(rand, 0.85, 1.15);
      turn += GOLDEN + range(rand, -0.4, 0.4);
      const out = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn));
      const y = at.tangent.clone().addScaledVector(out, L.out * range(rand, 0.7, 1.3));
      y.z *= 0.35; // to the sides more than to and fro, so they do not cut through one another
      place(at.point, y, out, size, 0.55 + 0.45 * rand(), limb);
      s += L.spacing * (size / L.size[1]) * 0.75; // big leaves further apart
    }
    // the last leaf closes the rope, so no bare stem shows
    const end = pointAt(points, 1);
    place(end.point, end.tangent.clone(), new THREE.Vector3(range(rand, -0.4, 0.4), 0, 1), L.size[1], 1, limb);
  });
  // The crown: leaves on the runner, over the ropes' tops.
  for (let i = 0; i < spec.crown.leaves; i++) {
    const a = i * GOLDEN;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const { point } = pointAt(runner, (i + rand()) / spec.crown.leaves);
    const y = new THREE.Vector3(out.x * 0.7, range(rand, -1, -0.5), out.z * 0.25);
    place(point, y, out, spec.crown.size * range(rand, 0.75, 1.1), 0.7 + 0.3 * rand(), null);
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
