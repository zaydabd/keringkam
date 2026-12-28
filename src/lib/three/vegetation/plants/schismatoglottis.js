// Schismatoglottis 'Sarawak' in a glazed pot. Original procedural design: geometry and
// textures are generated here; nothing is copied from any model or image. The user's reference
// photo was looked at for proportions only.
//
// Sourced facts (few exist for this cultivar):
//   - "The paddle-like leaves show a mottled silver throughout"; "The silver variegation sits
//     atop a very distinct silvery green leaf that grows in a compact fashion"; sold in a 4" pot.
//     https://thegardenerschoice.net/products/schismatoglottis-sarawak
//     https://www.greenthumb.com/?p=144392
//   - Genus: "similar in appearance and growth habit to those of the genus Homalomena".
//     https://en.wikipedia.org/wiki/Schismatoglottis
//
// From the reference photo (estimates, not measurements): a low mound of ~15–25 leaves from the
// soil centre; ovate blades with a short point, roughly 10–16 cm long; thick, pale green,
// arching petioles; satin shine; a dark glazed pot with a painted band.
//
// Stylisation (method only; the guides are for trees and foliage, so only parts apply):
//   - Anime foliage pipeline: normals pulled towards one crown volume so light and shadow fall
//     in big grouped shapes, then the shared 3-tone cel ramp (celFoliage.js). Its clumps of
//     leaf cards do not apply: here each leaf keeps its own curved geometry.
//     https://trungduyng.substack.com/p/tutorial-blender-anime-foliage-pipeline
//   - Sven Mrđen, foliage study: leaves that are not flat, darker "near the stem and along the
//     middle", brightness "right at the border", small per-leaf hue shifts.
//     https://www.exp-points.com/sven-mren-foliage-study
//   - Muted colours work better in stylised foliage.
//     https://80.lv/articles/setting-up-trees-bushes-and-flowers-for-a-stylized-3d-environment
//   Our additions: ink outlines (an inverted hull drawn in the same call as each mesh); crisp,
//   flat texture shapes instead of photo-like noise; a punchier palette; cool shadow and warm
//   light tones; a crisp rim light and glint; slightly chunkier leaves and petioles.
//
// Guesses: 2–3 crowns; petiole length and angles; blade fold, curl, arch, twist and thickness;
// the mottling pattern; underside colour; pot size (15 cm) and its ribs; soil and specks; all
// colours (the slate pot is a stylised choice; the photo's pot is black); switchAt.
// Units: metres. Two draw calls per level: pot + soil + petioles (one textured mesh), leaves;
// each mesh carries its own outline copy.

import * as THREE from 'three';
import { mulberry32, range } from '../../../utils/rng.js';
import { addTube, createMeshWriter } from '../tube.js';
import { UP } from '../grow.js';
import {
  fbm,
  hash2,
  sstep,
  mix3,
  hex,
  paintColour,
  paintTextures,
  arcShares,
  toRegion,
  leafMatrix,
  addPotAndSoil,
} from './pottedKit.js';
import { CEL_RAMP_GLSL, toneUniforms } from '../celFoliage.js';

import { labelWind } from '../../windLabel.js';
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const LEAF = { length: [0.13, 0.18], width: 0.7, thick: 0.03 };
const VARIANTS = 4; // mottling patterns in the leaf texture

// Glazed pot profile (radius, height): base, foot, a full belly drawn in to a neck, rolled rim, inside to soil.
const POT_PROFILE = [
  [0.0, 0.006],
  [0.044, 0.006],
  [0.047, 0.0],
  [0.054, 0.0],
  [0.056, 0.008],
  [0.068, 0.028],
  [0.0765, 0.056],
  [0.0785, 0.082],
  [0.0745, 0.106],
  [0.0705, 0.116],
  [0.0755, 0.122],
  [0.08, 0.127],
  [0.081, 0.133],
  [0.078, 0.138],
  [0.073, 0.137],
  [0.0715, 0.13],
  [0.0715, 0.12],
];
const SOIL_Y = 0.12;
const SOIL_R = 0.0715;

