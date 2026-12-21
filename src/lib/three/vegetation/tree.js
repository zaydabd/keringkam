// Stylised trees and bushes, original procedural designs in the style of references V3 (birch
// pack) and V4 (oak pack); see research/CREDITS.md. Those models have no licence for reuse, so
// nothing is copied: no geometry, no texture, no measurement. Only the general style is followed:
//   birch: a slim white trunk with dark marks, light upward branches, small toothed yellow-green leaves;
//   oak:   a thick, curved brown trunk that forks low, long twisting limbs, lobed blue-green leaves.
//
// After .claude/skills/threejs-procedural-vegetation:
//   - a species table per level (TREE_SPECIES, below): length, radius, taper, child count,
//     emergence range, angle, gnarl, upward pull, sections, radial segments;
//   - growth from a queue, so jobs and triangles are counted per level;
//   - children in stratified slots along the parent with independently shuffled angular slots;
//   - each section turns by inherited direction + smooth gnarl + tropism (upward pull);
//   - foliage only after the branches are final: round clumps of leaf-size alpha-cut cards at the
//     twig ends, with normals from each clump's sphere and the crown volume (stylised style);
//   - no wind of its own: the references do not move. Each branch carries the data the scene's wind
//     needs to swing it on its own (`wind`, below; scene/wind/).
// Units: metres. Every size is a design choice.

import * as THREE from 'three';
import { mulberry32, range, shuffled, stratified } from '../../utils/rng.js';
import { addTube, createMeshWriter } from './tube.js';
import { UP } from './grow.js';
import { CEL_RAMP_GLSL, FOLIAGE_SUN, toneUniforms } from './celFoliage.js';
import { barkRepeat, createBarkMaterial } from './bark.js';
import { sinHash } from '../../utils/noise.js';

import { labelWind } from '../windLabel.js';
const birchBark = (() => {
  const white = new THREE.Color('#e9e6dd');
  const dark = new THREE.Color('#2b2925');
  const grey = new THREE.Color('#b9b5aa');
  const out = new THREE.Color();
  // Dark horizontal marks (lenticels) in bands, a darker base. Hash, so it is stable per vertex.
  const hash = sinHash;
  return (v, u, t, level) => {
    const band = Math.floor(v * 9);
    const mark = hash(band, Math.floor(u * 5)) > 0.72 && level < 2;
    out.copy(white).lerp(grey, hash(band, 1.3) * 0.35);
    if (mark) out.lerp(dark, 0.85);
    if (level === 0 && v < 0.5) out.lerp(dark, (1 - v / 0.5) * 0.55);
    return out;
  };
})();

const oakBark = (() => {
  const light = new THREE.Color('#7a5537');
  const dark = new THREE.Color('#3c2616');
  const out = new THREE.Color();
  // Vertical ridges that twist slowly up the trunk.
  return (v, u) => {
    const ridge = 0.5 + 0.5 * Math.sin((u * 7 + v * 0.35) * Math.PI * 2);
    return out.copy(dark).lerp(light, ridge ** 1.5);
  };
})();

