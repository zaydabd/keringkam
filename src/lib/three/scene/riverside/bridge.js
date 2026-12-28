// The Darul Hana Bridge: the user's own model of it (a Blender export, uploaded 2026-11-25),
// made compact by scripts/build-bridge.mjs (the posts and cables rebuilt with 6 sides; nothing
// else changed), placed in the river and painted here. It replaced the first, procedural version
// (see git history before this pass).
//
// Sourced (https://en.wikipedia.org/wiki/Darul_Hana_Bridge and https://ktas.com.my/?p=531):
// S-shaped, cable-stayed, two towers of about 48-50 m, total length 276 m or about 335 m (the
// sources disagree). The model is to scale with itself; BRIDGE.scale sets it to those sizes.
//
// The look (the user's choice, 2026-11-26, from test renders): mostly white, the viewing
// platforms' roofs in the Assembly building's gold, a hand-painted albedo whose brush strokes only
// ever lighten the paint (no dark "spray"), painted light (tops a little warm, undersides a little
// cool), pale worn edges. The outlines are the scene's own ink pass, as for everything outside.
//
// Look pass (the user asked for one, 2026-11-26): the truss and the cables get no ink of their own
// (layers.js SOFT_INK_LAYER), so the deck reads as one clean curve and the cables as fine pale
// lines; the piers are dark and wet where they meet the water (2026-12-03: the river draws the
// foam round each, water.js, and white splashes stand against their upstream faces, splashGeometry);
// the towers a little warm on the side the sun is on and cool on the other; the platform roofs
// catch a gold shine.

import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import modelUrl from '../../../../assets/models/darul-hana-bridge.bin?url';
import { createContract } from './contract.js';
import { NO_INK_LAYER, SOFT_INK_LAYER, MIRROR_LAYER, OVER_CLOUDS, coverInk } from '../shared/layers.js';
import { OUTSIDE_THEME } from '../themes/index.js';
import { rgb } from '../world/site.js';
import { sub, cross } from '../../../utils/vec3.js';
import { BRIDGE, KEEP_FROM, KEEP_TO, bridgePoint, bridgePiers, inRiver } from './bridgePlace.js';
import { labelWind } from '../../windLabel.js';
import { packGeometry } from '../../geometry/packGeometry.js';
import { BRIDGE_SEEN } from './bridgeSeen.js';
import { STROKES, createBridgeStrokes } from './bridgeStrokes.js';

export { BRIDGE, bridgePoint, bridgePiers, inRiver };

// The model's parts, in the file's order (scripts/build-bridge.mjs PARTS).
const PARTS = ['body', 'walk', 'roof', 'pier', 'tower', 'cable'];
// Inked as everything outside, or soft: no ink of their own, hiding the ink behind them.
const INKED = ['walk', 'roof', 'pier', 'tower'];
const SOFT = ['body', 'cable'];
// The splashes against the piers' upstream faces (splashGeometry), metres: a card every `spacing`
// along each face, `width` wide; rows [out from the face, height]; `sink` below the water so the
// foot never shows a gap; `facing`: how squarely a face must meet the current. Each card splashes
// now and then, not all the time: every `period` seconds it may throw once, with a `chance` from
// calm to full wind, for a `duty` share of the period, `height` (share of the card) from calm to
// full wind; `alpha` lets the water show through. A stylisation after Wind Waker, judged in the shots.
// 2026-12-03: the user found them "a bit much" (one low row), then "too fake": fainter, and fewer
// unless the wind blows.
// A tower pier's foot lies within this of its centre (model units; measured 5.1 to 5.5). The pier
// part also holds the ramps' feet on the banks, at the same height, 29 and more away.
const PIER_REACH = 8;

/** The model's plan x of a world point [x, z] (bridgePoint undone, for the x only). */
export function modelX([wx, wz], place) {
  const a = THREE.MathUtils.degToRad(place.yaw);
  return ((wx - place.x) * Math.cos(a) + (wz - place.z) * Math.sin(a)) / BRIDGE.scale;
}

/** For a non-indexed triangle geometry: which triangles keep (their centre on the Assembly's side of KEEP_TO). */
function keptTriangles(geometry, place) {
  const P = geometry.attributes.position.array,
    n = P.length / 9,
    keep = new Uint8Array(n);
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    keep[t] = modelX([(P[o] + P[o + 3] + P[o + 6]) / 3, (P[o + 2] + P[o + 5] + P[o + 8]) / 3], place) < KEEP_TO ? 1 : 0;
  }
  return keep;
}

/** A non-indexed geometry with only the triangles `keep` marks (every attribute copied). */
function compact(geometry, keep) {
  const kept = keep.reduce((k, v) => k + v, 0),
    out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(geometry.attributes)) {
    const size = a.itemSize,
      per = 3 * size,
      arr = new a.array.constructor(kept * per);
    let o = 0;
    for (let t = 0; t < keep.length; t++)
      if (keep[t]) {
        arr.set(a.array.subarray(t * per, t * per + per), o);
        o += per;
      }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.computeBoundingSphere();
  return out;
}

