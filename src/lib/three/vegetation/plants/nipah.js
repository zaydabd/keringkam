// Nipah palm (Nypa fruticans), stylised, with two levels of detail.
//
// Sourced shape facts:
//   - Stemless: "The trunk or stem of the nipa palm is under the mud. Only the leaves project
//     upwards"; leaves up to 9 m; "long, feathery leaves".
//     https://en.wikipedia.org/wiki/Nypa_fruticans
//   - "clumping stemless palm with rhizomes"; leaves "large, erect ... about 4–10 m long, slightly
//     recurved, pinnate with up to 100 lanceolate leaflets arranged regularly on each side of the
//     rachis"; leaflets "60–130 by 5–8 cm, pointed, shiny green on the upper surface".
//     https://www.nparks.gov.sg/florafaunaweb/flora/2/6/2658
//
// Guesses (stylised choices, not sourced): fronds per clump (7–10), lengths used (5–8 m),
// lean and bend of each frond, bare petiole share (22%), 46 leaflets per side (fewer than the
// source's up-to-100, to keep the triangle count down), leaflet angle and droop, leaflets shorter
// at both ends of the rachis, leaflet width drawn about three times the real 5–8 cm (toon look), rachis radius, all colours, and the far level's crossed strips.
//
// near: rachis tubes (one draw call) + real leaflet strips with a midrib fold, cel shaded (one).
// far:  thin rachis tubes (one) + per frond a folded strip in the leaflet plane and a narrow
//       crossed strip (one), same material and colours.

import * as THREE from 'three';
import { addTube, createMeshWriter } from '../tube.js';
import { UP } from '../grow.js';
import { FOLIAGE_SUN, toneUniforms } from '../celFoliage.js';
import { mulberry32, range } from '../../../utils/rng.js';
import { HASH3_GLSL } from '../../../utils/noise.js';

import { labelWind } from '../../windLabel.js';
const NIPAH = {
  fronds: [7, 10], // (guess)
  length: [5, 8], // m; source gives 4–10 m
  lean: [0.18, 0.75], // rad from vertical at the base (guess)
  bend: [0.5, 1.0], // rad of recurve over the length; source says "slightly recurved" (guess amount)
  petiole: 0.22, // bare share of the rachis (guess)
  sections: 18,
  radius: [0.09, 0.012], // rachis base → tip, m (guess)
  leaflets: 30, // per side, fewer and chunkier for the toon look (guess; source: up to 100)
  leafletLength: [0.6, 1.3], // m (source)
  leafletWidth: 0.2, // m, drawn ~3× the real 5–8 cm for a bold toon shape (guess)
  leafletAngle: [0.75, 0.95], // rad between leaflet and rachis tip direction (guess)
  droop: [0.15, 0.45], // rad down out of the frond plane (guess)
  tones: ['#1c5552', '#3fa33f', '#d2f065'], // toon ramp: teal shadow → green → warm light (guess)
  rachis: ['#6b5a2a', '#8fa23c'], // base → tip (guess)
  outline: '#12302e', // painted leaflet outline (guess)
};

/**
 * Cel material for plain (non-instanced) leaf geometry. Techniques taken from the stylised-foliage
 * guides (re-written here, no code copied):
 *  - soft group normals: each leaf vertex's normal is blended with `proxyNormal`, a smooth normal
 *    of the frond it belongs to, so a frond shades as one arched volume (the "normals outward from
 *    the leaf group" method: https://80.lv/articles/stylized-nature-vegetation-animation-shaders
 *    and https://superhivemarket.com/products/foliage-prep);
 *  - AO times blocky noise, so the ramp's bands break into painterly patches
 *    (https://80.lv/articles/breakdown-making-3d-landscape-look-like-painting);
 *  - a painted leaflet in place of a texture: lighter midrib, darker edges and base
 *    (exaggerated veins + colour variation, after
 *    https://cfringerwtcc.itch.io/hexbreaker/devlog/544906/hexbreaker-how-to-create-foliage).
 * Toon look: hard steps between the 3 tones (no soft blend), as in craftzdog's Ghibli shader's
 * thresholded N·L bands (https://github.com/craftzdog/ghibli-style-shader); a dark outline painted
 * along each leaflet edge (in the shader, so no extra draw call); light noise only.
 * All amounts are design choices (guess).
 * uv.x: -1..1 across a leaflet (0 = midrib); uv.y: 0 base .. 1 tip.
 */