// `foliage`: stylised leaf clumps at the twig ends.
//   radius: clump radius (m); merge: clumps closer than radius*merge become one;
//   density: how many times the clump's surface is covered by cards (count = density·4πr²/card²);
//   card: card size (m), about one leaf, as the Substack guide states;
//   mask: bend of the leaf-stroke cut-out; tones: cel ramp colours, shadow → mid → light.
// The numbers are design choices.
export const TREE_SPECIES = {
  birch: {
    bark: birchBark,
    levels: [
      { length: [5.2, 6.2], radius: 0.12, tip: 0.025, sections: 22, radial: 10, gnarl: 0.02, up: 0.08, lean: 0.03 },
      {
        count: 10,
        emerge: [0.35, 0.9],
        angle: [0.85, 1.15],
        length: [0.4, 0.52],
        radius: 0.38,
        tip: 0.012,
        sections: 9,
        radial: 6,
        gnarl: 0.16,
        up: 0.07,
        shorten: 0.6,
      },
      {
        count: 5,
        emerge: [0.3, 0.95],
        angle: [0.5, 0.85],
        length: [0.4, 0.55],
        radius: 0.5,
        tip: 0.006,
        sections: 5,
        radial: 4,
        gnarl: 0.2,
        up: 0.08,
        shorten: 0.3,
      },
      {
        count: 5,
        emerge: [0.2, 1],
        angle: [0.6, 1.0],
        length: [0.45, 0.65],
        radius: 0.6,
        tip: 0.003,
        sections: 4,
        radial: 3,
        gnarl: 0.25,
        up: 0.02,
        shorten: 0.3,
      },
    ],
    foliage: {
      radius: 0.75,
      merge: 1.1,
      density: 1.5,
      card: 0.16,
      mask: { curve: 0.06 },
      tones: ['#3d6418', '#7fa72a', '#d2e35e'],
    },
  },
  oak: {
    bark: oakBark,
    levels: [
      { length: [2.2, 2.8], radius: 0.3, tip: 0.17, sections: 16, radial: 12, gnarl: 0.05, up: 0.15, lean: 0.05 },
      {
        count: 4,
        emerge: [0.65, 1],
        angle: [0.8, 1.1],
        length: [1.1, 1.4],
        radius: 0.62,
        tip: 0.04,
        sections: 14,
        radial: 8,
        gnarl: 0.12,
        up: 0.05,
        shorten: 0.2,
      },
      {
        count: 6,
        emerge: [0.3, 0.95],
        angle: [0.7, 1.0],
        length: [0.45, 0.6],
        radius: 0.5,
        tip: 0.012,
        sections: 7,
        radial: 5,
        gnarl: 0.22,
        up: 0.1,
        shorten: 0.3,
      },
      {
        count: 6,
        emerge: [0.15, 1],
        angle: [0.6, 1.0],
        length: [0.4, 0.6],
        radius: 0.6,
        tip: 0.004,
        sections: 4,
        radial: 3,
        gnarl: 0.25,
        up: 0.05,
        shorten: 0.3,
      },
    ],
    foliage: {
      radius: 0.95,
      merge: 1.1,
      density: 1.5,
      card: 0.18,
      mask: { curve: 0.04 },
      tones: ['#1c4a3c', '#3f8656', '#a3dca0'],
    },
  },
  birchBush: {
    bark: birchBark,
    levels: [
      { length: [0.25, 0.3], radius: 0.05, tip: 0.035, sections: 3, radial: 8, gnarl: 0.05, up: 0.05, lean: 0.05 },
      {
        count: 6,
        emerge: [0.2, 1],
        angle: [0.4, 0.9],
        length: [3.0, 4.0],
        radius: 0.6,
        tip: 0.008,
        sections: 7,
        radial: 5,
        gnarl: 0.18,
        up: 0.12,
        shorten: 0.2,
      },
      {
        count: 5,
        emerge: [0.3, 0.95],
        angle: [0.5, 0.9],
        length: [0.35, 0.5],
        radius: 0.6,
        tip: 0.003,
        sections: 4,
        radial: 3,
        gnarl: 0.22,
        up: 0.06,
        shorten: 0.2,
      },
    ],
    foliage: {
      radius: 0.4,
      merge: 1.0,
      density: 1.0,
      card: 0.09,
      mask: { curve: 0.06 },
      tones: ['#3d6418', '#7fa72a', '#d2e35e'],
    },
  },
  oakBush: {
    bark: oakBark,
    levels: [
      { length: [0.25, 0.3], radius: 0.07, tip: 0.05, sections: 3, radial: 8, gnarl: 0.05, up: 0.05, lean: 0.05 },
      {
        count: 5,
        emerge: [0.2, 1],
        angle: [0.5, 0.95],
        length: [2.6, 3.4],
        radius: 0.6,
        tip: 0.012,
        sections: 7,
        radial: 5,
        gnarl: 0.22,
        up: 0.1,
        shorten: 0.2,
      },
      {
        count: 5,
        emerge: [0.3, 0.95],
        angle: [0.5, 0.9],
        length: [0.35, 0.5],
        radius: 0.6,
        tip: 0.004,
        sections: 4,
        radial: 3,
        gnarl: 0.22,
        up: 0.06,
        shorten: 0.2,
      },
    ],
    foliage: {
      radius: 0.42,
      merge: 1.0,
      density: 1.0,
      card: 0.1,
      mask: { curve: 0.04 },
      tones: ['#1c4a3c', '#3f8656', '#a3dca0'],
    },
  },
};

const _n = new THREE.Vector3();
const _b = new THREE.Vector3();

/** Any unit vector perpendicular to `t`, and its partner, into _n and _b. */
function perpendiculars(t) {
  _n.set(0, 0, 1);
  if (Math.abs(t.z) > 0.9) _n.set(1, 0, 0);
  _n.addScaledVector(t, -t.dot(_n)).normalize();
  _b.crossVectors(t, _n);
}

/**
 * Grows one branch as a polyline. Gnarl is a curvature that persists, so bends stay smooth.
 * `elbow` (0..1, optional per level): the branch leaves that much closer to its parent's
 * direction `from`, then turns to its own direction over the first `elbowLen` of its sections,
 * so it curves out of the fork instead of leaving at a hard angle. No extra random numbers.
 * `kink` (radians-ish, optional): sharp sideways turns at a `kinkRate` share of the sections.
 */
function growBranch(rand, origin, dir, length, spec, from) {
  const points = [origin.clone()];
  const target = dir.clone().normalize();
  const d = target.clone();
  const k = spec.elbow && from ? Math.max(1, Math.round(spec.sections * (spec.elbowLen ?? 0.35))) : 0;
  if (k) d.lerp(from, spec.elbow).normalize();
  const bend = new THREE.Vector3();
  const kick = new THREE.Vector3();
  const p = origin.clone();
  const step = length / spec.sections;
  for (let i = 0; i < spec.sections; i++) {
    kick.set(range(rand, -1, 1), range(rand, -1, 1), range(rand, -1, 1));
    bend.multiplyScalar(0.6).addScaledVector(kick, spec.gnarl);
    if (i < k) d.lerp(target, 1 / (k - i)).normalize();
    // Kinks (optional per level): now and then the branch turns sharply sideways, the zigzag
    // of an old rain tree limb. Extra random numbers only for levels that set `kink`.
    if (spec.kink && i >= Math.max(1, Math.round(spec.sections * 0.25)) && rand() < (spec.kinkRate ?? 0.35)) {
      kick.set(range(rand, -1, 1), range(rand, -0.5, 0.5), range(rand, -1, 1));
      kick.addScaledVector(d, -kick.dot(d));
      if (kick.lengthSq() > 1e-6) d.addScaledVector(kick.normalize(), spec.kink).normalize();
    }
    d.add(bend).addScaledVector(UP, spec.up).normalize();
    p.addScaledVector(d, step);
    points.push(p.clone());
  }
  return points;
}

function pointAndRadius(points, radii, t) {
  const f = THREE.MathUtils.clamp(t, 0, 1) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(f));
  return {
    point: points[i].clone().lerp(points[i + 1], f - i),
    tangent: points[i + 1].clone().sub(points[i]).normalize(),
    radius: THREE.MathUtils.lerp(radii[i], radii[i + 1], f - i),
  };
}