/** The cables' line segments with both ends on the Assembly's side of KEEP_TO. */
function keptLines(geometry, place) {
  const P = geometry.attributes.position.array,
    pos = [];
  for (let i = 0; i < P.length; i += 6)
    if (modelX([P[i], P[i + 2]], place) < KEEP_TO && modelX([P[i + 3], P[i + 5]], place) < KEEP_TO)
      pos.push(...P.subarray(i, i + 6));
  geometry.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
/**
 * An empty geometry with the attributes ({ name: size }) the real one will have. The shaders are built
 * before the model arrives, and three makes another one for a mesh without a normal: for a plain empty
 * geometry they were all built twice.
 */
function placeholder(attributes) {
  const g = new THREE.BufferGeometry();
  for (const [name, size] of Object.entries(attributes))
    g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(0), size));
  return packGeometry(g);
}
const LIT = { position: 3, normal: 3, color: 3, uv: 2 }; // bridgeGeometry's and flagGeometry's

const SPLASH = {
  spacing: 4.2,
  width: 3.6,
  rows: [[0.2, 0.8]],
  sink: 0.1,
  facing: 0.3,
  period: 4.5,
  chance: [0.2, 0.95],
  duty: [0.25, 0.5],
  height: [0.5, 1],
  alpha: 0.55,
};

/** Reads the model file (see scripts/build-bridge.mjs for the layout). */
function parse(buffer) {
  const view = new DataView(buffer);
  const headLength = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, headLength)));
  const [min, max] = header.bounds;
  let at = 8 + headLength;
  const parts = {};
  for (const p of header.parts) {
    const q = new Uint16Array(buffer, at, p.vertices * 3);
    at += Math.ceil((p.vertices * 6) / 4) * 4;
    const index = p.wide ? new Uint32Array(buffer, at, p.indices) : new Uint16Array(buffer, at, p.indices);
    at += Math.ceil(index.byteLength / 4) * 4;
    const position = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) position[i] = min[i % 3] + (q[i] / 65535) * (max[i % 3] - min[i % 3]);
    parts[p.name] = { position, index: Array.from(index) };
  }
  return parts;
}

/** Model positions (x, y, z flat) to the world: scaled, turned, moved; a pier's foot under the water. */
function placed(position, name, { place, water, bankY }) {
  const B = BRIDGE;
  const a = THREE.MathUtils.degToRad(place.yaw),
    c = Math.cos(a),
    s = Math.sin(a);
  const p = position.slice();
  const D = B.drop,
    top = B.model.pierTop;
  for (let i = 0; i < p.length; i += 3) {
    // near a tower pier, lower everything under the truss: fully at the pier's top, to nothing at D.under
    let y = p[i + 1];
    if (y < D.under && B.model.piers.some(([px, pz]) => Math.hypot(p[i] - px, p[i + 2] - pz) < PIER_REACH)) {
      y -= (D.by / B.scale) * Math.min(1, (D.under - y) / (D.under - top));
    }
    const x = p[i] * B.scale,
      z = p[i + 2] * B.scale * place.mirror;
    p[i] = x * c - z * s + place.x;
    p[i + 2] = x * s + z * c + place.z;
    // the ramps' feet on the bank; a pier's foot under the water
    p[i + 1] =
      name === 'pier' && p[i + 1] < B.model.pierBottom ? water - B.pierFoot : bankY + (y - B.model.ground) * B.scale;
  }
  return p;
}

/**
 * Each stay cable's axis as a line (two points per cable): a thin prism seen from 100 m and more
 * is under a pixel wide and breaks into dashes, and with no ink of its own nothing joins them.
 * A line is always one pixel, unbroken. The cable part is prisms of 2 x SIDES vertices in order
 * (scripts/build-bridge.mjs), so the ends are the centres of each prism's two rings.
 */