function createNipahMaterial(tones, outline, proxyWeight = 0.75) {
  return labelWind(
    new THREE.ShaderMaterial({
      uniforms: {
        ...toneUniforms(tones),
        proxyWeight: { value: proxyWeight },
        outline: { value: new THREE.Color(outline) },
      },
      vertexColors: true,
      vertexShader: /* glsl */ `
      attribute vec3 proxyNormal;
      attribute float ao;
      uniform float proxyWeight;
      varying vec3 vNormal;
      varying vec3 vTint;
      varying vec3 vWorld;
      varying vec2 vUv;
      varying float vAo;
      void main() {
        vec3 n = normalize(mix(normalize(normal), proxyNormal, proxyWeight));
        vNormal = normalize(normalMatrix * n);
        vTint = color;
        vAo = ao;
        vUv = uv;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
      fragmentShader: /* glsl */ `
      uniform vec3 sunDir;
      uniform vec3 tone0;
      uniform vec3 tone1;
      uniform vec3 tone2;
      uniform vec3 outline;
      // Hard toon steps (thresholds are design choices).
      vec3 toonRamp(float shade) {
        float w = 0.008;
        vec3 col = mix(tone0, tone1, smoothstep(0.2 - w, 0.2 + w, shade));
        return mix(col, tone2, smoothstep(0.58 - w, 0.58 + w, shade));
      }
      varying vec3 vNormal;
      varying vec3 vTint;
      varying vec3 vWorld;
      varying vec2 vUv;
      varying float vAo;
      ${HASH3_GLSL}
      // Blocky value noise: a few soft cells per frond.
      float blocky(vec3 p) {
        vec3 i = floor(p);
        vec3 f = smoothstep(0.0, 1.0, fract(p));
        float a = mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y);
        float b = mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y);
        return mix(a, b, f.z);
      }
      void main() {
        vec3 L = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz);
        float noise = blocky(vWorld * 1.4);
        float shade = max(dot(normalize(vNormal), L), 0.0) * vAo * (0.92 + 0.16 * noise);
        // Painted leaflet: flat colour, a light midrib stripe, a darker base, a hard dark outline.
        float across = abs(vUv.x);
        float aa = fwidth(across) * 1.2;
        vec3 col = toonRamp(shade) * vTint;
        col *= mix(0.86, 1.0, step(0.25, vUv.y));                        // base band
        col = mix(col, col * 1.22, 1.0 - smoothstep(0.1 - aa, 0.1 + aa, across)); // midrib
        col = mix(col, outline, smoothstep(0.66 - aa, 0.66 + aa, across)); // outline
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
      side: THREE.DoubleSide,
    }),
    'palmLeaf',
  );
}

const _po = new THREE.Vector3();

/**
 * Leaf writer: positions, normals, uvs, proxy normals, colours, ao, indices.
 * `group` = {n, s, lateral}: the frond's upper-surface normal, its side axis, and where the vertex
 * sits across the frond (-1..1). The proxy normal arches over the frond like half a tube, and leans
 * a little away from the clump's centre, so each frond is a soft volume within the clump.
 */