// ---------------------------------------------------------------- noise and texture painting

// Leaf texture: VARIANTS upper sides side by side, then one underside. Each slot: u across the
// blade (s = −1..1), v along it. Stylised, graphic shapes with crisp edges: a few big silver
// panels between green vein lines, one or two green patches, a dark margin band, a pale midrib.
const GREEN_DARK = hex('#185437');
const GREEN = hex('#2a7448');
const SILVER = hex('#a9c7b6');
const SILVER_LIGHT = hex('#c6dccd');
const MIDRIB = hex('#cde5a0');
const EDGE_LIGHT = hex('#57a467');
const UNDER = hex('#a6cc97');
const SLOT = 1 / (VARIANTS + 1);

function leafPaint(u, v) {
  const slot = Math.min(VARIANTS, Math.floor(u / SLOT));
  const s = ((u - slot * SLOT) / SLOT) * 2 - 1;
  const t = v;
  const as = Math.abs(s);
  const mw = 0.03 * (1 - 0.6 * t) + 0.014;
  const mid = 1 - sstep(mw * 0.85, mw, as);
  const seed = slot * 31 + 3;
  // Lateral veins arch out and up towards the tip (guess); q is constant along one vein.
  const q = (t - 0.3 * as ** 1.2) * 5 + (fbm(s * 1.2 + seed, t * 1.6, 50) - 0.5) * 0.7;
  const f = q - Math.floor(q);
  if (slot === VARIANTS) {
    const vein = (1 - sstep(0.04, 0.06, Math.min(f, 1 - f))) * sstep(mw, mw + 0.03, as);
    return mix3(UNDER, hex('#cfe3bb'), Math.max(mid, vein * 0.5));
  }
  // Big silver panels with crisp, slightly wavy edges (a stylised take on the photo's mottling).
  const wob = fbm(s * 3 + seed, t * 5, seed) - 0.5;
  let silver = sstep(0.085, 0.1, Math.min(f, 1 - f) + wob * 0.08);
  silver *= sstep(0.36, 0.38, fbm(s * 2 + 7 + seed, t * 3.2, seed + 1)); // one or two green patches
  silver *=
    (1 - sstep(0.7, 0.72, as + wob * 0.05)) * (1 - mid) * sstep(0.1, 0.12, t) * (1 - sstep(0.86, 0.88, t + wob * 0.05));
  let col = mix3(GREEN, GREEN_DARK, sstep(0.82, 0.84, as));
  col = mix3(col, mix3(SILVER, SILVER_LIGHT, sstep(0.45, 0.47, t + wob * 0.2)), silver);
  col = mix3(col, MIDRIB, mid);
  col = mix3(col, EDGE_LIGHT, sstep(0.955, 0.965, as)); // bright painted rim
  // Painted value: two flat steps, darker by the petiole (Mrđen), lighter in the upper half.
  return col.map((c) => c * (sstep(0.14, 0.16, t) * 0.25 + 0.75) * (1 + 0.08 * sstep(0.55, 0.57, t)));
}

// Atlas for the pot mesh. Regions (u, v): pot [0, .5]×[.25, 1], soil [0, .5]×[0, .25],
// petiole [.5, .875]×[0, 1], plain white [.875, 1]×[0, 1].
const ATLAS = { pot: [0, 0.25, 0.5, 1], soil: [0, 0, 0.5, 0.25], petiole: [0.5, 0, 0.875, 1], white: [0.875, 0, 1, 1] };
const GLAZE = hex('#45474b'); // neutral charcoal (was slate blue)
const SLIP = hex('#d8c9a2');
const SOIL = hex('#5a4231');