export function cableLines(parts, at, color) {
  const P = placed(parts.cable.position, 'cable', at);
  const per = 12; // 2 rings x 6 sides
  const pos = [];
  for (let i = 0; i + per * 3 <= P.length; i += per * 3) {
    for (const ring of [0, 1]) {
      const c = [0, 0, 0];
      for (let k = 0; k < per / 2; k++)
        for (let j = 0; j < 3; j++) c[j] += P[i + ((ring * per) / 2 + k) * 3 + j] / (per / 2);
      pos.push(...c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return { geometry: g, color };
}

/**
 * The cables' lines (cableLines, kept) as flat ribbons that turn to face the eye: each end of a
 * cable twice, with the cable's direction (`along`) and which edge it is (`side`), for cableMaterial.
 */
function cableRibbons(lines) {
  const P = lines.attributes.position.array,
    pos = [],
    along = [],
    side = [],
    index = [];
  for (let i = 0; i < P.length; i += 6) {
    const a = [...P.subarray(i, i + 3)],
      b = [...P.subarray(i + 3, i + 6)],
      d = sub(b, a),
      l = Math.hypot(...d) || 1,
      base = pos.length / 3;
    for (const end of [a, b])
      for (const s of [-1, 1]) {
        pos.push(...end);
        along.push(d[0] / l, d[1] / l, d[2] / l);
        side.push(s);
      }
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  lines.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 3));
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(index);
  return g;
}

/**
 * The cable ribbons' paint: `color` [r, g, b], unlit. A ribbon is BRIDGE.cable.width metres wide and
 * never under BRIDGE.cable.pixels of the picture being drawn (`height`, set before each draw), so a
 * far cable stays one unbroken line at every preset, its edges softened over a pixel; it stands `lift` m towards the eye, in front of
 * the model's own thin prism, which would show through it in dashes.
 */
function cableMaterial(color) {
  const C = BRIDGE.cable;
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(...color) }, uHeight: { value: 1080 }, uLow: { value: 0 } },
    fog: false,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 along;
      attribute float side;
      uniform float uHeight;
      varying float vAcross; // pixels from the cable's middle
      varying float vHalf; // half its width, in pixels
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float pixel = 2.0 * max(-mvPosition.z, 0.0) / (projectionMatrix[1][1] * uHeight);
        vec3 across = normalize(cross(mvPosition.xyz, (modelViewMatrix * vec4(along, 0.0)).xyz) + vec3(0.0, 1e-5, 0.0));
        vHalf = 0.5 * max(${C.width.toFixed(3)} / max(pixel, 1e-5), ${C.pixels.toFixed(3)});
        vAcross = side * (vHalf + 0.5);
        mvPosition.xyz += across * vAcross * pixel;
        mvPosition.xyz -= normalize(mvPosition.xyz) * ${C.lift.toFixed(3)};
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uLow;
      varying float vAcross;
      varying float vHalf;
      void main() {
        gl_FragColor = vec4(uColor * mix(1.0, ${C.late.toFixed(3)}, uLow), clamp(vHalf + 0.5 - abs(vAcross), 0.0, 1.0));
      }
    `,
  });
}

/**
 * Model parts to one world-space geometry: placed, the piers carried down under the water, smooth
 * normals within BRIDGE.crease, one linear vertex colour per part (the ink pass draws a seam
 * where two parts' colours meet).
 */
export function bridgeGeometry(parts, { place, water, bankY }, colors, names = PARTS) {
  const B = BRIDGE;
  const pieces = [];
  for (const name of names) {
    const part = parts[name];
    if (!part?.index.length) continue;
    const p = placed(part.position, name, { place, water, bankY });
    const index = part.index.slice();
    if (place.mirror < 0)
      for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2], index[t + 1]]; // keep the faces outward
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setIndex(index);
    const smooth = toCreasedNormals(g, THREE.MathUtils.degToRad(B.crease));
    g.dispose();
    const n = smooth.attributes.position.count;
    const color = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.set(colors[name], i * 3);
    smooth.setAttribute('color', new THREE.BufferAttribute(color, 3));
    smooth.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    pieces.push(smooth);
  }
  // one geometry: concatenate the non-indexed pieces
  const count = pieces.reduce((k, g) => k + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  for (const [attr, size] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
    ['uv', 2],
  ]) {
    const arr = new Float32Array(count * size);
    let o = 0;
    for (const g of pieces) {
      arr.set(g.attributes[attr].array, o);
      o += g.attributes[attr].array.length;
    }
    out.setAttribute(attr, new THREE.BufferAttribute(arr, size));
  }
  for (const g of pieces) g.dispose();
  out.computeBoundingSphere();
  return out;
}

/**
 * Each tower pier's footprint at the water, in the world: { c: [x, z] centre, u, v: unit axes,
 * h: [half length along u, along v] (metres) }. The box round the pier block's model vertices
 * within PIER_REACH of a tower pier, sorted to the nearest (the block is upright: the same box
 * at the water as at its foot). The river draws its foam from these (water.js setPiers).
 */
export function pierFootprints(parts, place) {
  const B = BRIDGE,
    P = parts.pier.position;
  const boxes = B.model.piers.map(() => [Infinity, Infinity, -Infinity, -Infinity]);
  for (let i = 0; i < P.length; i += 3) {
    const [x, z] = [P[i], P[i + 2]];
    let k = 0,
      best = Infinity;
    B.model.piers.forEach(([px, pz], j) => {
      const d = Math.hypot(x - px, z - pz);
      if (d < best) [best, k] = [d, j];
    });
    if (best > PIER_REACH) continue; // a ramp's foot, not a tower pier
    const b = boxes[k];
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], z);
    b[2] = Math.max(b[2], x);
    b[3] = Math.max(b[3], z);
  }
  return boxes
    .filter(([x0, , x1]) => x1 > x0)
    .map(([x0, z0, x1, z1]) => {
      const m = [(x0 + x1) / 2, (z0 + z1) / 2];
      const c = bridgePoint(m, place);
      const axis = (dx, dz) => {
        const [x, z] = bridgePoint([m[0] + dx, m[1] + dz], place);
        const l = Math.hypot(x - c[0], z - c[1]);
        return [[(x - c[0]) / l, (z - c[1]) / l], l];
      };
      const [u, hu] = axis((x1 - x0) / 2, 0),
        [v, hv] = axis(0, (z1 - z0) / 2);
      return { c, u, v, h: [hu, hv] };
    });
}

/**
 * Wind Waker splashes against each pier's upstream faces (the faces the current runs into,
 * `flow` the current's direction [x, z]): upright cards along the face, a little off it, two rows.
 * Each card carries its own phase (attribute `phase`) and its corner (uv) for splashMaterial.
 */
export function splashGeometry(footprints, water, flow) {
  const S = SPLASH,
    pos = [],
    uv = [],
    phase = [],
    index = [];
  let k = 0;
  for (const { c, u, v, h } of footprints) {
    for (const [axis, half, across] of [
      [u, h[0], [v, h[1]]],
      [v, h[1], [u, h[0]]],
    ]) {
      for (const side of [1, -1]) {
        const n = [axis[0] * side, axis[1] * side]; // the face's outward normal
        if (n[0] * flow[0] + n[1] * flow[1] > -S.facing) continue; // not facing upstream
        const [t, len] = [across[0], across[1]]; // along the face
        for (const [row, out, tall] of S.rows.map((r, i) => [i, ...r])) {
          const count = Math.max(1, Math.round((2 * len) / S.spacing));
          for (let i = 0; i < count; i++) {
            const along = -len + ((i + 0.5) / count) * 2 * len + (row ? S.spacing / 2 : 0);
            if (Math.abs(along) > len) continue;
            const mid = [c[0] + n[0] * (half + out) + t[0] * along, c[1] + n[1] * (half + out) + t[1] * along];
            const w = S.width * (0.8 + 0.4 * (((k * 7919) % 97) / 97));
            const base = pos.length / 3,
              ph = (((k * 2654435761) % 1000) / 1000) * Math.PI * 2;
            for (const [a, y] of [
              [-1, 0],
              [1, 0],
              [1, 1],
              [-1, 1],
            ]) {
              pos.push(mid[0] + (t[0] * a * w) / 2, water - S.sink + y * (tall + S.sink), mid[1] + (t[1] * a * w) / 2);
              uv.push((a + 1) / 2, y);
              phase.push(ph);
            }
            index.push(base, base + 1, base + 2, base, base + 2, base + 3);
            k++;
          }
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  g.setIndex(index);
  return { geometry: g, count: k };
}

/**
 * The splashes' paint: see-through foam white, cut to a soft scalloped crest (Wind Waker's
 * splashes). Each card throws now and then on its own clock, more often and higher as the wind
 * blows. `time` and `wind` are the river's uTime and uWindStrength uniforms (shared, so they run
 * with the water); `color` [r, g, b], already scaled for the scene's light.
 */
export function splashMaterial(time, color, wind = { value: 0.5 }) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uColor: { value: new THREE.Color(...color) } }]);
  uniforms.uTime = time;
  uniforms.uWind = wind;
  const S = SPLASH;
  const f = (v) => v.toFixed(3);
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float phase;
      varying vec2 vUv;
      varying float vPhase;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vPhase = phase;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uWind;
      varying vec2 vUv;
      varying float vPhase;
      #include <fog_pars_fragment>
      void main() {
        // this card's clock: a new period every ${f(S.period)} s; in some periods (more as the wind
        // blows) it throws once, rising and falling over the first duty share of it
        float w = clamp(uWind, 0.0, 1.0);
        float k = uTime / ${f(S.period)} + vPhase / 6.2832;
        float roll = fract(sin(floor(k) * 12.9898 + vPhase * 78.233) * 43758.5453);
        float duty = mix(${f(S.duty[0])}, ${f(S.duty[1])}, w);
        float s = fract(k) / duty;
        if (s > 1.0 || roll > mix(${f(S.chance[0])}, ${f(S.chance[1])}, w)) discard;
        float beat = sin(3.1416 * s);
        // how high it has thrown, then the crest: a dome with two soft bumps (puffs, no points),
        // and a round drop above it on the way up
        float h = beat * mix(${f(S.height[0])}, ${f(S.height[1])}, w);
        float x = vUv.x * 2.0 - 1.0;
        float puffs = 0.88 + 0.12 * cos(x * 6.283 + vPhase);
        float top = h * puffs * sqrt(max(1.0 - x * x, 0.0));
        vec2 drop = vec2(x - 0.35 * sin(vPhase * 3.0), vUv.y - min(h + 0.18, 0.95)) * vec2(1.0, 2.6);
        float aa = fwidth(vUv.y) * 1.5;
        float body = 1.0 - smoothstep(top - aa, top + aa, vUv.y);
        float dropA = (1.0 - smoothstep(0.09 * beat - aa, 0.09 * beat + aa, length(drop))) * step(0.5, s);
        float a = max(body, dropA);
        if (a < 0.01) discard;
        // a pale blue-grey shadow band at the foot, as the painted splashes have; fainter at the
        // foot (it melts into the water) and as it falls back
        vec3 col = mix(uColor * vec3(0.82, 0.88, 0.95), uColor, smoothstep(0.05, 0.3, vUv.y / max(top, 1e-3)));
        a *= ${f(S.alpha)} * smoothstep(0.0, 0.25, vUv.y + 0.05) * (0.6 + 0.4 * beat);
        gl_FragColor = vec4(col, a);
        #include <fog_fragment>
      }
    `,
  });
}

