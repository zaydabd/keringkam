// The shapes the room's joinery, carving, pots and cloth trim are made from: turned legs, bent and
// tapered members, sawn boards with a shaped edge, mouldings, and carving in relief (straps,
// leaves, flowers and curling tendrils, the sulur of Malay carving). Sizes in metres. Every shape
// carries position, normal, uv (metres, the grain along the piece) and an index, so the Builder
// can merge any of them.

import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { indexed } from './builder.js';

const TAU = Math.PI * 2;
const ss = THREE.MathUtils.smoothstep;

/** Several shapes as one part: one tint, and no ink seams between its pieces. */
export function join(list) {
  const g = mergeGeometries(list);
  for (const x of list) x.dispose();
  return g;
}

/** Turns every triangle over (a mirrored or inside-out shape). */
export function flip(g) {
  const a = g.index.array;
  for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
  return g;
}

/** The volume a shape encloses, negative when its faces look inwards. */
function volume(g) {
  const p = g.attributes.position;
  const ix = g.index.array;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let v = 0;
  for (let i = 0; i < ix.length; i += 3) {
    a.fromBufferAttribute(p, ix[i]);
    b.fromBufferAttribute(p, ix[i + 1]);
    c.fromBufferAttribute(p, ix[i + 2]);
    v += a.dot(b.cross(c));
  }
  return v / 6;
}

/**
 * A skin over `rings`, lists of [x, y, z] with the same number of points each. `closed`: each ring
 * joins up with itself. `caps`: flat ends. `grain` is the way the wood runs: 'path' (from ring to
 * ring) or 'ring'. `face` turns an open skin to look that way ([x, y, z]); a closed one looks out.
 */
