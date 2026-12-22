// Where two shapes pass through each other: their triangles, tested pair by pair in a grid.
// Used by tests/roomClearance.test.mjs.

const CELL = 0.06; // m: the grid the triangles are looked up in
const EDGE = 1e-4; // a triangle's edge that only touches with its end does not count
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Where the segment from p to q goes through the triangle t, or null (Möller and Trumbore). */
function through(p, q, t) {
  const d = sub(q, p);
  const [e1, e2] = [sub(t[1], t[0]), sub(t[2], t[0])];
  const h = cross(d, e2);
  const a = dot(e1, h);
  if (Math.abs(a) < 1e-14) return null;
  const s = sub(p, t[0]);
  const u = dot(s, h) / a;
  if (u < 0 || u > 1) return null;
  const n = cross(s, e1);
  const v = dot(d, n) / a;
  if (v < 0 || u + v > 1) return null;
  const k = dot(e2, n) / a;
  return k > EDGE && k < 1 - EDGE ? p.map((x, i) => x + d[i] * k) : null;
}

const meet = (A, B) => {
  for (let i = 0; i < 3; i++) {
    const at = through(A[i], A[(i + 1) % 3], B) ?? through(B[i], B[(i + 1) % 3], A);
    if (at) return at;
  }
  return null;
};

/** The box round some triangles: [lowest corner, highest corner]. */
function boxOf(list) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const t of list)
    for (const p of t)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], p[k]);
        hi[k] = Math.max(hi[k], p[k]);
      }
  return [lo, hi];
}

/** Calls `visit` with each grid cell of the triangle's box that lies in `box` too. */
function eachCell(t, box, visit) {
  const [lo, hi] = boxOf([t]);
  const from = lo.map((v, k) => Math.floor(Math.max(v, box[0][k]) / CELL));
  const to = hi.map((v, k) => Math.floor(Math.min(v, box[1][k]) / CELL));
  for (let x = from[0]; x <= to[0]; x++)
    for (let y = from[1]; y <= to[1]; y++)
      for (let z = from[2]; z <= to[2]; z++) visit((x + 512) * 1048576 + (y + 512) * 1024 + z + 512);
}

/** A geometry's triangles, as lists of three points. `move(point)` changes a point first. */
export function trianglesOf(geometry, move = (p) => p) {
  const pos = geometry.attributes.position;
  const points = Array.from({ length: pos.count }, (_, i) => move([pos.getX(i), pos.getY(i), pos.getZ(i)]));
  const index = geometry.index?.array ?? points.keys();
  const list = Array.from(index, (i) => points[i]);
  return Array.from({ length: list.length / 3 }, (_, i) => list.slice(i * 3, i * 3 + 3));
}

/** The points where triangles of A go through triangles of B, one for each such triangle of A. */
export function crossings(A, B) {
  const [a, b] = [boxOf(A), boxOf(B)];
  const box = [a[0].map((v, k) => Math.max(v, b[0][k])), a[1].map((v, k) => Math.min(v, b[1][k]))]; // where they can meet
  const grid = new Map();
  for (const t of B)
    eachCell(t, box, (key) => {
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(t);
    });
  const out = [];
  for (const t of A) {
    const others = new Set();
    eachCell(t, box, (key) => grid.get(key)?.forEach((o) => others.add(o)));
    for (const o of others) {
      const at = meet(t, o);
      if (!at) continue;
      out.push(at);
      break;
    }
  }
  return out;
}