/**
 * Small banners along both edges of the deck, hung on the railings (BRIDGE.flags): the walk's
 * open edges (edges of one triangle only) above the ramps' lower turns, walked one after another,
 * a banner every `spacing` metres. Each is a double-sided card of horizontal stripes, `colours`
 * [[r, g, b], share of the height] top first; its uv: across it 0 .. 1, down it from its top 0 .. 1
 * (the wind flutters it: scene/wind/). Returns { geometry, count }.
 */
export function flagGeometry(parts, at, colours) {
  const F = BRIDGE.flags,
    P = placed(parts.walk.position, 'walk', at),
    I = parts.walk.index;
  const deckY = at.bankY + (F.deck - BRIDGE.model.ground) * BRIDGE.scale;
  // the walk's top outline: an edge between a level triangle (the deck's top) and a steep one that
  // hangs below it (the deck's side)
  const v = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const tris = new Map(); // edge key -> [{ level, cy }]; keyed by place, so unwelded copies of a vertex match
  const id = (i) =>
    v(i)
      .map((x) => Math.round(x * 1000))
      .join(':');
  const ends = new Map(); // edge key -> its two vertex indices
  const key = (a, b) => {
    const [ka, kb] = [id(a), id(b)],
      k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    if (!ends.has(k)) ends.set(k, [a, b]);
    return k;
  };
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map(v);
    const n = cross(sub(b, a), sub(c, a)),
      l = Math.hypot(...n) || 1;
    const level = Math.abs(n[1] / l) > 0.8,
      cy = (a[1] + b[1] + c[1]) / 3;
    for (const [p, q] of [
      [I[t], I[t + 1]],
      [I[t + 1], I[t + 2]],
      [I[t + 2], I[t]],
    ]) {
      const k = key(p, q);
      if (!tris.has(k)) tris.set(k, []);
      tris.get(k).push({ level, cy });
    }
  }
  const seen = new Map();
  for (const [k, list] of tris) {
    const [p, q] = ends.get(k).map(v),
      ey = (p[1] + q[1]) / 2;
    if (list.length === 2 && list.some((x) => x.level) && list.some((x) => !x.level && x.cy < ey - 1e-4))
      seen.set(k, 1);
  }
  const pos = [],
    col = [],
    uv = [];
  const placedAt = [];
  let carry = 0,
    count = 0;
  for (const [k, n] of seen) {
    if (n !== 1) continue;
    const [a, b] = ends.get(k).map(v);
    if (a[1] < deckY || b[1] < deckY) continue;
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (len < 1e-3) continue;
    const u = [(b[0] - a[0]) / len, (b[2] - a[2]) / len];
    for (let d = F.spacing - carry; d <= len; d += F.spacing) {
      const t = d / len,
        c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const h = F.width / 2;
      const x0 = c[0] - u[0] * h,
        z0 = c[2] - u[1] * h,
        x1 = c[0] + u[0] * h,
        z1 = c[2] + u[1] * h;
      // one banner per place: edges are walked in no order, so two can land side by side
      if (placedAt.some((o) => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) < F.spacing * 0.7)) continue;
      placedAt.push(c);
      let yTop = c[1] + F.to;
      const down = (y) => (c[1] + F.to - y) / (F.to - F.from);
      for (const [colour, share] of colours) {
        const yBot = yTop - (F.to - F.from) * share;
        pos.push(x0, yBot, z0, x1, yBot, z1, x1, yTop, z1, x0, yBot, z0, x1, yTop, z1, x0, yTop, z0);
        const [b, t] = [down(yBot), down(yTop)];
        uv.push(0, b, 1, b, 1, t, 0, b, 1, t, 0, t);
        for (let q = 0; q < 6; q++) col.push(...colour);
        yTop = yBot;
      }
      count++;
    }
    carry = (carry + len) % F.spacing;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return { geometry: g, count };
}