export function loft(rings, { closed = true, caps = false, grain = 'path', face = null } = {}) {
  const n = rings[0].length;
  const cols = closed ? n + 1 : n;
  const position = [];
  const uv = [];
  const index = [];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let along = 0;
  rings.forEach((ring, j) => {
    if (j) along += dist(ring[0], rings[j - 1][0]);
    let round = 0;
    for (let i = 0; i < cols; i++) {
      const p = ring[i % n];
      if (i) round += dist(p, ring[i - 1]);
      position.push(...p);
      uv.push(...(grain === 'path' ? [along, round] : [round, along]));
      if (j && i) {
        const d = j * cols + i;
        index.push(d - cols - 1, d - cols, d - 1, d - cols, d, d - 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  if (closed ? volume(g) < 0 : false) flip(g);
  g.computeVertexNormals();
  const normal = g.attributes.normal;
  if (closed)
    // the two copies of the seam share one normal
    for (let j = 0; j < rings.length; j++) {
      const [a, b] = [j * cols, j * cols + n];
      const m = new THREE.Vector3().fromBufferAttribute(normal, a);
      m.add(new THREE.Vector3().fromBufferAttribute(normal, b)).normalize();
      normal.setXYZ(a, m.x, m.y, m.z);
      normal.setXYZ(b, m.x, m.y, m.z);
    }
  if (face) {
    let d = 0;
    for (let i = 0; i < normal.count; i++)
      d += normal.getX(i) * face[0] + normal.getY(i) * face[1] + normal.getZ(i) * face[2];
    if (d < 0) {
      flip(g);
      g.computeVertexNormals();
    }
  }
  if (!caps) return g;
  const ends = [rings[0], rings[rings.length - 1]].map((ring, e) => {
    const mid = [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / n);
    const next = e ? rings[rings.length - 2] : rings[1];
    const out = [0, 1, 2].map((k) => ring.reduce((s, p, i) => s + p[k] - next[i][k], 0));
    return loft([ring, ring.map(() => mid)], { closed: true, face: out });
  });
  return join([g, ...ends]);
}

/** A rectangle's outline with rounded corners, from half sizes: [[a, b], ...]. */
export function roundRect(ha, hb, r, seg = 2) {
  const out = [];
  for (const [sa, sb, from] of [
    [1, 1, 0],
    [-1, 1, 1],
    [-1, -1, 2],
    [1, -1, 3],
  ])
    for (let k = 0; k <= seg; k++) {
      const a = ((from + k / seg) * Math.PI) / 2;
      out.push([sa * (ha - r) + Math.cos(a) * r, sb * (hb - r) + Math.sin(a) * r]);
    }
  return out;
}

/** Points along a smooth curve through `pts` (any dimension), n + 1 of them. */
export function smooth(pts, n) {
  const at = (i) => pts[Math.min(pts.length - 1, Math.max(0, i))];
  return Array.from({ length: n + 1 }, (_, k) => {
    const s = (k / n) * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(s));
    const t = s - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return b.map(
      (_, q) =>
        (2 * b[q] +
          (c[q] - a[q]) * t +
          (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t +
          (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t) /
        2,
    );
  });
}

/**
 * A member bent in the y-z plane: `path` is [[y, z], ...], and `section(t)` its outline there
 * ([x, thickness] pairs, as roundRect gives), t from 0 to 1 along it.
 */
export function bent(path, section) {
  const rings = path.map(([y, z], k) => {
    const [ya, za] = path[Math.max(0, k - 1)];
    const [yb, zb] = path[Math.min(path.length - 1, k + 1)];
    const len = Math.hypot(yb - ya, zb - za) || 1;
    const [ny, nz] = [-(zb - za) / len, (yb - ya) / len];
    return section(k / (path.length - 1)).map(([a, b]) => [a, y + ny * b, z + nz * b]);
  });
  return loft(rings, { caps: true });
}

/** A turned part standing on y = 0: `profile` is [[radius, y], ...] from the bottom up. */
export function turned(profile, segs = 12) {
  const g = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-5), y)),
    segs,
  );
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const R = Math.max(...profile.map(([r]) => r));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getY(i), uv.getX(i) * TAU * R);
  return g;
}

/** Normals smooth over gentle bends and hard over sharp ones. */
export function crisp(g, angle = 0.7) {
  const out = indexed(toCreasedNormals(g, angle));
  if (out !== g) g.dispose();
  return out;
}

/** A board sawn to `outline` ([[x, y], ...]) in the x-y plane, `depth` thick about z = 0, its edges eased. */
export function sawn(outline, depth, ease = 0.003) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * ease,
    bevelEnabled: true,
    bevelThickness: ease,
    bevelSize: ease,
    bevelOffset: -ease,
    bevelSegments: 1,
  });
  g.translate(0, 0, ease - depth / 2);
  const out = crisp(g);
  const pos = out.attributes.position;
  for (let i = 0; i < pos.count; i++) out.attributes.uv.setXY(i, pos.getX(i), pos.getY(i));
  return out;
}

/** A straight moulding `length` long about x = 0: `profile` is its face, [[y, z], ...]. */
export function moulding(profile, length) {
  const end = (x) => profile.map(([y, z]) => [x, y, z]);
  return crisp(loft([end(-length / 2), end(length / 2)], { closed: false, face: [0, 0, 1] }));
}

/** Four mouldings mitred into a frame round w x h, in the x-y plane: `profile` is [[inset, z], ...] from the outside in. */
export function mitredFrame(w, h, profile) {
  const side = (along, across) =>
    loft(
      [-1, 1].map((s) => profile.map(([i, z]) => [s * (along / 2 - i), across / 2 - i, z])),
      { closed: false, face: [0, 0.3, 1] },
    );
  return join([0, 1, 2, 3].map((k) => crisp(side(k % 2 ? h : w, k % 2 ? w : h)).rotateZ((k * Math.PI) / 2)));
}