const potArc = arcShares(POT_PROFILE);
const POT = {
  profile: POT_PROFILE,
  arc: potArc,
  soilY: SOIL_Y,
  soilR: SOIL_R,
  dome: 0.006,
  potRegion: ATLAS.pot,
  soilRegion: ATLAS.soil,
}; // dome: m the soil rises in the middle (guess)
const WALL = [potArc[4], potArc[9]];
const RIM = [potArc[10], potArc[13]];
const INSIDE = potArc[15];

function atlasPaint(u, v) {
  if (u < 0.5 && v >= 0.25) {
    const pv = (v - 0.25) / 0.75;
    // Dark glaze, lighter towards the rim, with a pale rim edge.
    let col = GLAZE.map((c) => c * (0.7 + 0.45 * sstep(WALL[0], WALL[1], pv)));
    if (pv > RIM[0] && pv < RIM[1]) col = mix3(col, SLIP, 0.6);
    // A band painted round the belly in cream slip: dark lozenges between two lines.
    const wallT = (pv - WALL[0]) / (WALL[1] - WALL[0]);
    const band = Math.abs(wallT - 0.6) / 0.15;
    if (band < 1) {
      const across = Math.abs(((u * 2 * 14) % 1) - 0.5) * 2;
      const lozenge = across + band * 1.15;
      if (band > 0.8 || (lozenge > 0.95 ? lozenge > 1.12 : lozenge < 0.4)) col = mix3(col, SLIP, 0.85);
    }
    if (pv > INSIDE) col = col.map((c) => c * 0.55);
    return col;
  }
  if (u < 0.5) {
    // Soil with a few big perlite dots (guess).
    const x = (u / 0.5) * 2 - 1;
    const y = (v / 0.25) * 2 - 1;
    const cx = Math.floor(x * 16);
    const cy = Math.floor(y * 16);
    const r = Math.hypot(x * 16 - cx - 0.5, y * 16 - cy - 0.5);
    const dot = hash2(cx, cy, 9) > 0.78 ? 1 - sstep(0.22, 0.32, r) : 0;
    const clump = fbm(x * 5, y * 5, 8);
    return mix3(
      SOIL.map((c) => c * (0.75 + 0.4 * clump)),
      hex('#ece8dd'),
      dot,
    );
  }
  if (u < 0.875) {
    // Petiole: paler at the base, mid green towards the blade.
    const pu = (u - 0.5) / 0.375;
    const stripe = 1 - sstep(0.06, 0.09, Math.abs(pu - 0.25));
    return mix3(mix3(hex('#a9c486'), hex('#6f9a52'), sstep(0.0, 0.8, v)), hex('#d2e4b4'), stripe * 0.6);
  }
  return [1, 1, 1];
}

/**
 * Stylised cel material for a merged mesh (map × vertex colour): normals pulled towards the
 * crown volume, the shared 3-tone ramp (celFoliage.js) used as a light multiplier with a cool
 * shadow tone, AO deep in the crown, a crisp rim light and a small highlight band.
 */