/** What was built, measured. Throws on a failed check. */
export function checkBridge(geometry, { place, water }) {
  const B = BRIDGE;
  const pos = geometry.attributes.position;
  let top = -Infinity;
  for (let i = 0; i < pos.count; i++) top = Math.max(top, pos.getY(i));
  const ends = B.model.ends.map((e) => bridgePoint(e, place));
  const piers = bridgePiers(place);
  const length = Math.hypot(ends[0][0] - ends[1][0], ends[0][1] - ends[1][1]);
  const k = B.scale / B.real; // built at this share of real size (BRIDGE.scale)
  const c = createContract('bridge');
  c.range('tower height above water in metres (sources: 48 to 50, times the size share)', top - water, 47 * k, 51 * k);
  c.range(
    'ramp foot to ramp foot in metres (sources: 276 to about 335 overall, times the size share)',
    length,
    230 * k,
    340 * k,
  );
  c.is('tower piers standing in the river', piers.filter(inRiver).length, place.piersInRiver);
  return {
    length: +length.toFixed(1),
    height: +(top - water).toFixed(1),
    piers: piers.map((p) => p.map((v) => +v.toFixed(1))),
    contract: c.assert(),
  };
}

/**
 * The bridge, empty until the model file is loaded (`ready` resolves then): a group of the inked
 * parts, the soft parts (no ink of their own; SOFT_INK_LAYER) and the splashes at the piers
 * (`splash`: { time, flow, color }, the river's time uniform, the current's direction and the foam
 * colour; none if left out). The report carries the piers' footprints for the river's foam.
 * `material` is the scene's toon paint; the painted albedo is added to it here (not in the flat,
 * clay and silhouette checks: `painted` false). `sun`: the direction to the sun (world). `built`: a
 * promise the model waits for before it takes its place.
 */