/** A slab's moulded edge round a w x d rectangle lying flat: `profile` is [[inset, y], ...] from below, out and over the top. */
export function slabEdge(w, d, profile, corner = 0.014) {
  return loft(
    profile.map(([inset, y]) =>
      roundRect(w / 2 - inset, d / 2 - inset, Math.max(0.001, corner - inset * 0.3), 3).map(([x, z]) => [x, y, z]),
    ),
    { grain: 'ring' },
  );
}

// --- Relief ------------------------------------------------------------------------------------------

/** Cross-sections of a carved stroke: [across, height] shares, from one edge to the other. */
const SECTIONS = {
  strap: [
    [1, 0],
    [0.7, 1],
    [-0.7, 1],
    [-1, 0],
  ],
  ridge: [
    [1, 0],
    [0, 1],
    [-1, 0],
  ], // for fine stems: half the triangles of round
  round: [
    [1, 0],
    [0.62, 0.8],
    [0, 1],
    [-0.62, 0.8],
    [-1, 0],
  ],
  leaf: [
    [1, 0],
    [0.62, 1],
    [0, 0.5],
    [-0.62, 1],
    [-1, 0],
  ], // two lobes and a sunk midrib
};

/**
 * A stroke carved along `pts` ([[x, y], ...]) in the x-y plane, facing +z: `width(t)` its half
 * width, `height(t)` how far it stands up, `lift(t)` the ground it stands on, `back` how far its
 * sides go down behind (pierced work). `closed` joins its ends.
 */
export function stroke(pts, { width, height, section = 'round', lift = () => 0, back = 0, closed = false }) {
  const n = pts.length;
  const list = closed ? [...pts, pts[0]] : pts;
  const rings = list.map(([x, y], k) => {
    const before = closed ? pts[(k - 1 + n) % n] : pts[Math.max(0, k - 1)];
    const after = closed ? pts[(k + 1) % n] : pts[Math.min(n - 1, k + 1)];
    const a = [x - before[0], y - before[1]];
    const b = [after[0] - x, after[1] - y];
    const la = Math.hypot(...a);
    const lb = Math.hypot(...b);
    const ta = la > 1e-9 ? [a[0] / la, a[1] / la] : [b[0] / lb, b[1] / lb];
    const tb = lb > 1e-9 ? [b[0] / lb, b[1] / lb] : ta;
    let m = [ta[0] + tb[0], ta[1] + tb[1]];
    const lm = Math.hypot(...m) || 1;
    m = [m[0] / lm, m[1] / lm];
    const mitre = 1 / Math.max(0.6, m[0] * ta[0] + m[1] * ta[1]); // keeps the width through a corner
    const t = k / (list.length - 1);
    const [w, h, z] = [width(t) * mitre, height(t), lift(t)];
    const row = SECTIONS[section].map(([s, e]) => [x - m[1] * s * w, y + m[0] * s * w, z + e * h]);
    if (back) {
      const [p, q] = [row[0], row[row.length - 1]];
      row.unshift([p[0], p[1], z - back]);
      row.push([q[0], q[1], z - back]);
    }
    return row;
  });
  return loft(rings, { closed: false, face: [0, 0, 1] });
}

/** A carved leaf (or petal) from [x, y], `length` long towards `angle`, bending by `bend` radians. */
export function leaf([x, y], angle, length, half, height, { bend = 0, segs = 5, lift = 0, back = 0 } = {}) {
  const pts = [[x, y]];
  for (let k = 0; k < segs; k++) {
    const a = angle + bend * ((k + 0.5) / segs);
    const [px, py] = pts[k];
    pts.push([px + (Math.cos(a) * length) / segs, py + (Math.sin(a) * length) / segs]);
  }
  const swell = (t) => Math.sin(Math.PI * Math.pow(0.04 + 0.95 * t, 0.8));
  return stroke(pts, {
    width: (t) => half * Math.max(0.03, swell(t)),
    height: (t) => height * (0.35 + 0.65 * swell(t)),
    section: 'leaf',
    lift: () => lift,
    back,
  });
}

