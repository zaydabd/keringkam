// What swims in with the river. Four empurau, Sarawak's own great carp (silver and gold scales as
// big as coins, rose fins), wander through the room and out of the windows; two shoals of tiger
// barbs, orange with four dark bands, turn about in it; and now and then a crocodile goes by
// outside, because this is the Sarawak River. All are made here from cross-sections and a small
// painted picture each, and bent along their bodies on the CPU as they swim (a few thousand points),
// so the ink draws the big ones like the rest of the room.

import * as THREE from 'three';
import { mulberry32 } from '../../../utils/rng.js';
import { PLAN } from '../world/plan.js';
import { NO_INK_LAYER } from '../shared/layers.js';

const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;

// --- Their shapes ------------------------------------------------------------------------------
// A body is rings along x (nose +0.5 to tail root), each { x, top, bottom, half width }; fins are
// flat outlines in the x-y plane (or lying out sideways) from a point on the body.

/** Reads a list of [x, value] pairs at x, eased. */
const along = (list, x) => {
  for (let i = 1; i < list.length; i++) {
    const [a, va] = list[i - 1],
      [b, vb] = list[i];
    if (x >= b || i === list.length - 1) {
      const t = clamp((a - x) / (a - b), 0, 1);
      return lerp(va, vb, t * t * (3 - 2 * t));
    }
  }
  return 0;
};

class Shape {
  positions = [];
  normals = [];
  uvs = [];
  parts = []; // which part, for the ink's ids and the fins' own flutter
  index = [];
  body({ top, bottom, wide, rings = 22, sides = 12, from = 0.5, to = -0.36 }) {
    const base = this.positions.length / 3;
    for (let i = 0; i <= rings; i++) {
      const x = lerp(from, to, i / rings);
      const [T, B, W] = [along(top, x), along(bottom, x), along(wide, x)];
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2; // from the back, down its left side, and up its right
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const y = c * (c > 0 ? T : B);
        const z = s * W * (1 - 0.25 * Math.max(0, -c));
        this.positions.push(x, y, z);
        const n = new THREE.Vector3(0, c / Math.max(c > 0 ? T : Math.abs(B), 1e-3), s / Math.max(W, 1e-3)).normalize();
        this.normals.push(n.x, n.y, n.z);
        // the picture's top half is the body, seen from the side
        this.uvs.push(0.5 - x, 0.75 + 0.24 * c);
        this.parts.push(0);
      }
    }
    const row = sides + 1;
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < sides; j++) {
        const a = base + i * row + j;
        this.index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
      }
    return this;
  }
  /** A fin: `edge` its outline as [x, y] from its root; `lie(x, y)` puts it in the fish's space. */
  fin(edge, part, lie = (x, y) => [x, y, 0], normal = [0, 0, 1]) {
    const base = this.positions.length / 3;
    const xs = edge.map((p) => p[0]),
      ys = edge.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (const [x, y] of edge) {
      this.positions.push(...lie(x, y));
      this.normals.push(...normal);
      this.uvs.push(0.02 + (0.96 * (x - x0)) / (x1 - x0), 0.02 + (0.44 * (y - y0)) / (y1 - y0));
      this.parts.push(part);
    }
    for (const t of THREE.ShapeUtils.triangulateShape(
      edge.map((p) => new THREE.Vector2(...p)),
      [],
    ))
      this.index.push(...t.map((i) => base + i));
    return this;
  }
}