/**
 * An original procedural cut-out (no downloaded texture): one tapered, slightly curved brush
 * stroke about the shape of a leaf, with a ragged edge, after the Substack guide's single
 * "brush stroke on a canvas" alpha. RGB is a faint stroke tone, A the cut-out.
 */
function createLeafStrokeMask({ curve = 0.05 } = {}, size = 128) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size - 0.5;
      const v = (y + 0.5) / size - 0.5;
      // t runs base → tip along the stroke; the centre line bows sideways by `curve`.
      const t = (v + 0.46) / 0.92;
      const i = (y * size + x) * 4;
      let inside = false;
      let tone = 0;
      if (t > 0 && t < 1) {
        const mid = curve * Math.sin(Math.PI * t);
        // Widest a little below the middle, pointed tip, rounder base; ragged rim.
        const width = 0.24 * Math.sin(Math.PI * t ** 0.85) ** 0.75;
        const rag = 0.018 * Math.sin(t * 47 + 0.4) + 0.01 * Math.sin(t * 91 + 2.1);
        const d = Math.abs(u - mid);
        inside = d < width + rag;
        tone = 0.86 + 0.14 * (1 - d / Math.max(width, 1e-3));
      }
      data[i] = data[i + 1] = data[i + 2] = Math.max(0, Math.min(255, 255 * tone));
      data[i + 3] = inside ? 255 : 0;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Sun direction used by the cel ramp (shared with the vines; see celFoliage.js). */
export const TREE_SUN = FOLIAGE_SUN;

/**
 * Leaf-card material, after the Substack anime-foliage pipeline: camera-facing cards (Douges'
 * view-space corner offset), per-corner normals from the clump sphere (their normal transfer),
 * diffuse N·L run through a 3-tone colour ramp (their Shader to RGB → Color Ramp), multiplied
 * by AO and a darkening on the crown side away from the sun. No translucency. Not tone mapped.
 */
function createClumpMaterial(map, tones) {
  const material = labelWind(
    new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, ...toneUniforms(tones) },
      // `spin`: see SPIN_GLSL (vegetation/stylised.js draws these leaves as one shared card).
      vertexShader: /* glsl */ `
      ${SPIN_GLSL}
      attribute vec3 centre;
      attribute vec3 color;
      attribute float ao;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vTint;
      varying float vAo;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        mv.xy += corner;
        gl_Position = projectionMatrix * mv;
        // Per-corner normal: from the clump centre to this corner, blended with the crown normal.
        vec3 c = (modelViewMatrix * vec4(centre, 1.0)).xyz;
        vNormal = normalize(normalize(mv.xyz - c) * 0.75 + normalize(normalMatrix * normal) * 0.25);
        vUv = uv;
        vTint = color;
        vAo = ao;
      }`,
      fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 sunDir;
      ${CEL_RAMP_GLSL}
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vTint;
      varying float vAo;
      void main() {
        vec4 tex = texture2D(map, vUv);
        if (tex.a < 0.5) discard;
        vec3 L = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz);
        float shade = max(dot(normalize(vNormal), L), 0.0) * vAo;
        gl_FragColor = vec4(celRamp(shade) * vTint * tex.rgb, 1.0);
        #include <colorspace_fragment>
      }`,
      side: THREE.DoubleSide,
    }),
    'treeLeaf',
  );
  material.defaultAttributeValues = { ...material.defaultAttributeValues, spin: [1, 0] };
  material.userData.leafCards = true; // vegetation/stylised.js: these leaves can be drawn as one shared card
  return material;
}

/**
 * A leaf card's corner in the card shaders (this file's leaves, the ink's mask: style/toon.js).
 * Stored per corner, `corner` is the view-space offset itself; drawn as one shared card for every
 * leaf (vegetation/stylised.js leafInstances), it is the unit corner (uv - 0.5) and `spin` (per leaf:
 * its size times the cosine and sine of its turn) turns and sizes it. A mesh without `spin` reads (1, 0).
 * The macro names the attribute itself inside: the preprocessor does not expand it again.
 */
export const SPIN_GLSL = `attribute vec2 corner;
      attribute vec2 spin;
      #define corner (mat2(spin.x, spin.y, -spin.y, spin.x) * corner)`;

const radiiFor = (n, r0, r1) => Array.from({ length: n }, (_, i) => r0 + (r1 - r0) * (i / (n - 1)) ** 0.8);

/**
 * Grows the branch skeleton of a species: [{ level, points, radii, length, parent, t, wind }], where
 * `parent` is the index of the parent branch and `t` (0..1) where along it this one leaves, and
 * `wind` its branch data for the wind (windJoints).
 * The near and far levels of a plant both call this, so they grow the same limbs for a seed.
 * `rand` is a mulberry32 stream for the seed; it is left where the growth stopped.
 * The radii are the plain taper; `shapeBranches` adds the flares.
 */