export function createBridge({
  place,
  water,
  bankY,
  material,
  flagMaterial = null,
  painted,
  sun = new THREE.Vector3(0, 1, 0),
  splash = null,
  built = null,
}) {
  const colors = { ...OUTSIDE_THEME.bridge, roof: OUTSIDE_THEME.assembly.gold };
  const strokes = painted ? createBridgeStrokes(BRIDGE.scale) : null;
  if (painted) paintBridge(material, { water, sun, strokes });
  const group = new THREE.Group();
  group.name = 'bridge';
  const make = (name, mat, layers, attributes = LIT) => {
    const mesh = new THREE.Mesh(placeholder(attributes), mat);
    mesh.name = name;
    mesh.frustumCulled = false; // until the geometry arrives
    mesh.layers.set(layers[0]);
    for (const l of layers.slice(1)) mesh.layers.enable(l);
    group.add(mesh);
    return mesh;
  };
  const inked = make('bridge', material, [0, MIRROR_LAYER]);
  const soft = make('bridge-soft', material, [NO_INK_LAYER, SOFT_INK_LAYER, MIRROR_LAYER]);
  const splashMat = painted && splash ? splashMaterial(splash.time, splash.color, splash.wind) : null;
  const splashes = splashMat
    ? coverInk(make('bridge-splashes', splashMat, [NO_INK_LAYER], { position: 3, uv: 2, phase: 1 }))
    : null; // hides the ink behind it (toon.js)
  const flags =
    painted && flagMaterial
      ? make('bridge-flags', labelWind(flagMaterial, 'banner'), [NO_INK_LAYER, MIRROR_LAYER])
      : null;
  const lineMaterial = cableMaterial(colors.cableLine);
  const lines = new THREE.Mesh(placeholder({ position: 3, along: 3, side: 1 }), lineMaterial);
  const size = new THREE.Vector2();
  lines.onBeforeRender = (renderer) => {
    lineMaterial.uniforms.uHeight.value = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).y;
    lineMaterial.uniforms.uLow.value = 1 - THREE.MathUtils.smoothstep(sun.y, ...BRIDGE.paint.tower.low);
    lineMaterial.uniformsNeedUpdate = true;
  };
  lines.name = 'bridge-cables';
  lines.layers.set(NO_INK_LAYER);
  lines.layers.enable(MIRROR_LAYER);
  lines.frustumCulled = false;
  if (painted) {
    group.add(lines);
    OVER_CLOUDS.add(lines);
  }
  // Disposed before the model arrived (the page closed while it loaded): the download stops and
  // nothing is built, so no geometry is made after dispose() has freed the rest.
  const abort = new AbortController();
  let disposed = false;
  // setHidden: the view's meshes without the triangles never seen from the house (bridgeSeen.js);
  // the whole bridge stays in the mirror, in a mirror-only twin. { mesh, full, cut, twin }.
  let hiddenOn = false;
  let cuts = [];
  // whole: the model's triangles before our half is cut (BRIDGE_SEEN counts these); keep: those
  // kept (keptTriangles), in order; mesh.geometry is already the kept half.
  const cutOf = (mesh, wholeTriangles, keep) => {
    const data = BRIDGE_SEEN[mesh.name];
    const full = mesh.geometry;
    const corner = full.index?.array ?? [...Array(full.attributes.position.count).keys()]; // each triangle's three, in order
    const n = corner.length;
    if (!data || data.triangles !== wholeTriangles) return null; // another model than the one measured: left whole
    const newId = new Int32Array(keep.length);
    for (let t = 0, k = 0; t < keep.length; t++) newId[t] = keep[t] ? k++ : -1;
    // shown: the seen triangles, and every triangle of the stretch added past midway (KEEP_FROM to
    // KEEP_TO), so the longer deck is whole there and not the scraps the seen cut leaves
    const shown = new Uint8Array(n / 3),
      P = full.attributes.position.array;
    for (let i = 0; i < data.seen.length; i += 2)
      for (let t = data.seen[i]; t < data.seen[i] + data.seen[i + 1]; t++) if (newId[t] >= 0) shown[newId[t]] = 1;
    for (let t = 0; t < n / 3; t++) {
      const [a, b, c] = [corner[t * 3] * 3, corner[t * 3 + 1] * 3, corner[t * 3 + 2] * 3];
      if (modelX([(P[a] + P[b] + P[c]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3], place) > KEEP_FROM) shown[t] = 1;
    }
    const index = [];
    for (let t = 0; t < n / 3; t++) if (shown[t]) index.push(corner[t * 3], corner[t * 3 + 1], corner[t * 3 + 2]);
    const cut = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(full.attributes)) cut.setAttribute(name, a);
    cut.setIndex(index); // 16 or 32 bits, as its highest vertex needs
    cut.boundingSphere = full.boundingSphere.clone();
    const twin = new THREE.Mesh(full, mesh.material);
    twin.name = `${mesh.name} (mirror)`;
    twin.layers.set(MIRROR_LAYER);
    twin.castShadow = false;
    twin.receiveShadow = mesh.receiveShadow;
    twin.visible = false;
    group.add(twin);
    return { mesh, full, cut, twin };
  };
  const applyHidden = () => {
    for (const c of cuts) {
      c.mesh.geometry = hiddenOn ? c.cut : c.full;
      if (hiddenOn) c.mesh.layers.disable(MIRROR_LAYER);
      else c.mesh.layers.enable(MIRROR_LAYER);
      c.twin.visible = hiddenOn;
    }
  };
  const ready = fetch(modelUrl, { signal: abort.signal })
    .then((r) => {
      if (!r.ok) throw new Error(`bridge model: ${r.status}`);
      return r.arrayBuffer();
    })
    .then(async (buffer) => {
      await built;
      if (disposed) return null;
      const parts = parse(buffer);
      const at = { place, water, bankY };
      const set = (mesh, geometry) => {
        mesh.geometry.dispose();
        mesh.geometry = packGeometry(geometry);
        mesh.frustumCulled = true;
      };
      let triangles = 0;
      cuts = [
        [inked, INKED],
        [soft, SOFT],
      ]
        .map(([mesh, names]) => {
          const whole = bridgeGeometry(parts, at, colors, names),
            keep = keptTriangles(whole, place);
          const kept = compact(whole, keep);
          triangles += kept.attributes.position.count / 3;
          set(mesh, kept);
          whole.dispose();
          return cutOf(mesh, keep.length, keep);
        })
        .filter(Boolean);
      applyHidden();
      const footprints = pierFootprints(parts, place).filter((f) => modelX(f.c, place) < KEEP_TO);
      if (strokes) {
        const box = new THREE.Box3();
        for (const { geometry } of [inked, soft])
          box.union(new THREE.Box3().setFromBufferAttribute(geometry.attributes.position));
        const [x, z] = footprints[0].c;
        const deck = bankY + (BRIDGE.flags.deck - BRIDGE.model.ground) * BRIDGE.scale;
        const size = 1 / BRIDGE.scale; // metres to the paint's units
        strokes.place(
          new THREE.Box3(box.min.multiplyScalar(size), box.max.multiplyScalar(size)),
          new THREE.Vector3(x, deck, z).multiplyScalar(size),
        );
      }
      let splashCount = 0;
      if (splashes) {
        const sp = splashGeometry(footprints, water, splash.flow);
        set(splashes, sp.geometry);
        splashCount = sp.count;
      }
      set(lines, cableRibbons(keptLines(cableLines(parts, at, colors.cable).geometry, place)));
      let flagCount = 0;
      if (flags) {
        const f = flagGeometry(
          parts,
          at,
          OUTSIDE_THEME.bridgeFlags.map(([hex, share]) => [rgb(hex), share]),
        );
        const keep = keptTriangles(f.geometry, place);
        set(flags, compact(f.geometry, keep));
        f.geometry.dispose();
        flagCount = Math.round((f.count * keep.reduce((k, v) => k + v, 0)) / Math.max(1, keep.length)); // each banner has the same number of triangles
      }
      const report = checkBridge(inked.geometry, at);
      report.triangles = triangles;
      report.flags = flagCount;
      report.splashes = splashCount;
      report.footprints = footprints;
      // The foam round the piers and the splashes take their places from these (measured: about 9 m).
      const fc = createContract('pier footprints');
      fc.is(
        'tower piers with a footprint (only the one by the Assembly: ours went with its half)',
        footprints.length,
        BRIDGE.model.piers.filter(([x]) => x < KEEP_TO).length,
      );
      const P = inked.geometry.attributes.position;
      let reach = -Infinity;
      for (let i = 0; i < P.count; i++) reach = Math.max(reach, modelX([P.getX(i), P.getZ(i)], place));
      fc.max(
        'how far the kept half reaches past the cut (model units; a triangle keeps by its centre, and the deck has long ones)',
        reach - KEEP_TO,
        6,
      );
      fc.range('half size of a pier at the water (m)', Math.max(...footprints.flatMap((f) => f.h)), 3, 15);
      fc.max('splash cards', splashCount, 200);
      report.pierContract = fc.assert();
      return report;
    });
  return {
    mesh: group,
    ready,
    /** Always on (scene/index.js applyTrees; was the Graphics panel's Remove hidden trees): the triangles never seen from the house are left out of the view (bridgeSeen.js). Returns whether it changed. */
    setHidden(on) {
      if (on === hiddenOn) return false;
      hiddenOn = on;
      applyHidden();
      return cuts.length > 0;
    },
    /** Before a frame draws: the brush strokes, painted once the model is in (bridgeStrokes.js). */
    paint: (renderer) => strokes?.paint(renderer),
    dispose() {
      disposed = true;
      strokes?.dispose();
      abort.abort();
      for (const c of cuts) {
        c.mesh.geometry = c.full;
        c.cut.dispose();
      }
      splashMat?.dispose();
      OVER_CLOUDS.delete(lines);
      lineMaterial.dispose();
      const geometries = new Set([lines.geometry, ...group.children.map((m) => m.geometry)]);
      for (const geometry of geometries) geometry.dispose();
    },
  };
}

