// How a draped fabric hangs (house/fabricLoader.js): for each point, how far along the cloth it
// hangs from where it rests on its piece, and which side of the piece it is on. Pure shape; the
// wind (scene/wind/cloth.js) turns it into how far each point moves.
import { pieceDistance } from './drape.js';

/**
 * Per vertex of a fabric's mesh (world space): `along`, m along the cloth from the nearest point
 * where it rests (within `touch` m of a solid part of the piece `on`, house/drape.js; 0 where it
 * rests, and for a piece of cloth that touches nothing); `side`, where it is in the piece's own
 * frame (z, + into the room).
 */
export function clothHang(geometry, on, touch = 0.02) {
  const near = pieceDistance(on);
  const pos = geometry.attributes.position;
  const n = pos.count;
  // The cloth's points, joined where two copies sit at one place (a fold's layers meet its round).
  const id = new Int32Array(n);
  const at = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1000)}:${Math.round(pos.getY(i) * 1000)}:${Math.round(pos.getZ(i) * 1000)}`;
    if (!at.has(k)) at.set(k, at.size);
    id[i] = at.get(k);
  }
  const m = at.size;
  const xyz = new Float32Array(m * 3);
  for (let i = 0; i < n; i++) xyz.set([pos.getX(i), pos.getY(i), pos.getZ(i)], id[i] * 3);
  const links = Array.from({ length: m }, () => []);
  const index = geometry.index.array;
  for (let t = 0; t < index.length; t += 3) {
    for (const [a, b] of [
      [index[t], index[t + 1]],
      [index[t + 1], index[t + 2]],
      [index[t + 2], index[t]],
    ]) {
      const [p, q] = [id[a], id[b]];
      if (p === q) continue;
      const d = Math.hypot(xyz[p * 3] - xyz[q * 3], xyz[p * 3 + 1] - xyz[q * 3 + 1], xyz[p * 3 + 2] - xyz[q * 3 + 2]);
      links[p].push(q, d);
      links[q].push(p, d);
    }
  }
  // How far along the cloth each point hangs from where it touches (Dijkstra, from every touch).
  // In doubles: kept as floats, a sum a hair under the rounded value counted as shorter, and on a
  // grid's many paths of all but equal length the walk doubled at every step (the page froze).
  const far = new Float64Array(m).fill(Infinity);
  const local = new Float32Array(m); // where it is in the piece's own frame: z, + into the room
  const heap = [];
  const push = (d, p) => {
    heap.push([d, p]);
    for (let c = heap.length - 1; c > 0;) {
      const up = (c - 1) >> 1;
      if (heap[up][0] <= heap[c][0]) break;
      [heap[up], heap[c]] = [heap[c], heap[up]];
      c = up;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let c = 0; ;) {
        const l = 2 * c + 1,
          r = l + 1;
        let s = c;
        if (l < heap.length && heap[l][0] < heap[s][0]) s = l;
        if (r < heap.length && heap[r][0] < heap[s][0]) s = r;
        if (s === c) break;
        [heap[s], heap[c]] = [heap[c], heap[s]];
        c = s;
      }
    }
    return top;
  };
  for (let p = 0; p < m; p++) {
    const { distance, z } = near(xyz[p * 3], xyz[p * 3 + 1], xyz[p * 3 + 2]);
    local[p] = z;
    if (distance <= touch) {
      far[p] = 0;
      push(0, p);
    }
  }
  while (heap.length) {
    const [d, p] = pop();
    if (d > far[p]) continue;
    const l = links[p];
    for (let j = 0; j < l.length; j += 2) {
      const q = l[j],
        e = d + l[j + 1];
      if (e < far[q]) {
        far[q] = e;
        push(e, q);
      }
    }
  }
  const along = new Float64Array(n);
  const side = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = id[i];
    along[i] = Number.isFinite(far[p]) ? far[p] : 0; // a piece cut off from every touch: still
    side[i] = local[p];
  }
  return { along, side };
}