export function growBranches(rand, species) {
  const L = species.levels;
  // ---- Level 0: the trunk, leaning a little in a seeded direction.
  const T = L[0];
  const leanAz = range(rand, 0, Math.PI * 2);
  const trunkDir = new THREE.Vector3(Math.cos(leanAz) * T.lean, 1, Math.sin(leanAz) * T.lean);
  const trunkLen = range(rand, ...T.length);
  const trunkPts = growBranch(rand, new THREE.Vector3(0, -0.05, 0), trunkDir, trunkLen, T);
  const queue = [
    {
      level: 0,
      points: trunkPts,
      radii: radiiFor(trunkPts.length, T.radius, T.tip),
      length: trunkLen,
      parent: -1,
      t: 0,
    },
  ];
  const branches = [];

  while (queue.length) {
    const job = queue.shift();
    const index = branches.length;
    branches.push(job);
    const spec = L[job.level + 1];
    if (!spec) continue;
    // Stratified heights; angular slots spread around the parent then shuffled.
    let heights = stratified(rand, spec.count, ...spec.emerge);
    const turn = range(rand, 0, Math.PI * 2);
    let azimuths = shuffled(
      rand,
      heights.map((_, i) => turn + (i / spec.count) * Math.PI * 2 + range(rand, -0.3, 0.3)),
    );
    if (spec.whorl) {
      // Whorls (optional): `whorl` children at each of count/whorl heights, evenly spaced round
      // the parent, each tier turned from the last (the kapok's tiers of horizontal branches).
      const tiers = Math.max(1, Math.round(spec.count / spec.whorl));
      const tierT = stratified(rand, tiers, ...spec.emerge);
      heights = [];
      azimuths = [];
      tierT.forEach((t) => {
        const spin = range(rand, 0, Math.PI * 2);
        for (let w = 0; w < spec.whorl; w++) {
          heights.push(t);
          azimuths.push(spin + (w / spec.whorl) * Math.PI * 2 + range(rand, -0.25, 0.25));
        }
      });
    }
    heights.forEach((t, i) => {
      const at = pointAndRadius(job.points, job.radii, t);
      perpendiculars(at.tangent);
      const az = azimuths[i];
      const ang = range(rand, ...spec.angle);
      const side = _n.clone().multiplyScalar(Math.cos(az)).addScaledVector(_b, Math.sin(az));
      const dir = at.tangent.clone().multiplyScalar(Math.cos(ang)).addScaledVector(side, Math.sin(ang));
      // Children near the top of their parent are shorter, which rounds the crown.
      const length = job.length * range(rand, ...spec.length) * (1 - spec.shorten * t);
      const r0 = Math.max(spec.tip * 1.5, at.radius * spec.radius);
      const points = growBranch(rand, at.point, dir, length, spec, at.tangent);
      queue.push({
        level: job.level + 1,
        points,
        radii: radiiFor(points.length, r0, spec.tip),
        length,
        parent: index,
        t,
      });
    });
  }
  if (species.pipe) pipeRadii(branches, species.pipe, T.radius);
  windJoints(branches);
  return branches;
}

/**
 * The wind's branch data (scene/wind/, after GPU Gems 3 ch. 6: a tree as two or three levels of
 * rigid branches, each turned about its own joint): on each branch `wind` = { limb, twig }, the
 * [x, y, z, length] of where the branch it swings with leaves its parent, and how long it is. The
 * limb is the main branch off the trunk (level 1) it is on; the twig the branch off that limb
 * (level 2), which carries the finer ones and their leaves. null: none (the trunk; a limb's twig).
 * Parents come before their children in `branches`.
 */
function windJoints(branches) {
  const joint = (b) => [b.points[0].x, b.points[0].y, b.points[0].z, b.length];
  for (const b of branches) {
    const up = b.parent >= 0 ? branches[b.parent].wind : null;
    b.wind = {
      limb: b.level === 1 ? joint(b) : (up?.limb ?? null),
      twig: b.level === 2 ? joint(b) : b.level > 2 ? (up?.twig ?? null) : null,
    };
  }
}

/**
 * Optional (species.pipe): replaces the plain taper with Leonardo's rule. At any point a branch's
 * cross-section is the sum of the cross-sections it still has to carry: its own tip plus every
 * child that leaves further up, so `r^e = tip^e + sum(child^e)` with e about 2.
 * See Eloy 2011, https://doi.org/10.1103/PhysRevLett.107.258101.
 * A branch therefore steps down from thick to medium to thin. It stays thick while most of its
 * children are still above, and ends about as thick as one of its children.
 * Children are later in `branches` than their parents, so one pass from the end works.
 * The whole tree is then scaled so the trunk keeps its designed base radius.
 *   pipe: { twig, end, hold, exponent, fade }
 *   twig: base radius of a branch with no children, in metres before scaling.
 *   end: tip radius as a fraction of twig. hold: how long a childless twig keeps its thickness.
 *   fade: how far below a fork, as a fraction of the parent, the child's share starts to fade.
 */
function pipeRadii(branches, P, trunkRadius) {
  const e = P.exponent ?? 2;
  const fade = P.fade ?? 0.12;
  const tipR = P.twig * (P.end ?? 0.45);
  const kids = branches.map(() => []);
  branches.forEach((b, i) => {
    if (b.parent >= 0) kids[b.parent].push(i);
  });
  const base = new Array(branches.length);
  for (let i = branches.length - 1; i >= 0; i--) {
    const b = branches[i];
    const n = b.points.length;
    if (!kids[i].length) {
      b.radii = Array.from(
        { length: n },
        (_, j) => P.twig * THREE.MathUtils.lerp(1, P.end ?? 0.45, (j / (n - 1)) ** (P.hold ?? 1.6)),
      );
    } else {
      b.radii = Array.from({ length: n }, (_, j) => {
        const u = j / (n - 1);
        // Above its last fork the branch carries on as one more stream about its children's size,
        // so it ends at medium thickness instead of a point.
        let a = Math.max(tipR ** e, kids[i].reduce((sum, k) => sum + base[k] ** e, 0) / kids[i].length);
        // Each child's share fades out smoothly just below the point where it leaves.
        for (const k of kids[i]) a += base[k] ** e * THREE.MathUtils.smoothstep(branches[k].t - u, -0.02, fade);
        return a ** (1 / e);
      });
    }
    base[i] = b.radii[0];
  }
  const s = trunkRadius / base[0];
  for (const b of branches) b.radii = b.radii.map((r) => r * s);
}