/** The hand-painted albedo on the bridge's toon paint (BRIDGE.paint); `strokes`: its brush strokes (bridgeStrokes.js). */
function paintBridge(material, { water, sun, strokes }) {
  const P = BRIDGE.paint;
  const f = (v) => v.toFixed(3);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, strokes.uniforms);
    shader.uniforms.uBridgeSun = { value: sun }; // the sun's own vector, changed in place as it moves (timeOfDay.js)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBridgeP;\nvarying vec3 vBridgeN;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvBridgeP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvBridgeN = normalize(mat3(modelMatrix) * objectNormal);',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uBridgeSun;\nvarying vec3 vBridgeP;\nvarying vec3 vBridgeN;\n' + STROKES,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
  {
    vec3 P = vBridgeP / ${f(BRIDGE.scale)};
    vec3 an = pow(abs(normalize(vBridgeN)), vec3(4.)); an /= an.x + an.y + an.z;
    vec4 strokes = strokesAt(P, an); // the strokes, the dabs, the worn edges, the drift
    float stroke = strokes.x;
    float sharp = clamp((smoothstep(.25, .75, stroke) - .5) * (1.6 + 2.*${f(P.stroke)}) + .5, 0., 1.);
    vec3 base = diffuseColor.rgb;
    float hv = strokes.y;
    vec3 paint = mix(base*vec3(.84, .94, 1.12), base*vec3(1.12, 1., .82), smoothstep(.3, .7, hv)*${f(P.hue)} + (1. - ${f(P.hue)})*.5);
    paint *= mix(1., 1. + .12*${f(P.stroke)} + .04, sharp); // strokes only lighten
    vec3 Nw = normalize(vBridgeN); if (!gl_FrontFacing) Nw = -Nw;
    paint *= mix(mix(vec3(.62, .66, .82), vec3(1.), 1. - ${f(P.bake)}), mix(vec3(1.12, 1.06, .94), vec3(1.), 1. - ${f(P.bake)}), smoothstep(.15, .85, Nw.y*.5 + .5));
    paint *= mix(vec3(1.06, .98, .92), vec3(.93, .98, 1.06), strokes.w*${f(P.vary)});
    vec3 dn = fwidth(Nw); float wear = smoothstep(.2, .55, clamp((dn.x + dn.y + dn.z)*6., 0., 1.)*(.6 + .8*strokes.z));
    paint = mix(paint, min(paint*1.4 + .08, vec3(1.)), wear*${f(P.edge)});
    // the sun's side a little warm, the other a little cool (the towers' shape in the white)
    vec3 Ls = normalize(uBridgeSun);
    float lit = dot(Nw, Ls);
    paint *= mix(vec3(.94, .97, 1.05), vec3(1.07, 1.02, .93), smoothstep(-.35, .45, lit)) * mix(1., 1. + ${f(P.rim)}, smoothstep(.55, .9, lit));
    // the tower again, more (the user, 2026-12-23: it faded into the white clouds at noon and went
    // flat brown at 5 pm): a cool shaded side under a high sun, lifted and warm where a low one lands
    float tower = step(.95, vColor.r) * step(.9, vColor.b); // the tower's own vertex colour (themes/outside.js bridge)
    float low = 1. - smoothstep(${f(P.tower.low[0])}, ${f(P.tower.low[1])}, Ls.y);
    float face = smoothstep(-.1, .5, lit);
    vec3 noon = mix(vec3(${P.tower.shade.map(f)}), vec3(1.), face);
    vec3 late = mix(vec3(${P.tower.lateShade.map(f)}), vec3(${P.tower.lateSun.map(f)}), face);
    paint *= mix(vec3(1.), mix(noon, late, low), tower);
    // the platform roofs' gold catches a shine where the sun's reflection meets the eye
    float gold = step(base.b * 2.5, base.r) * step(.4, base.r);
    vec3 V = normalize(cameraPosition - vBridgeP);
    float shine = pow(max(dot(reflect(-Ls, Nw), V), 0.), 6.);
    paint += gold * ${f(P.shine)} * smoothstep(.25, .75, shine) * vec3(1., .86, .5);
    // the piers dark and wet for the first two metres above the water
    paint *= mix(vec3(.45, .45, .49), vec3(1.), smoothstep(${f(water + 0.15)}, ${f(water + P.wet)}, vBridgeP.y));
    diffuseColor.rgb = paint;
  }`,
      );
  };
}