/** A low dome of radius r on the x-y plane, facing +z. */
export function boss(r, height, segs = 12) {
  const g = new THREE.SphereGeometry(r, segs, 2, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2);
  return g.scale(1, 1, height / r);
}

/** A carved flower (bunga) of radius r at [x, y]: a ring of petals round a boss. */
export function flower([x, y], r, height, { petals = 8, segs = 3, turn = 0, lift = 0, back = 0 } = {}) {
  const half = r * Math.sin(Math.PI / petals) * 0.88;
  const parts = Array.from({ length: petals }, (_, k) => {
    const a = turn + (k / petals) * TAU;
    return leaf([x + Math.cos(a) * r * 0.16, y + Math.sin(a) * r * 0.16], a, r * 0.84, half, height, {
      segs,
      lift,
      back,
    });
  });
  parts.push(boss(r * 0.27, height * 1.35).translate(x, y, lift));
  return join(parts);
}

/** A spiral round [x, y] from radius r0 in to r1, from angle a0 through `sweep` radians. */
export function curl([x, y], r0, r1, a0, sweep, n = 14) {
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n;
    const r = r0 + (r1 - r0) * Math.pow(t, 0.85);
    return [x + Math.cos(a0 + sweep * t) * r, y + Math.sin(a0 + sweep * t) * r];
  });
}

/**
 * A meandering tendril (sulur) from x = x0 to x1, `waves` half waves long: the stem winds about
 * mid(x), a curl grows into every hollow and a leaf from every crossing. `amp(x)` is how far it
 * reaches either way. `mirror` draws the same one on the other side of x = 0 too.
 */
export function tendril({ x0, x1, waves, mid, amp, width, height, mirror = false, back = 0, curlSegs = 10 }) {
  const step = (x1 - x0) / waves;
  const parts = [];
  const draw = (sx) => {
    const n = waves * 6;
    const wave = (x) => mid(x) + 0.62 * amp(x) * Math.sin(((x - x0) / step) * Math.PI);
    const stem = Array.from({ length: n + 1 }, (_, k) => {
      const x = x0 + ((x1 - x0) * k) / n;
      return [sx * x, wave(x)];
    });
    parts.push(
      stroke(stem, { width: (t) => width * (1 - 0.45 * t), height: () => height * 0.8, section: 'ridge', back }),
    );
    for (let k = 0; k < waves; k++) {
      const up = k % 2 ? 1 : -1; // the hollow is on the other side from the wave's crest
      const x = x0 + (k + 0.5) * step;
      const a = amp(x);
      const r = Math.min(0.42 * step, 0.72 * a);
      const c = [sx * x, mid(x) + up * 0.12 * a];
      const start = sx > 0 ? Math.PI : 0;
      parts.push(
        stroke(curl(c, r, r * 0.2, start, sx * up * -1 * Math.PI * 2.1, curlSegs), {
          width: (t) => width * (0.85 - 0.45 * t),
          height: () => height * 0.75,
          section: 'ridge',
          back,
        }),
        boss(r * 0.27, height, 6).translate(...c, 0),
      );
      const xe = x0 + (k + 1) * step * 0.985;
      const dir = up > 0 ? -1.05 : 1.05;
      parts.push(
        leaf([sx * xe, wave(xe)], sx > 0 ? -dir : Math.PI + dir, Math.min(step * 0.42, a * 0.85), width * 2.3, height, {
          bend: sx * dir * 0.8,
          segs: 3,
          back,
        }),
      );
    }
  };
  draw(1);
  if (mirror) draw(-1);
  return join(parts);
}

/** Wraps a relief made flat in the x-y plane round an upright axis: radius(y) is the pot's there. */
export function wrapRound(g, radius) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const r = radius(y);
    p.setXYZ(i, Math.sin(x / r) * (r + z), y, Math.cos(x / r) * (r + z));
  }
  g.computeVertexNormals();
  return g;
}

export { ss };