/** Inserts points (and linearly interpolated radii) so spacing is at most `step` up to `upTo` metres from the start. */
function densify(b, upTo, step) {
  const pts = [b.points[0]];
  const rad = [b.radii[0]];
  let along = 0;
  for (let i = 1; i < b.points.length; i++) {
    const a = b.points[i - 1];
    const seg = a.distanceTo(b.points[i]);
    if (along < upTo && seg > step) {
      const m = Math.ceil(Math.min(seg, upTo - along + step) / step);
      const parts = Math.min(m, Math.ceil(seg / step));
      for (let k = 1; k < parts; k++) {
        const f = k / parts;
        pts.push(a.clone().lerp(b.points[i], f));
        rad.push(THREE.MathUtils.lerp(b.radii[i - 1], b.radii[i], f));
      }
    }
    pts.push(b.points[i]);
    rad.push(b.radii[i]);
    along += seg;
  }
  b.points = pts;
  b.radii = rad;
}

/** Distance in metres from the start of a polyline to each of its points. */
function distances(points) {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + points[i].distanceTo(points[i - 1]));
  return out;
}

/**
 * Shapes the skeleton's radii after growth (in place), so joins read as grown, not glued:
 *   - collar: a parent swells a little where a child leaves it (wood thickens at a fork);
 *   - flare: a child is wider at its base, out to about its parent's radius, then narrows to
 *     its own taper, so it blends into the parent instead of meeting it at a hard seam;
 *   - root flare: the trunk widens towards the ground, with `lobes` low buttresses;
 *   - dome: a thick trunk top is rounded off above its last limbs instead of cut flat.
 * Extra rings are added only where a flare needs them. Per-level options (species levels):
 * `flare` (0..1, default 0.6 on levels ≥ 1 except the last), `collar` (default 0.35); trunk `base`:
 * { flare, height, lobes, lobe, sharp }. All the amounts are design choices.
 * `detail` (default 1): 0 skips the extra rings (the far levels).
 */
export function shapeBranches(branches, species, { detail = 1 } = {}) {
  const L = species.levels;
  const orig = branches.map((b) => ({ points: b.points, radii: b.radii.slice() }));
  // Collars on the parent, from the children's plain base radii (before any flare).
  branches.forEach((c) => {
    if (c.parent < 0) return;
    const P = branches[c.parent];
    const collar = L[c.level].collar ?? 0.35;
    if (!collar) return;
    const n = P.points.length;
    const width = Math.max(c.radii[0] * 2.5, P.length / (n - 1));
    for (let j = 0; j < n; j++) {
      const dist = (Math.abs(j / (n - 1) - c.t) * P.length) / width;
      P.radii[j] += c.radii[0] * collar * Math.exp(-dist * dist);
    }
  });
  // Cap the collars so many children at one height do not balloon the parent.
  branches.forEach((b, i) => {
    b.radii = b.radii.map((r, j) => Math.min(r, orig[i].radii[j] * 1.35));
  });
  // Each child's parent radius where it leaves, on the parent as it is now (before densify).
  const parentR = branches.map((b) =>
    b.parent < 0 ? 0 : pointAndRadius(branches[b.parent].points, branches[b.parent].radii, b.t).radius,
  );

  branches.forEach((b, bi) => {
    const spec = L[b.level];
    if (b.level === 0) {
      const B = spec.base;
      if (B) {
        if (detail) densify(b, B.height, B.height / (B.sharp ? 10 : 4));
        const d = distances(b.points);
        b.radii = b.radii.map((r, i) => r * (1 + B.flare * Math.exp(-d[i] / (B.height * 0.45))));
        b.baseLobes = { ...B, d };
      }
      if (spec.dome && b.radii.at(-1) > 0.05) {
        const n = b.points.length;
        const tip = b.points[n - 1];
        const tan = tip
          .clone()
          .sub(b.points[n - 2])
          .normalize();
        const r = b.radii[n - 1];
        for (const a of [0.45, 0.85, 1.25]) {
          b.points.push(tip.clone().addScaledVector(tan, r * Math.sin(a) * 0.7));
          b.radii.push(r * Math.max(0.12, Math.cos(a)));
        }
      }
      return;
    }
    const R = parentR[bi];
    // Default: flare every level but the twigs (too thin to see; they would cost the most rings).
    const flare = spec.flare ?? (b.level < L.length - 1 ? 0.6 : 0);
    if (!flare) return;
    const r0 = b.radii[0];
    if (detail) densify(b, R * 2.4, Math.max(R * 0.8, 0.01));
    const d = distances(b.points);
    const fall = Math.max(R, r0) * 0.8;
    b.radii = b.radii.map((r, i) => {
      const f = r * (1 + flare * Math.exp(-d[i] / fall));
      // The base ring sits on the parent's axis: keep it inside the parent.
      return i === 0 ? Math.min(f, Math.max(r0, R * 0.95)) : Math.min(f, Math.max(r, R * 1.05));
    });
  });
  return branches;
}

/**
 * The leaf clumps at the outer twig ends (close ones merge into the first), as createTree places
 * them: [{ centre, branch }], `branch` the twig it grows on.
 */
function clumpsOf(branches, species) {
  const F = species.foliage;
  const last = species.levels.length - 1;
  const clumps = [];
  for (const b of branches) {
    if (b.level !== last) continue;
    const n = b.points.length;
    const tip = b.points[n - 1];
    const dir = tip
      .clone()
      .sub(b.points[n - 2])
      .normalize();
    const c = tip.clone().addScaledVector(dir, F.radius * 0.3);
    if (clumps.every((o) => o.centre.distanceTo(c) > F.radius * F.merge)) clumps.push({ centre: c, branch: b });
  }
  return clumps;
}