function createCelMaterial({
  map,
  tones,
  crown = null,
  crownPull = 0,
  rim = 0.25,
  spec = [0.93, 0.96, 0.15],
  backLift = 1.1,
  outlineWidth = 0,
  outlineColor = '#000000',
}) {
  const centre = crown ? crown.getCenter(new THREE.Vector3()) : new THREE.Vector3();
  const half = crown ? crown.getSize(new THREE.Vector3()).multiplyScalar(0.5) : new THREE.Vector3(1, 1, 1);
  return labelWind(
    new THREE.ShaderMaterial({
      uniforms: {
        ...toneUniforms(tones),
        map: { value: map },
        crownCentre: { value: centre },
        crownHalf: { value: half },
        crownPull: { value: crownPull },
        rimStrength: { value: rim },
        spec: { value: new THREE.Vector3(...spec) },
        backLift: { value: backLift },
        outlineWidth: { value: outlineWidth },
        outlineColor: { value: new THREE.Color(outlineColor) },
      },
      vertexColors: true,
      vertexShader: /* glsl */ `
      attribute float outline;
      uniform vec3 crownCentre;
      uniform vec3 crownHalf;
      uniform float outlineWidth;
      varying float vOutline;
      varying vec2 vUv;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vCrown;
      varying vec3 vView;
      varying float vDepth;
      void main() {
        // Outline copy: pushed out along the normal (inverted-hull outline).
        vec4 world = modelMatrix * vec4(position + normal * outline * outlineWidth, 1.0);
        vOutline = outline;
        vec4 mv = viewMatrix * world;
        vNormal = normalize(normalMatrix * normal);
        vec3 q = (world.xyz - crownCentre) / crownHalf;
        vDepth = clamp(length(q), 0.0, 1.0);
        vCrown = normalize(mat3(viewMatrix) * normalize(q + vec3(0.0, 0.35, 0.0)));
        vView = -mv.xyz;
        vUv = uv;
        vColor = color.rgb;
        gl_Position = projectionMatrix * mv;
      }`,
      fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 sunDir;
      uniform float crownPull;
      uniform float rimStrength;
      uniform vec3 spec;
      uniform float backLift;
      uniform vec3 outlineColor;
      ${CEL_RAMP_GLSL}
      varying float vOutline;
      varying vec2 vUv;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vCrown;
      varying vec3 vView;
      varying float vDepth;
      void main() {
        if (vOutline > 0.5) {
          // Only the far side of the pushed-out copy draws, so it shows as a rim around the
          // silhouette and where one part overlaps another.
          if (gl_FrontFacing) discard;
          gl_FragColor = vec4(outlineColor, 1.0);
          #include <colorspace_fragment>
          return;
        }
        vec3 albedo = texture2D(map, vUv).rgb * vColor;
        vec3 N = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 Nc = normalize(mix(N, vCrown, crownPull));
        vec3 L = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz);
        vec3 V = normalize(vView);
        float ao = mix(1.0, 0.68 + 0.32 * vDepth, step(0.001, crownPull));
        float lit = max(dot(Nc, L), 0.0);
        vec3 col = albedo * celRamp((lit * 0.85 + 0.15) * ao);
        if (!gl_FrontFacing) col *= backLift;
        // Rim: a crisp light edge on the silhouette, stronger on the sunny side.
        float fres = 1.0 - max(dot(N, V), 0.0);
        col += albedo * rimStrength * smoothstep(0.55, 0.75, fres) * (0.4 + 0.6 * lit);
        if (gl_FrontFacing) {
          vec3 H = normalize(L + V);
          col += spec.z * vec3(1.0, 1.0, 0.94) * smoothstep(spec.x, spec.y, dot(N, H));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
      side: THREE.DoubleSide,
    }),
    'shrub',
  );
}

// ---------------------------------------------------------------- layout

/** Seeded layout shared by both levels, so near and far are the same plant. */
function layout(seed) {
  const rand = mulberry32(seed);
  const crownCount = 2 + Math.floor(rand() * 2);
  const crowns = Array.from({ length: crownCount }, (_, i) => {
    const az = (i / crownCount) * Math.PI * 2 + range(rand, -0.4, 0.4);
    const r = range(rand, 0.012, 0.03);
    return new THREE.Vector3(Math.cos(az) * r, SOIL_Y, Math.sin(az) * r);
  });
  const n = Math.round(range(rand, 18, 24));
  const leaves = [];
  let phase = range(rand, 0, Math.PI * 2);
  for (let k = 0; k < n; k++) {
    // k = 0 oldest (outer, low) … n−1 youngest (inner, upright, small).
    const age = 1 - k / (n - 1);
    const crown = crowns[k % crowns.length];
    phase += GOLDEN + range(rand, -0.25, 0.25);
    const out = new THREE.Vector3(Math.cos(phase), 0, Math.sin(phase));
    // Petiole elevation from horizontal: outer leaves low, inner ones upright.
    const elev = THREE.MathUtils.lerp(1.3, 0.55, age) + range(rand, -0.12, 0.12);
    const plen = range(rand, 0.06, 0.1) * THREE.MathUtils.lerp(0.7, 1, age);
    const root = crown.clone().addScaledVector(out, 0.004);
    // Petiole arches: leaves the soil steeper, then bends out.
    const d0 = out
      .clone()
      .multiplyScalar(Math.cos(elev + 0.25))
      .addScaledVector(UP, Math.sin(elev + 0.25));
    const d1 = out
      .clone()
      .multiplyScalar(Math.cos(elev - 0.35))
      .addScaledVector(UP, Math.sin(elev - 0.35));
    const pts = [];
    const p = root.clone();
    const seg = 6;
    for (let i = 0; i <= seg; i++) {
      pts.push(p.clone());
      const d = d0
        .clone()
        .lerp(d1, i / seg)
        .normalize();
      p.addScaledVector(d, plen / seg);
    }
    const tip = pts[seg];
    // Blade: continues outward, held near horizontal, tip dipping (outer leaves more).
    const pitch = THREE.MathUtils.lerp(-0.35, 0.35, 1 - age) + range(rand, -0.15, 0.15);
    const fwd = out.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(UP, Math.sin(pitch)).normalize();
    const size = range(rand, ...LEAF.length) * THREE.MathUtils.lerp(0.65, 1, Math.min(1, age * 1.6));
    leaves.push({
      petiole: pts,
      blade: tip.clone().addScaledVector(fwd, -0.004),
      fwd,
      size,
      roll: range(rand, -0.3, 0.3),
      fold: range(rand, 0.08, 0.18) + (1 - age) * 0.2,
      curl: range(rand, 0.08, 0.2),
      arch: range(rand, 0.04, 0.14) + age * 0.08,
      twist: range(rand, -0.25, 0.25),
      wave: range(rand, 0.003, 0.01),
      wavePhase: range(rand, 0, Math.PI * 2),
      variant: Math.floor(rand() * VARIANTS),
      tint: [range(rand, 0.92, 1.06), range(rand, 0.95, 1.06), range(rand, 0.92, 1.04)],
    });
  }
  return { leaves };
}

// ---------------------------------------------------------------- leaves

const _p = new THREE.Vector3();

/** Half-width at t: rounded base, broadest about a third up, tapering to a short point. */
function leafWidth(t) {
  return (
    (LEAF.width / 2) *
    Math.sin(Math.PI * Math.min(1, t ** 0.8)) ** 0.5 *
    (1 - 0.3 * THREE.MathUtils.smoothstep(t, 0.8, 1))
  );
}

function leafPoint(l, s, t, side, out) {
  const w = leafWidth(t);
  const x = s * w;
  const as = Math.abs(s);
  let z = l.fold * Math.abs(x) - l.curl * as ** 2.5 * w - l.arch * t * t;
  z += l.wave * Math.sin(t * 8 + l.wavePhase) * as ** 2;
  z -= 0.01 * Math.exp(-((s / 0.12) ** 2)) * Math.sin(Math.PI * t); // midrib groove
  z += side * LEAF.thick * 0.5 * (1 - as ** 2) * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.5;
  const a = l.twist * t;
  return out.set(x * Math.cos(a) - z * Math.sin(a), t, x * Math.sin(a) + z * Math.cos(a));
}

function addLeaf(w, l, rows, cols) {
  const M = leafMatrix(l, l.size);
  const base = w.vertexCount;
  const row = cols + 1;
  for (const side of [1, -1]) {
    const off = w.vertexCount;
    const slot = side > 0 ? l.variant : VARIANTS;
    for (let r = 0; r <= rows; r++) {
      const t = (r / rows) ** 0.9;
      for (let c = 0; c <= cols; c++) {
        const s = (c / cols) * 2 - 1;
        leafPoint(l, s, t, side, _p).applyMatrix4(M);
        w.positions.push(_p.x, _p.y, _p.z);
        w.normals.push(0, 0, 0);
        w.uvs.push((slot + (s * 0.5 + 0.5) * 0.98 + 0.01) * SLOT, t);
        w.colors.push(...l.tint);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = off + r * row + c;
        if (side > 0) w.indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
        else w.indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
  }
  // Edge band joining the two margins.
  const bot = base + (rows + 1) * row;
  for (const c of [0, cols]) {
    for (let r = 0; r < rows; r++) {
      const a = base + r * row + c;
      const b = bot + r * row + c;
      if (c === 0) w.indices.push(a, a + row, b, b, a + row, b + row);
      else w.indices.push(a, b, a + row, b, b + row, a + row);
    }
  }
}

function addFarLeaf(w, l) {
  const M = leafMatrix(l, l.size * 1.05);
  // A rounded octagon (6 triangles a side) so the far leaf keeps the near leaf's paddle outline;
  // top, underside and an edge band make a closed shell for the outline.
  const pts = [
    [0, 0.02],
    [0.85, 0.2],
    [1, 0.45],
    [0.75, 0.78],
    [0, 1],
    [-0.75, 0.78],
    [-1, 0.45],
    [-0.85, 0.2],
  ];
  const k = pts.length;
  const top = w.vertexCount;
  for (const side of [1, -1]) {
    const slot = side > 0 ? l.variant : VARIANTS;
    for (const [s, t] of pts) {
      leafPoint(l, s * 0.97, t, side, _p).applyMatrix4(M);
      w.positions.push(_p.x, _p.y, _p.z);
      w.normals.push(0, 0, 0);
      w.uvs.push((slot + 0.5 + s * 0.4) * SLOT, t * 0.9 + 0.05);
      w.colors.push(...l.tint);
    }
  }
  const bot = top + k;
  for (let i = 1; i < k - 1; i++) {
    w.indices.push(top, top + i, top + i + 1);
    w.indices.push(bot, bot + i + 1, bot + i);
  }
  for (let i = 0; i < k; i++) {
    const j = (i + 1) % k;
    w.indices.push(top + i, bot + i, top + j, top + j, bot + i, bot + j);
  }
}

// ---------------------------------------------------------------- pot

/** The geometry plus an outline copy of it (attribute `outline` = 1), drawn in the same call. */
function withOutline(g) {
  const n = g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const a = g.attributes[name].array;
    const both = new Float32Array(a.length * 2);
    both.set(a);
    both.set(a, a.length);
    out.setAttribute(name, new THREE.BufferAttribute(both, g.attributes[name].itemSize));
  }
  const flag = new Float32Array(n * 2);
  flag.fill(1, n);
  out.setAttribute('outline', new THREE.BufferAttribute(flag, 1));
  const idx = g.index.array;
  const both = new Uint32Array(idx.length * 2);
  both.set(idx);
  for (let i = 0; i < idx.length; i++) both[idx.length + i] = idx[i] + n;
  out.setIndex(new THREE.BufferAttribute(both, 1));
  g.dispose();
  return out;
}

/** The near plant's two pictures: over a second to paint, so the site reads them from files made ahead (scripts/ready-made.mjs). */
export const READY_PAINT = {
  atlas: { name: 'pot-plant', size: [1024, 1024], paint: atlasPaint },
  leaves: { name: 'pot-plant-leaves', size: [1280, 512], paint: leafPaint },
};

// ---------------------------------------------------------------- plant

function createSchismatoglottis({ seed = 1, lod = 'near' } = {}) {
  const near = lod !== 'far';
  const { leaves } = layout(seed);

  const sw = createMeshWriter();
  let potTris = addPotAndSoil(sw, near ? 40 : 10, POT);
  for (const l of leaves) {
    // Thick, fleshy petiole with a wider sheathing base.
    const pts = near ? l.petiole : [l.petiole[0], l.petiole[3], l.petiole[6]];
    const radii = pts.map(
      (_, i) =>
        THREE.MathUtils.lerp(0.011, 0.006, (i / (pts.length - 1)) ** 0.6) * (0.7 + (0.3 * l.size) / LEAF.length[1]),
    );
    const f0 = sw.vertexCount;
    potTris += addTube(sw, pts, radii, { radial: near ? 7 : 3, color: new THREE.Color(1, 1, 1), closeStart: false });
    toRegion(sw, f0, sw.vertexCount, ATLAS.petiole, (u, v) => [u, v / 0.15]);
  }

  const lw = createMeshWriter();
  for (const l of leaves) {
    if (near) addLeaf(lw, l, 14, 10);
    else addFarLeaf(lw, l);
  }
  const leafBase = lw.toGeometry();
  leafBase.computeVertexNormals();
  leafBase.computeBoundingBox();
  const crown = leafBase.boundingBox.clone();
  const leafGeometry = withOutline(leafBase);
  const leafTris = leafGeometry.index.count / 3;

  const painted = ({ name, size, paint }) =>
    near ? paintColour(...size, paint, name) : paintTextures(...size.map((px) => px / 4), paint).map;
  const atlas = painted(READY_PAINT.atlas);
  const leafTex = painted(READY_PAINT.leaves);

  const group = new THREE.Group();
  group.name = `schismatoglottis (${near ? 'near' : 'far'})`;
  const potGeometry = withOutline(sw.toGeometry());
  // Plastic pot: cool shadows, a crisp highlight band and rim light (stylised).
  const potMaterial = createCelMaterial({
    map: atlas,
    tones: ['#46484c', '#c6c6c4', '#fff4e2'],
    rim: 0.5,
    spec: [0.9, 0.905, 0.25],
    backLift: 1,
    outlineWidth: near ? 0.0022 : 0.006,
    outlineColor: '#0c0f16',
  });
  const potMesh = new THREE.Mesh(potGeometry, potMaterial);
  potMesh.name = 'pot and petioles';
  group.add(potMesh);

  const leafMaterial = createCelMaterial({
    map: leafTex,
    tones: ['#30563a', '#bccbb4', '#fff3d8'] /* shadow tone green, not blue: the user saw the plant as blue */,
    crown,
    crownPull: 0.7,
    rim: 0.3,
    spec: [0.955, 0.96, 0.14],
    backLift: 1.12,
    outlineWidth: near ? 0.0016 : 0.005,
    outlineColor: '#0e2a1c',
  });
  const leafMesh = new THREE.Mesh(leafGeometry, leafMaterial);
  leafMesh.name = 'leaves';
  group.add(leafMesh);

  potGeometry.computeBoundingBox();
  leafGeometry.computeBoundingBox();
  const box = potGeometry.boundingBox.clone().union(leafGeometry.boundingBox);
  const stats = {
    seed,
    lod: near ? 'near' : 'far',
    leaves: leaves.length,
    drawCalls: 2,
    // Outline copies included (they double each mesh).
    triangles: { pot: potTris * 2, leaves: leafTris, total: potTris * 2 + leafTris },
    bounds: box
      .getSize(new THREE.Vector3())
      .toArray()
      .map((v) => +v.toFixed(2)),
  };

  return {
    group,
    stats,
    dispose() {
      potGeometry.dispose();
      potMaterial.dispose();
      leafGeometry.dispose();
      leafMaterial.dispose();
      atlas.dispose();
      leafTex.dispose();
    },
  };
}

export const plant = {
  id: 'schismatoglottis',
  label: "Schismatoglottis 'Sarawak'",
  create: createSchismatoglottis,
  switchAt: 4, // guess: a small pot plant
  windBase: SOIL_Y, // m: the wind bends it from the soil up, so its pot stays put (scene/wind/)
  target: [0, 0.17, 0],
  distance: 1.1,
  // background: unset, so the preview's default light grey is used.
};