function createLeafWriter(crownCentre) {
  // `limb`: the wind's branch data of the frond being written (scene/wind/), set per frond.
  const w = {
    positions: [],
    normals: [],
    uvs: [],
    proxy: [],
    colors: [],
    ao: [],
    limbs: [],
    indices: [],
    limb: [0, 0, 0, 0],
  };
  const _p = new THREE.Vector3();
  w.count = () => w.positions.length / 3;
  w.vertex = (p, n, tint, ao, uv, group) => {
    w.positions.push(p.x, p.y, p.z);
    w.normals.push(n.x, n.y, n.z);
    w.uvs.push(uv[0], uv[1]);
    _po.subVectors(p, crownCentre);
    _po.y = Math.max(_po.y, 0) + 1.2;
    _po.normalize();
    const x = THREE.MathUtils.clamp(group.lateral, -1, 1);
    _p.copy(group.n)
      .multiplyScalar(Math.sqrt(1 - 0.75 * x * x))
      .addScaledVector(group.s, x * 1.1)
      .addScaledVector(_po, 0.9)
      .addScaledVector(UP, 0.35)
      .normalize();
    w.proxy.push(_p.x, _p.y, _p.z);
    w.colors.push(tint.r, tint.g, tint.b);
    const away = _po.dot(FOLIAGE_SUN) * 0.5 + 0.5;
    w.ao.push(ao * (0.85 + 0.15 * away));
    w.limbs.push(...w.limb);
  };
  w.toGeometry = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(w.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(w.normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(w.uvs, 2));
    g.setAttribute('proxyNormal', new THREE.Float32BufferAttribute(w.proxy, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(w.colors, 3));
    g.setAttribute('ao', new THREE.Float32BufferAttribute(w.ao, 1));
    g.setAttribute('windLimb', new THREE.Float32BufferAttribute(w.limbs, 4));
    g.setIndex(w.indices);
    g.computeBoundingSphere();
    return g;
  };
  return w;
}

/** One frond's rachis: a curve that leans out and recurves downward. Frames per point. */
function growFrond(rand, S, index, count) {
  const az = ((index + range(rand, -0.3, 0.3)) / count) * Math.PI * 2;
  const out = new THREE.Vector3(Math.sin(az), 0, Math.cos(az));
  const lean = range(rand, ...S.lean);
  const bend = range(rand, ...S.bend) * (0.6 + lean); // outer fronds arch more (guess)
  const length = range(rand, ...S.length) * (1 - 0.25 * lean);
  const base = out.clone().multiplyScalar(range(rand, 0.05, 0.35));
  const side = new THREE.Vector3().crossVectors(UP, out).normalize();
  const twist = range(rand, -0.25, 0.25); // roll of the leaflet plane (guess)

  const points = [];
  const tangents = [];
  const p = base.clone();
  const step = length / S.sections;
  for (let i = 0; i <= S.sections; i++) {
    const u = i / S.sections;
    const a = lean + bend * u * u; // angle from vertical grows along the frond
    const t = UP.clone().multiplyScalar(Math.cos(a)).addScaledVector(out, Math.sin(a));
    points.push(p.clone());
    tangents.push(t);
    p.addScaledVector(t, step);
  }
  // Frames: side stays horizontal (the leaflet plane is the frond's own plane, rolled a little).
  const frames = tangents.map((t) => {
    const s = side.clone().applyAxisAngle(t, twist);
    const n = new THREE.Vector3().crossVectors(s, t).normalize(); // frond "up" (upper surface)
    return { t, s, n };
  });
  // The wind's branch data: the frond swings about its base as one limb (scene/wind/).
  return { points, frames, length, limb: [base.x, base.y, base.z, length] };
}

/** Point and frame at fraction u along a frond (linear between samples). */
function sampleFrond(f, u) {
  const x = u * (f.points.length - 1);
  const i = Math.min(Math.floor(x), f.points.length - 2);
  const k = x - i;
  const p = f.points[i].clone().lerp(f.points[i + 1], k);
  const a = f.frames[i];
  const b = f.frames[i + 1];
  const t = a.t.clone().lerp(b.t, k).normalize();
  const s = a.s.clone().lerp(b.s, k).normalize();
  const n = new THREE.Vector3().crossVectors(s, t).normalize();
  return { p, t, s, n };
}

/** Leaflet length at fraction q (0 first leaflet .. 1 tip): short at both ends (guess). */
function leafletLength(S, q) {
  const [lo, hi] = S.leafletLength;
  const bell = Math.sin(Math.PI * (0.12 + 0.82 * q));
  return lo * 0.5 + (hi - lo * 0.5) * bell;
}

function addRachis(stems, f, S, radial, sections) {
  const n = f.points.length - 1;
  const pts = [];
  const radii = [];
  for (let i = 0; i <= sections; i++) {
    const u = i / sections;
    pts.push(sampleFrond(f, u).p);
    radii.push(THREE.MathUtils.lerp(S.radius[0], S.radius[1], Math.pow(u, 0.7)));
  }
  const c0 = new THREE.Color(S.rachis[0]);
  const c1 = new THREE.Color(S.rachis[1]);
  const col = new THREE.Color();
  return n
    ? addTube(stems, pts, radii, {
        radial,
        colorAt: (v, k, t) => col.copy(c0).lerp(c1, Math.min(1, t * 1.6)),
        wind: { limb: f.limb, twig: null },
      })
    : 0;
}

export function createNipah({ seed = 1, lod = 'near', species = NIPAH } = {}) {
  const S = species;
  const rand = mulberry32(seed);
  const far = lod === 'far';
  const count = Math.floor(range(rand, S.fronds[0], S.fronds[1] + 0.999));
  const fronds = [];
  for (let i = 0; i < count; i++) fronds.push(growFrond(rand, S, i, count));
  const height = Math.max(...fronds.flatMap((f) => f.points.map((p) => p.y)));
  const crownCentre = new THREE.Vector3(0, height * 0.35, 0);

  const stems = createMeshWriter({ wind: true });
  const leaves = createLeafWriter(crownCentre);
  const stats = { seed, lod, fronds: count, triangles: { stems: 0, leaves: 0 }, leaves: 0 };
  const tint = new THREE.Color();
  const _a = new THREE.Vector3();
  const _b = new THREE.Vector3();
  const _d = new THREE.Vector3();
  const _w = new THREE.Vector3();
  const _nrm = new THREE.Vector3();

  for (const f of fronds) {
    // Per-frond tint: a few older fronds are yellower (guess).
    const old = rand() < 0.2;
    const frondTint = new THREE.Color(old ? '#e2e09a' : '#ffffff').multiplyScalar(range(rand, 0.9, 1.05));
    stats.triangles.stems += addRachis(stems, f, S, far ? 3 : 6, far ? 6 : S.sections);
    leaves.limb = f.limb;
    const droop = range(rand, ...S.droop);

    if (!far) {
      // ---- Leaflets: lanceolate strips with a midrib fold, both sides of the rachis.
      for (let side = -1; side <= 1; side += 2) {
        for (let j = 0; j < S.leaflets; j++) {
          const q = (j + 0.5 + range(rand, -0.25, 0.25)) / S.leaflets;
          const u = S.petiole + (1 - S.petiole) * q;
          const { p, t, s, n } = sampleFrond(f, u);
          const len = leafletLength(S, q) * range(rand, 0.9, 1.1);
          const ang = range(rand, ...S.leafletAngle) * (1 - 0.35 * q); // tip leaflets point forward
          const dr = droop * range(rand, 0.7, 1.3);
          // Leaflet direction: forward along the rachis, out to the side, tipped down.
          const dir0 = _d
            .copy(t)
            .multiplyScalar(Math.cos(ang))
            .addScaledVector(s, side * Math.sin(ang))
            .normalize();
          const width = S.leafletWidth * range(rand, 0.85, 1.1);
          tint.copy(frondTint).multiplyScalar(range(rand, 0.92, 1.06));
          const segs = 4;
          const base = leaves.count();
          for (let k = 0; k <= segs; k++) {
            const v = k / segs;
            // Droop grows along the leaflet, so it arches down.
            const down = dr * (0.4 + 1.2 * v);
            const dir = _a.copy(dir0).multiplyScalar(Math.cos(down)).addScaledVector(n, -Math.sin(down)).normalize();
            const centre = p
              .clone()
              .addScaledVector(dir0, len * v * 0.35)
              .addScaledVector(dir, len * v * 0.65);
            _w.crossVectors(dir, n).normalize(); // across the leaflet, in its plane
            _nrm.crossVectors(_w, dir).normalize();
            if (_nrm.dot(n) < 0) _nrm.negate();
            // Lanceolate width: widest near the base third, a point at the tip.
            const half = (width / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.08)), 0.8) * (1 - v * 0.6);
            const ao = 0.75 + 0.25 * v;
            const fold = half * 0.5; // midrib ridge (V fold)
            const g = { n, s, lateral: side * v };
            leaves.vertex(_b.copy(centre).addScaledVector(_w, -half), _nrm, tint, ao, [-1, v], g);
            leaves.vertex(_b.copy(centre).addScaledVector(_nrm, fold), _nrm, tint, ao, [0, v], g);
            leaves.vertex(_b.copy(centre).addScaledVector(_w, half), _nrm, tint, ao, [1, v], g);
          }
          for (let k = 0; k < segs; k++) {
            const a = base + k * 3;
            const b = a + 3;
            leaves.indices.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
          }
          stats.triangles.leaves += segs * 4;
          stats.leaves++;
        }
      }
    } else {
      // ---- Far: a folded strip in the leaflet plane (wings droop like the leaflets) and a
      // narrow crossed strip, along the leafy part of the rachis.
      const segs = 12;
      const base = leaves.count();
      tint.copy(frondTint).multiplyScalar(0.88);
      for (let k = 0; k <= segs; k++) {
        const q = k / segs;
        const u = S.petiole + (1 - S.petiole) * q;
        const { p, t, s, n } = sampleFrond(f, u);
        const ang = 0.85 * (1 - 0.35 * q);
        // Sawtooth edge: alternate long and short so the strip reads as separate leaflets.
        const reach = leafletLength(S, q) * Math.sin(ang) * (k === segs ? 0.15 : k % 2 ? 0.95 : 0.45);
        const down = droop * 1.0;
        const ao = 0.8;
        for (let side = -1; side <= 1; side += 2) {
          const edge = p
            .clone()
            .addScaledVector(t, leafletLength(S, q) * Math.cos(ang) * 0.5)
            .addScaledVector(s, side * reach * Math.cos(down))
            .addScaledVector(n, -reach * Math.sin(down));
          // uv: the strip's edge is the leaflet tips, the rachis their bases.
          if (side < 0) leaves.vertex(edge, n, tint, ao, [-1, 1], { n, s, lateral: -1 });
          else {
            leaves.vertex(p, n, tint, ao, [0, 0.4], { n, s, lateral: 0 });
            leaves.vertex(edge, n, tint, ao, [1, 1], { n, s, lateral: 1 });
          }
        }
        // Crossed strip: below the rachis, as the drooping leaflets seen edge on.
        leaves.vertex(p, s, tint, ao * 0.9, [0, 0.4], { n, s, lateral: 0.6 });
        leaves.vertex(p.clone().addScaledVector(n, -leafletLength(S, q) * 0.4), s, tint, ao * 0.9, [1, 1], {
          n,
          s,
          lateral: 1,
        });
      }
      for (let k = 0; k < segs; k++) {
        const a = base + k * 5;
        const b = a + 5;
        leaves.indices.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
        leaves.indices.push(a + 3, b + 3, a + 4, a + 4, b + 3, b + 4);
      }
      stats.triangles.leaves += segs * 6;
      stats.leaves += 2;
    }
  }

  const group = new THREE.Group();
  group.name = `nipah ${lod}`;
  const stemGeometry = stems.toGeometry();
  const stemMaterial = labelWind(new THREE.MeshToonMaterial({ vertexColors: true }), 'palm');
  const stemMesh = new THREE.Mesh(stemGeometry, stemMaterial);
  stemMesh.name = 'rachis';
  group.add(stemMesh);
  const leafGeometry = leaves.toGeometry();
  const leafMaterial = createNipahMaterial(S.tones, S.outline);
  const leafMesh = new THREE.Mesh(leafGeometry, leafMaterial);
  leafMesh.name = far ? 'frond strips' : 'leaflets';
  group.add(leafMesh);

  stats.triangles.total = stats.triangles.stems + stats.triangles.leaves;
  stats.drawCalls = 2;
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
    },
  };
}

export const plant = {
  id: 'nipah',
  label: 'Nipah palm',
  create: ({ seed, lod }) => createNipah({ seed, lod }),
  switchAt: 30, // m (guess; tune in the scene)
  target: [0, 3.2, 0],
  distance: 18,
  background: '#1d2a33',
};