function carp() {
  const s = new Shape().body({
    top: [
      [0.5, 0.008],
      [0.44, 0.05],
      [0.3, 0.105],
      [0.12, 0.125],
      [-0.12, 0.09],
      [-0.3, 0.046],
      [-0.36, 0.04],
    ],
    bottom: [
      [0.5, 0.012],
      [0.44, 0.05],
      [0.3, 0.085],
      [0.1, 0.1],
      [-0.12, 0.07],
      [-0.3, 0.036],
      [-0.36, 0.036],
    ],
    wide: [
      [0.5, 0.01],
      [0.43, 0.04],
      [0.28, 0.066],
      [0.1, 0.07],
      [-0.12, 0.046],
      [-0.3, 0.018],
      [-0.36, 0.01],
    ],
  });
  s.fin([[-0.33, 0.03], [-0.42, 0.1], [-0.53, 0.165], [-0.5, 0.07], [-0.455, 0], [-0.5, -0.07], [-0.53, -0.16], [-0.42, -0.1], [-0.33, -0.03]], 1); // prettier-ignore
  s.fin([[0.13, 0.115], [0.08, 0.215], [0.03, 0.18], [-0.02, 0.145], [-0.08, 0.095]], 2); // prettier-ignore
  s.fin([[-0.17, -0.055], [-0.21, -0.14], [-0.25, -0.11], [-0.28, -0.035]], 2); // prettier-ignore
  for (const side of [1, -1]) {
    const out = (rx, ry, rz) => (x, y) => [rx + x, ry - y * 0.62, side * (rz + y * 0.78)];
    s.fin([[0, 0], [-0.03, 0.1], [-0.1, 0.13], [-0.09, 0.05], [-0.05, 0]], 3 * side, out(0.28, -0.045, 0.055), [0, 0.78, side * 0.62]); // prettier-ignore
    s.fin([[0, 0], [-0.03, 0.08], [-0.08, 0.09], [-0.06, 0.02]], 2, out(0.03, -0.08, 0.03), [0, 0.78, side * 0.62]); // prettier-ignore
  }
  return s;
}

function barb() {
  const s = new Shape().body({
    rings: 9,
    sides: 6,
    top: [
      [0.5, 0.01],
      [0.36, 0.1],
      [0.14, 0.2],
      [-0.1, 0.13],
      [-0.32, 0.05],
      [-0.36, 0.05],
    ],
    bottom: [
      [0.5, 0.01],
      [0.36, 0.08],
      [0.12, 0.17],
      [-0.1, 0.12],
      [-0.32, 0.045],
      [-0.36, 0.045],
    ],
    wide: [
      [0.5, 0.01],
      [0.34, 0.06],
      [0.1, 0.08],
      [-0.12, 0.05],
      [-0.36, 0.01],
    ],
  });
  s.fin([[-0.33, 0.04], [-0.52, 0.16], [-0.46, 0], [-0.52, -0.16], [-0.33, -0.04]], 1); // prettier-ignore
  s.fin([[0.12, 0.18], [0.02, 0.34], [-0.12, 0.13]], 2); // prettier-ignore
  s.fin([[-0.08, -0.11], [-0.18, -0.24], [-0.24, -0.07]], 2); // prettier-ignore
  return s;
}

function crocodile() {
  const s = new Shape().body({
    rings: 30,
    sides: 10,
    from: 0.5,
    to: -0.5,
    top: [
      [0.5, 0.012],
      [0.4, 0.016],
      [0.35, 0.034],
      [0.28, 0.036],
      [0.14, 0.06],
      [-0.05, 0.055],
      [-0.22, 0.04],
      [-0.4, 0.024],
      [-0.5, 0.004],
    ],
    bottom: [
      [0.5, 0.01],
      [0.36, 0.02],
      [0.28, 0.03],
      [0.1, 0.05],
      [-0.08, 0.045],
      [-0.25, 0.026],
      [-0.4, 0.014],
      [-0.5, 0.003],
    ],
    wide: [
      [0.5, 0.012],
      [0.42, 0.018],
      [0.35, 0.038],
      [0.29, 0.034],
      [0.12, 0.072],
      [-0.05, 0.062],
      [-0.2, 0.034],
      [-0.5, 0.004],
    ],
  });
  // The saw along its back and tail.
  for (let i = 0; i < 17; i++) {
    const x = 0.2 - i * 0.041;
    const y = along([[0.2, 0.05], [0.1, 0.058], [-0.05, 0.053], [-0.22, 0.038], [-0.4, 0.022], [-0.5, 0.004]], x); // prettier-ignore
    const h = i < 8 ? 0.006 : 0.013 - 0.0007 * (i - 8);
    s.fin([[x, y], [x - 0.022, y + h], [x - 0.034, y - 0.004]], 1); // prettier-ignore
  }
  for (const side of [1, -1])
    for (const x0 of [0.2, -0.06])
      s.fin(
        [[0, 0], [-0.04, 0.05], [-0.1, 0.085], [-0.115, 0.07], [-0.07, 0.03], [-0.04, 0]],
        2,
        (x, y) => [x0 + x, -0.018 - y * 0.5, side * (0.045 + y * 0.8)],
        [0, 1, 0],
      ); // prettier-ignore
  return s;
}