/** Leaf-clump centres at the outer twig ends (close ones merge), as createTree places them. */
export function clumpCentres(branches, species) {
  return clumpsOf(branches, species).map((c) => c.centre);
}

/**
 * Writes the branches as tubes into `writer` with the species' bark colours; UVs scaled for its
 * bark pattern. `radial(level, branch)` overrides the sides per level (or per branch). Returns the triangle count.
 */
export function writeBranches(writer, branches, species, { radial } = {}) {
  const pattern = species.barkPattern ?? 'plates';
  let tris = 0;
  let trunkOnly = true; // the trunk (level 0) is grown first: its tubes lead the index (writer.trunkEnd)
  for (const b of branches) {
    if (b.level !== 0) trunkOnly = false;
    const spec = species.levels[b.level];
    const lobes = b.baseLobes;
    const shape =
      lobes && lobes.lobes
        ? (i, ang) => {
            // Buttress fins: `sharp` narrows each lobe into a plank (kapok); each fin its own size.
            const fin = Math.max(0, Math.cos(lobes.lobes * ang + 0.7)) ** (lobes.sharp ?? 2);
            const size = 0.65 + 0.35 * Math.sin(Math.round((lobes.lobes * ang + 0.7) / (2 * Math.PI)) * 2.4 + 1.3);
            // Height profile: plank fins run up the trunk and die out at `height`; round lobes fade fast.
            const h = lobes.d[i] / lobes.height;
            const rise = lobes.sharp ? Math.max(0, 1 - h) ** 2.2 : Math.exp(-h / 0.35);
            return 1 + lobes.lobe * rise * (fin * size - 0.3 / (lobes.sharp ?? 2));
          }
        : undefined;
    tris += addTube(writer, b.points, b.radii, {
      radial: radial ? radial(b.level, b) : spec.radial,
      colorAt: (v, u, t) => species.bark(v, u, t, b.level),
      closeStart: b.level === 0,
      uRepeat: barkRepeat(pattern, b.radii[Math.min(b.radii.length - 1, 2)]),
      shape: lobes && lobes.d.length === b.points.length ? shape : undefined,
      wind: b.wind,
    });
    if (trunkOnly) writer.trunkEnd = writer.indices.length;
  }
  return tris;
}

/**
 * `lite`: the same tree (the same seed, branches and crown) with fewer triangles, for the river's
 * reflection (scene/riverside/water.js), where the ripples blur it: no extra rings on the limbs,
 * a quarter of the sides round each limb (at least LITE.minSides), no twigs (the finest level,
 * inside the leaf clumps), and leaf cards LITE.card times bigger, so fewer cover the clumps as fully
 * (count = density·4πr²/card²). About half the full tree's triangles go into a third (2026-12-08).
 *
 * `detail` (0..1, default 1; `lite` is 0): the steps between the full tree (1) and the lite one (0),
 * for the Graphics panel's tree groups (vegetation/stylised.js setTrees): the sides round each limb
 * and the leaf cards' size go in a straight line between the two; the limbs lose their extra rings
 * below DETAIL_STEPS.rings, every other ring below DETAIL_STEPS.halfRings and their twigs below
 * DETAIL_STEPS.twigs (design choice, 2026-12-09). Below 0, down to -1, lower than the lite tree
 * (the user, 2026-12-09: "make the slider go lower"): the cards grow on to twice the lite's, a clump
 * keeps fewer of them (LOWEST.cards at -1), the limbs lose sides on to half the lite's, and below
 * DETAIL_STEPS.thinner they keep every third ring and lose the level under the twigs too.
 */
export const LITE = { sides: 0.25, minSides: 3, card: 2.2 };
/**
 * `branchPx` ({ perM, amount }, or null): the branches by their size on screen, for the Graphics
 * panel's Branch detail (vegetation/stylised.js setTrees); the leaves are not touched. `perM`: the
 * pixels a metre covers where the copy stands (BRANCH_PX.perMAt1m / distance), `amount` (0..1): 0
 * changes nothing, 1 the most. At `amount` 1 a limb thinner than BRANCH_PX.cut px is left out (with
 * what grows on it: the twigs, inside the leaf clumps), one thinner than BRANCH_PX.rings px keeps
 * every other ring, and each limb gets about one side per BRANCH_PX.side px round it (at least
 * LITE.minSides, at most its own); lower amounts scale the three. Design choices (2026-12-15).
 */