// --- Their pictures ------------------------------------------------------------------------------
// The top half is the body from nose (left) to tail, back at the top; the bottom half the fins.

function picture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const fade = (g, x0, y0, x1, y1, stops) => {
  const s = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([at, c]) => s.addColorStop(at, c));
  return s;
};

const paintCarp = (g, w, h) => {
  const H = h / 2;
  g.fillStyle = fade(g, 0, 0, 0, H, [[0, '#4c4a3a'], [0.3, '#8f7a4e'], [0.55, '#c0aa7c'], [0.8, '#d2c4aa'], [1, '#d3b3a0']]); // prettier-ignore
  g.fillRect(0, 0, w, H);
  // Big scales in rows, each with a lit edge and a dark one.
  const r = w / 30;
  for (let i = 32; i > 6; i--)
    for (let j = 0; j < 11; j++) {
      const x = i * r * 0.86,
        y = (j + (i % 2) / 2) * (H / 9.5);
      g.beginPath();
      g.arc(x, y, r * 0.78, -Math.PI * 0.42, Math.PI * 0.42);
      g.lineWidth = r * 0.16;
      g.strokeStyle = 'rgba(92, 58, 34, 0.55)';
      g.stroke();
      g.beginPath();
      g.arc(x - r * 0.17, y, r * 0.74, -Math.PI * 0.36, Math.PI * 0.2);
      g.lineWidth = r * 0.12;
      g.strokeStyle = 'rgba(255, 240, 200, 0.8)';
      g.stroke();
    }
  g.fillStyle = fade(g, w * 0.12, 0, w * 0.24, 0, [[0, 'rgba(188, 140, 84, 1)'], [1, 'rgba(188, 140, 84, 0)']]); // prettier-ignore
  g.fillRect(0, 0, w * 0.24, H);
  g.strokeStyle = 'rgba(80, 44, 28, 0.7)'; // its gill
  g.lineWidth = w * 0.006;
  g.beginPath();
  g.arc(w * 0.13, H * 0.52, H * 0.3, -1.1, 1.1);
  g.stroke();
  for (const [R, c] of [
    [0.021, '#f4e3a8'],
    [0.013, '#1d1512'],
  ]) {
    // prettier-ignore
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(w * 0.075, H * 0.42, w * R, w * R * 1.15, 0, 0, 7);
    g.fill();
  }
  g.fillStyle = fade(g, 0, H, 0, h, [[0, '#d9583f'], [0.6, '#e98a6a'], [1, '#c8553e']]); // prettier-ignore
  g.fillRect(0, H, w, H);
  g.strokeStyle = 'rgba(120, 30, 26, 0.35)';
  for (let i = 0; i < 18; i++) {
    g.beginPath();
    g.moveTo(w * 0.98, H + (H * (i + 0.5)) / 18);
    g.lineTo(0, H + (H * (i * 1.3 - 2)) / 18);
    g.stroke();
  }
};
const paintBarb = (g, w, h) => {
  const H = h / 2;
  g.fillStyle = fade(g, 0, 0, 0, H, [[0, '#a5601d'], [0.4, '#eea12f'], [1, '#fbe0a0']]); // prettier-ignore
  g.fillRect(0, 0, w, H);
  g.fillStyle = '#16201c';
  for (const x of [0.13, 0.33, 0.57, 0.82]) g.fillRect(w * (x - 0.04), 0, w * 0.075, H * 0.94);
  g.fillStyle = fade(g, 0, H, 0, h, [[0, '#e6401f'], [1, '#f08a3a']]); // prettier-ignore
  g.fillRect(0, H, w, H);
};
const paintCrocodile = (g, w, h) => {
  const H = h / 2;
  g.fillStyle = fade(g, 0, 0, 0, H, [[0, '#2b3322'], [0.55, '#4d5434'], [1, '#a59f70']]); // prettier-ignore
  g.fillRect(0, 0, w, H);
  const rand = mulberry32(5);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(20, 26, 14, ${0.2 + 0.4 * rand()})`;
    g.beginPath();
    g.arc(rand() * w, rand() ** 1.3 * H, w * 0.002 + rand() * w * 0.004, 0, 7);
    g.fill();
  }
  g.fillStyle = '#e4c84c';
  g.beginPath();
  g.arc(w * 0.17, H * 0.16, w * 0.007, 0, 7);
  g.fill();
  g.fillStyle = '#2f3724';
  g.fillRect(0, H, w, H);
};

// --- Their ways ------------------------------------------------------------------------------------
const mid = (w) => (w.x0 + w.x1) / 2;
const [W0, W1] = PLAN.backWindows;
const loop = (points) =>
  new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    true,
    'centripetal',
  );
const WAYS = [
  // In at the middle window, round the room over the furniture, and out at the left one.
  loop([[mid(W1), 1.62, -6.4], [mid(W1), 1.6, -5.4], [-0.35, 1.62, -3.6], [-0.75, 1.42, -2.35], [-1.9, 1.35, -1.7], [-3.2, 1.45, -2.4], [-3.0, 1.62, -4.2], [mid(W0), 1.68, -5.4], [mid(W0) - 0.1, 1.7, -6.5], [-1.5, 1.6, -7.6]]), // prettier-ignore
  // Up from the open floor on the left, across the front and back over the table.
  loop([[-3.1, 0.7, -4.1], [-2.6, 0.65, -2.7], [-1.5, 0.95, -1.75], [-0.75, 1.2, -2.0], [-0.35, 1.5, -3.0], [-1.1, 1.6, -4.0], [-2.3, 1.25, -4.4]]), // prettier-ignore
  // Outside, past all three windows.
  loop([[-6.5, 1.2, -7.4], [-3, 1.5, -6.9], [0, 1.35, -7.1], [3.2, 1.5, -7.6], [1.5, 1.8, -9], [-3, 1.6, -9.2]]), // prettier-ignore
];
const CROC_WAY = loop([[-11, 1.5, -13], [-5, 1.75, -11.3], [0.5, 1.8, -10.6], [6, 1.6, -12], [12, 1, -17], [0, 0.6, -24], [-12, 1, -18]]); // prettier-ignore

const FISH = [
  { way: 0, long: 0.62, speed: 0.36, at: 0.0, off: [0, 0, 0] },
  { way: 0, long: 0.5, speed: 0.36, at: 0.085, off: [0.1, -0.13, 0.12] },
  { way: 1, long: 0.7, speed: 0.3, at: 0.3, off: [0, 0, 0] },
  { way: 1, long: 0.46, speed: 0.3, at: 0.78, off: [0, 0.1, 0] },
  { way: 0, long: 0.58, speed: 0.36, at: 0.55, off: [0, 0, 0] },
  { way: 2, long: 0.8, speed: 0.42, at: 0.2, off: [0, 0, 0] },
];
const SHOALS = [
  { n: 26, centre: [-0.75, 1.22, -2.6], roam: [0.6, 0.16, 0.42], round: 0.3, late: 0 },
  { n: 22, centre: [-1.95, 1.35, -3.6], roam: [0.7, 0.2, 0.5], round: 0.34, late: 9 },
];

/** The Effects panel's Fish slider goes up to this many times the fish above: more of the same, on their ways and in their shoals. */
const MOST = 3;

/** Many of one shape in one mesh, bent and placed on the CPU each frame. */
class School {
  constructor(shape, n, map, { gradientMap, ink, tone = '#ffffff' }) {
    this.shape = shape;
    this.n = n;
    const v = shape.positions.length / 3;
    this.v = v;
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(n * v * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.normal = new THREE.BufferAttribute(new Float32Array(n * v * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.position);
    g.setAttribute('normal', this.normal);
    const uv = new Float32Array(n * v * 2),
      color = new Float32Array(n * v * 3);
    const index = new Uint32Array(n * shape.index.length);
    for (let k = 0; k < n; k++) {
      uv.set(shape.uvs, k * v * 2);
      for (let i = 0; i < v; i++)
        color.fill(1 - (Math.abs(shape.parts[i]) + (k % 3) * 4) * 0.004, (k * v + i) * 3, (k * v + i + 1) * 3); // the ink's part ids
      for (let i = 0; i < shape.index.length; i++) index[k * shape.index.length + i] = shape.index[i] + k * v;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.map = map;
    this.material = new THREE.MeshToonMaterial({
      map,
      gradientMap,
      color: tone,
      vertexColors: true,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.userData.noAO = true;
    if (!ink) this.mesh.layers.set(NO_INK_LAYER);
  }
  /**
   * Puts fish `k` at `p`, heading `way` (unit), `long` m, its body bent by `beat` (the tail's
   * phase), `swing` (how far, of its length) and `turn` (the curve of its way).
   */
  put(k, p, way, long, beat, swing, turn, waves = 1.1) {
    const { positions: P, normals: N, parts } = this.shape;
    const out = this.position.array,
      nor = this.normal.array;
    const flat = Math.hypot(way.x, way.z) || 1e-4;
    // forward, up and side
    const [sx, sz] = [-way.z / flat, way.x / flat];
    const [ux, uy, uz] = [-way.y * sz * -1, 0, 0]; // (set below)
    (void ux, uy, uz);
    const upx = sz * way.y * -1 * -1,
      upz = -sx * way.y;
    // up = side x forward
    const Ux = 0 * way.z - sz * way.y,
      Uy = sz * way.x - sx * way.z,
      Uz = sx * way.y - 0 * way.x;
    (void upx, upz);
    let o = k * this.v * 3;
    for (let i = 0; i < this.v; i++, o += 3) {
      const x = P[i * 3],
        y = P[i * 3 + 1];
      let z = P[i * 3 + 2];
      const back = 0.5 - x; // 0 at the nose, about 1 at the tail
      const size = swing * (0.12 + 0.88 * back * back);
      const a = beat - back * waves * Math.PI * 2;
      const part = parts[i];
      if (Math.abs(part) === 3) z += Math.sign(part) * Math.abs(z) * 0.35 * Math.sin(beat * 0.5); // its breast fins row
      const side = z + size * Math.sin(a) + turn * (x * x - 0.08);
      const slope = -size * Math.cos(a) * waves * Math.PI * -2 + 2 * turn * x - swing * 1.76 * back * Math.sin(a);
      const X = x * long,
        Y = y * long,
        Z = side * long;
      out[o] = p.x + way.x * X + Ux * Y + sx * Z;
      out[o + 1] = p.y + way.y * X + Uy * Y;
      out[o + 2] = p.z + way.z * X + Uz * Y + sz * Z;
      // the normal turned with the bend
      const c = 1 / Math.hypot(1, slope),
        s = slope * c;
      const nx = N[i * 3] * c - N[i * 3 + 2] * s,
        ny = N[i * 3 + 1],
        nz = N[i * 3] * s + N[i * 3 + 2] * c;
      nor[o] = way.x * nx + Ux * ny + sx * nz;
      nor[o + 1] = way.y * nx + Uy * ny;
      nor[o + 2] = way.z * nx + Uz * ny + sz * nz;
    }
  }
  /** Draws the first `n` of them, all put since the last call. */
  done(n = this.n) {
    this.mesh.visible = n > 0;
    this.mesh.geometry.setDrawRange(0, n * this.shape.index.length);
    for (const a of [this.position, this.normal]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * this.v * 3);
      a.needsUpdate = n > 0;
    }
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.map.dispose();
  }
}

/**
 * Returns { group, update(t, level, outside, places, look), dispose() }: the water's height in the room
 * and out. `places`: what they go round ([x, y, z, reach]). `look`: { fish (times the design's number,
 * 0 .. MOST), crocodile }.
 */
export function createFish({ gradientMap }) {
  const group = new THREE.Group();
  group.name = 'fish';
  const rand = mulberry32(77);
  const big = FISH.concat(
    Array.from({ length: FISH.length * (MOST - 1) }, (_, i) => ({
      way: i % WAYS.length,
      long: 0.42 + 0.34 * rand(),
      speed: FISH.find((f) => f.way === i % WAYS.length).speed,
      at: 0.13 + 0.61803 * i + 0.05 * rand(),
      off: [0.24 * (rand() - 0.5), 0.3 * (rand() - 0.5), 0.24 * (rand() - 0.5)],
    })),
  );
  const carps = new School(carp(), big.length, picture(512, 256, paintCarp), { gradientMap, ink: true });
  const count = SHOALS.reduce((n, s) => n + s.n, 0);
  const barbs = new School(barb(), count * MOST, picture(128, 64, paintBarb), { gradientMap, ink: false });
  const croc = new School(crocodile(), 1, picture(512, 128, paintCrocodile), {
    gradientMap,
    ink: true,
    tone: '#77775f',
  });
  group.add(carps.mesh, barbs.mesh, croc.mesh);
  const small = mulberry32(77);
  const shoal = Array.from({ length: MOST }, (_, more) => more).flatMap((more) =>
    SHOALS.flatMap((s) => shoalOf(s, small, more)),
  );
  function shoalOf(s, rand, more) {
    return Array.from({ length: s.n }, () => ({
      s,
      off: new THREE.Vector3((rand() - 0.5) * 2, (rand() - 0.5) * 1.3, (rand() - 0.5) * 2).multiplyScalar(
        0.26 + 0.14 * more,
      ),
      late: rand() * 0.9,
      long: 0.075 + 0.04 * rand(),
      beat: rand() * 7,
    }));
  }
  const [p, q, way, r] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const lengths = WAYS.map((w) => w.getLength());
  const crocLength = CROC_WAY.getLength();
  // Round what floats: pushed out of a ball about each piece, softly.
  const around = (v, places) => {
    for (const s of places) {
      r.set(v.x - s.x, (v.y - s.y) * 0.8, v.z - s.z);
      const d = r.length();
      if (d < s.w && d > 1e-4) v.addScaledVector(r, ((s.w - d) / d) * 0.9);
    }
    return v;
  };
  const wander = (s, t, out) => {
    const a = (t + s.late) * s.round;
    return out.set(
      s.centre[0] + s.roam[0] * Math.sin(a) + 0.12 * Math.sin(a * 2.7),
      s.centre[1] + s.roam[1] * Math.sin(a * 1.6 + 1),
      s.centre[2] + s.roam[2] * Math.cos(a * 0.8 + 0.4 * Math.sin(a)),
    );
  };
  return {
    group,
    update(t, level, outside, places, { fish = 1, crocodile: seen = true } = {}) {
      group.visible = level > -0.3;
      if (!group.visible) return;
      // They keep under the water: while it is still shallow they swim low, and squeezed in at the floor they wait outside.
      const under = (v, room) => {
        v.y = Math.min(v.y, level - room);
        return v;
      };
      const waits = (shown) => smooth(level, 0.35, shown);
      const [bigs, smalls] = [FISH.length, count].map((n) => Math.round(n * Math.min(fish, MOST)));
      big.slice(0, bigs).forEach((f, k) => {
        const u = f.at + (t * f.speed) / lengths[f.way];
        const curve = WAYS[f.way];
        const at = (w, out) => {
          curve.getPointAt(((w % 1) + 1) % 1, out);
          out.x += f.off[0];
          out.y += f.off[1];
          out.z += f.off[2];
          return under(around(out, places), 0.14);
        };
        at(u, p);
        at(u + 0.12 / lengths[f.way], q);
        way.subVectors(q, p).normalize();
        at(u + 0.4 / lengths[f.way], q);
        q.sub(p).normalize();
        const turn = clamp((way.x * q.z - way.z * q.x) * 0.9, -0.35, 0.35);
        carps.put(k, p, way, f.long * Math.max(waits(0.8), 1e-3), t * 4.2 + k * 2, 0.055, turn);
      });
      carps.done(bigs);
      shoal.slice(0, smalls).forEach((f, k) => {
        const lag = t - f.late;
        const swirl = (w, out) => {
          wander(f.s, w, out).add(f.off);
          out.y += 0.03 * Math.sin(w * 1.3 + f.beat);
          out.x += 0.05 * Math.sin(w * 0.9 + f.beat * 2);
          return under(around(out, places), 0.1);
        };
        swirl(lag, p);
        swirl(lag + 0.25, q);
        way.subVectors(q, p);
        way.y *= 0.6;
        way.normalize();
        barbs.put(k, p, way, f.long * Math.max(waits(1), 1e-3), t * 11 + f.beat, 0.07, 0);
      });
      barbs.done(smalls);
      const u = (((((t - 2) * 0.55) / crocLength) % 1) + 1) % 1;
      CROC_WAY.getPointAt(u, p);
      p.y = Math.min(p.y, outside - 0.25);
      CROC_WAY.getTangentAt(u, way);
      croc.put(0, p, way, 4.3, t * 1.9, 0.075, 0, 0.85);
      croc.done(seen && outside > 0.9 ? 1 : 0);
    },
    dispose() {
      for (const s of [carps, barbs, croc]) s.dispose();
    },
  };
}