export const BRANCH_PX = { perMAt1m: 1060, cut: 2, rings: 6, side: 3 }; // perMAt1m: 1080 px over the window shot's 54° (stage/shots.js)
export const DETAIL_STEPS = { rings: 0.7, halfRings: 0.3, twigs: 0.4, thinner: -0.5 };
const LOWEST = { cards: 12, card: 2, sides: 0.5 }; // at detail -1, against the lite tree (LITE)
// The bigger cards of the lower details are pulled into their clump by `inset` times their size
// (at detail -1; in a straight line to none at full detail), so they stay inside its round and do
// not stand out past the crown like loose leaves (the user, 2026-12-16: "not making leaves float").
// `least`: the nearest a card comes to its clump's centre, of the clump's radius. In the view (not
// the river's `lite` copy) the cards grow less as the detail drops, to `card` times at detail 0
// and `lowest` times that at -1 (LITE.card and LOWEST.card in the river), so the low trees are not
// a few big blots (the user: "it looks too bulk on low poly"). Design choices. All of this only with
// createTree `low` (scene/index.js lowTrees: on when the back group goes to the river's copy or
// lower, Lightest and Low); at full detail none of it changes anything.
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
// The leaf shell at the most Leaf tightness (createTree `tight` 1), of the clump's radius: was 0.82-1. A design choice.
const SHELL_TIGHT = { lo: 0.66, hi: 0.88 };
const LOW_CARDS = { inset: 1, least: 0.25, card: 1.4, lowest: 1.3 };
/** The near (not lite) tree's card size at `detail` (-1..1) against full detail, as createTree grows it. */
export const cardGrowth = (detail) => {
  const t = Math.max(-1, Math.min(1, detail));
  return t >= 0 ? 1 + (LOW_CARDS.card - 1) * (1 - t) : LOW_CARDS.card * (1 + (LOW_CARDS.lowest - 1) * -t);
};
export function createTree({
  seed = 1,
  kind = 'birch',
  species: given = TREE_SPECIES[kind],
  lite = false,
  detail = lite ? 0 : 1,
  branchPx = null,
  low = false,
  tight = 0,
} = {}) {
  const t = Math.min(1, Math.max(-1, detail));
  const u = Math.max(0, -t); // how far below the lite tree
  const newCards = low && !lite; // the lower details' cards (LOW_CARDS), in the view only
  const liteCard = newCards ? LOW_CARDS.card : LITE.card;
  const lowestCard = newCards ? LOW_CARDS.lowest : LOWEST.card;
  const cardGrow = t >= 0 ? 1 + (liteCard - 1) * (1 - t) : liteCard * (1 + (lowestCard - 1) * u);
  const sides = t >= 0 ? LITE.sides + (1 - LITE.sides) * t : LITE.sides * (1 - (1 - LOWEST.sides) * u);
  const minCards = Math.round(24 - (24 - LOWEST.cards) * u);
  const inset = newCards ? (LOW_CARDS.inset * (1 - t)) / 2 : 0; // of a card's size, pulled in
  const species = t < 1 ? { ...given, foliage: { ...given.foliage, card: given.foliage.card * cardGrow } } : given;
  // One random stream: the branches, then the leaf cards.
  const rand = mulberry32(seed);
  const stems = createMeshWriter({ wind: true });
  const L = species.levels;
  const stats = { seed, kind, levels: L.map(() => 0), triangles: { stems: 0, leaves: 0 }, leaves: 0 };
  const branches = growBranches(rand, species);
  for (const b of branches) stats.levels[b.level]++;
  const clumps = clumpsOf(branches, species);
  const centres = clumps.map((c) => c.centre);
  shapeBranches(branches, species, { detail: t >= DETAIL_STEPS.rings ? 1 : 0 });
  // Low detail: every other ring along each limb above the trunk (the first and last kept), so the
  // limbs keep their path; the trunk keeps all of its rings (its buttress lobes follow them).
  if (t < DETAIL_STEPS.halfRings)
    for (const br of branches) {
      if (br.level === 0 || br.points.length <= 3) continue;
      const every = t < DETAIL_STEPS.thinner ? 3 : 2;
      const keep = (_, i, all) => i % every === 0 || i === all.length - 1;
      br.points = br.points.filter(keep);
      br.radii = br.radii.filter(keep);
    }
  const byLevel =
    t < 1
      ? (level) => Math.max(LITE.minSides, Math.round(species.levels[level].radial * sides))
      : (level) => species.levels[level].radial;
  const finest = species.levels.length - 1;
  const cut =
    t < DETAIL_STEPS.thinner && finest >= 3 ? finest - 1 : t < DETAIL_STEPS.twigs && finest >= 2 ? finest : Infinity;
  let kept = branches.filter((br) => br.level < cut);
  let radial = t < 1 ? byLevel : undefined;
  if (branchPx?.amount > 0) {
    // Branch detail: each limb by its width on screen (BRANCH_PX); the trunk is always drawn.
    const { perM, amount } = branchPx;
    const px = new Map(branches.map((br) => [br, 2 * Math.max(...br.radii) * perM]));
    const gone = new Set();
    branches.forEach((br, i) => {
      if (br.level > 0 && (gone.has(br.parent) || px.get(br) < BRANCH_PX.cut * amount)) gone.add(i);
    });
    kept = kept.filter((br) => !gone.has(branches.indexOf(br)));
    for (const br of kept) {
      if (br.level === 0 || br.points.length <= 3 || px.get(br) >= BRANCH_PX.rings * amount) continue;
      const keep = (_, i, all) => i % 2 === 0 || i === all.length - 1;
      br.points = br.points.filter(keep);
      br.radii = br.radii.filter(keep);
    }
    radial = (level, br) =>
      Math.min(byLevel(level), Math.max(LITE.minSides, Math.round((Math.PI * px.get(br)) / (BRANCH_PX.side * amount))));
  }
  stats.triangles.stems += writeBranches(stems, kept, species, { radial });

  // ---- Foliage, after the branches are final (method: research/CREDITS.md, "Stylised foliage").
  // A few large clumps sit at the ends of the outer twigs; close ones merge. Each clump is a
  // "bush" of camera-facing leaf cards, varied in size, with card count growing with its area.
  // The shader takes each corner's normal from the clump centre, so a clump shades as one ball.
  const F = species.foliage;
  const crown = new THREE.Box3().setFromPoints(centres);
  crown.expandByScalar(F.radius);
  const crownCentre = crown.getCenter(new THREE.Vector3());
  const half = crown.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const positions = [];
  const normals = [];
  const uvs = [];
  const corners = [];
  const centreAttr = [];
  const colors = [];
  const aos = [];
  const limbs = []; // the wind's branch data (windJoints): each card swings with its twig and limb
  const twigs = [];
  const indices = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const cn = new THREE.Vector3();
  const CORNERS = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ];
  let cards = 0;
  const NONE = [0, 0, 0, 0];
  for (const { centre: c, branch } of clumps) {
    const limb = branch.wind.limb ?? NONE;
    const twig = branch.wind.twig ?? NONE;
    // Scale randomness 0.2, as in the guide; leaves per clump follow its surface area.
    const scale = range(rand, 0.8, 1.2);
    const r = F.radius * scale;
    const count = Math.max(minCards, Math.round((F.density * 4 * Math.PI * r * r) / (F.card * F.card)));
    const hue = range(rand, 0.92, 1.06);
    // Crown position of this clump: deep clumps get AO; the side away from the sun is darker.
    cn.copy(c).sub(crownCentre).divide(half);
    const depth = Math.min(1, cn.length());
    const away = cn.lengthSq() > 1e-6 ? cn.normalize().dot(TREE_SUN) * 0.5 + 0.5 : 0.5;
    const clumpAo = 0.6 + 0.25 * depth + 0.15 * away;
    for (let k = 0; k < count; k++) {
      // Uniform direction, radius biased towards the shell.
      let zz = range(rand, -1, 1);
      let az = range(rand, 0, Math.PI * 2);
      // Below full detail the fewer, bigger cards spread evenly over the clump (a golden spiral, nudged
      // by the same random draws), so they leave no holes where random ones bunch (the user,
      // 2026-12-16: "there are hole in the trees make them closer up"). The draws stay the same.
      if (newCards && t < 1) {
        zz = Math.max(-1, Math.min(1, 1 - (2 * (k + 0.5)) / count + (zz / count) * 0.6));
        az = k * GOLDEN_ANGLE + az / count;
      }
      const sn = Math.sqrt(1 - zz * zz);
      n.set(sn * Math.cos(az), zz, sn * Math.sin(az));
      // Most leaves on the shell (a closed silhouette), a sparse fill inside so it never shows through.
      // `tight` (0..1, the Graphics panel's Leaf tightness; not the river's lite copy): the shell
      // pulled in towards SHELL_TIGHT, so the outer cards overlap and none stands off the crown
      // (the user, 2026-12-16: "the trees do look like abit floating ... put them a bit closer together").
      const pull = lite ? 0 : tight;
      const shellLo = 0.82 + (SHELL_TIGHT.lo - 0.82) * pull;
      const shellHi = 1 + (SHELL_TIGHT.hi - 1) * pull;
      const shell = rand() < 0.85 ? range(rand, shellLo, shellHi) : range(rand, 0.3, shellLo);
      const roll = range(rand, 0, Math.PI * 2);
      const cr = Math.cos(roll);
      const sr = Math.sin(roll);
      const size = F.card * range(rand, 0.8, 1.2);
      p.copy(c).addScaledVector(n, inset > 0 ? Math.max(r * LOW_CARDS.least, r * shell - size * inset) : r * shell);
      // Small per-leaf value jitter so neighbours differ (not in the guide; our addition).
      const tint = hue * range(rand, 0.93, 1.07);
      // AO: cards deep inside a clump are darker.
      const ao = clumpAo * (0.7 + 0.3 * shell);
      const base = positions.length / 3;
      for (const [u, v] of CORNERS) {
        positions.push(p.x, p.y, p.z);
        corners.push((u * cr - v * sr) * size, (u * sr + v * cr) * size);
        centreAttr.push(c.x, c.y, c.z);
        // Crown normal (blended in the shader with the per-corner clump normal).
        const q = p.clone().sub(crownCentre).divide(half).normalize();
        normals.push(q.x, q.y, q.z);
        uvs.push(u + 0.5, v + 0.5);
        colors.push(tint, tint, tint);
        aos.push(ao);
        limbs.push(...limb);
        twigs.push(...twig);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      cards++;
    }
  }

  // ---- Meshes: stems and leaf cards (two draw calls).
  const group = new THREE.Group();
  group.name = `${kind} tree`;
  const stemGeometry = stems.toGeometry();
  const stemMaterial = createBarkMaterial(species.barkPattern);
  const stemMesh = new THREE.Mesh(stemGeometry, stemMaterial);
  stemMesh.name = 'branches';
  group.add(stemMesh);

  const leafGeometry = new THREE.BufferGeometry();
  leafGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  leafGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  leafGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  leafGeometry.setAttribute('corner', new THREE.Float32BufferAttribute(corners, 2));
  leafGeometry.setAttribute('centre', new THREE.Float32BufferAttribute(centreAttr, 3));
  leafGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  leafGeometry.setAttribute('ao', new THREE.Float32BufferAttribute(aos, 1));
  leafGeometry.setAttribute('windLimb', new THREE.Float32BufferAttribute(limbs, 4));
  leafGeometry.setAttribute('windTwig', new THREE.Float32BufferAttribute(twigs, 4));
  leafGeometry.setIndex(indices);
  leafGeometry.computeBoundingSphere();
  leafGeometry.boundingSphere.radius += F.card * 1.7;
  const leafMask = createLeafStrokeMask(F.mask);
  const leafMaterial = createClumpMaterial(leafMask, F.tones);
  const leafMesh = new THREE.Mesh(leafGeometry, leafMaterial);
  leafMesh.name = 'leaves';
  group.add(leafMesh);
  const leaves = { length: cards };

  stats.leaves = leaves.length;
  stats.triangles.leaves = leafGeometry.index.count / 3;
  stats.clumps = centres.length;
  stats.triangles.total = stats.triangles.stems + stats.triangles.leaves;
  stats.bounds = new THREE.Box3()
    .setFromObject(group)
    .getSize(new THREE.Vector3())
    .toArray()
    .map((v) => +v.toFixed(2));

  return {
    group,
    stats,
    dispose() {
      stemGeometry.dispose();
      stemMaterial.dispose();
      leafGeometry.dispose();
      leafMaterial.dispose();
      leafMask.dispose();
    },
  };
}
