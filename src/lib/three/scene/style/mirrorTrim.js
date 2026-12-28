// The Graphics panel's Reflection detail (settings/quality.js reflectDetail): fewer triangles in the
// river's mirror, nothing new drawn in their place (the user, 2026-12-15: "dont make new ones take
// out the items starting with the inside then out ... prioritize keep in what resembles the item; for
// the bridge get rid of most of the small poles and even big poles ... keep the column").
//
// Each mesh the mirror draws (MIRROR_LAYER) gets a mirror-only twin, its child: the same vertex data
// (shared, so the wind moves it the same) and material, and an index with only the triangles kept;
// the mesh itself leaves the mirror layer. The view is unchanged.
//
// Every triangle gets a score; one threshold over all of them keeps the slider's share:
// - a plant's (a leaf card): how far out from its clump's or copy's centre it
//   sits, towards the mirror's eye (the window's eye under the water): the inside and the back of
//   each clump go first, the front of its shell, which makes its shape, last: 0..1;
// - anything else, by how thick the piece it is part of is (its triangles joined by shared
//   corners): the middle of its triangles' widths (a triangle's height over its longest side; round a
//   pole that is its sides' width, so a thin pole or a frame of them scores low, a wall or a deck
//   high): thin poles, rails and ticks go first, the thicker poles after; a piece made of triangles
//   SOLID_FROM m wide or more, or a closed piece that thick (4 V / A: the bridge's column and its legs,
//   made of small triangles), is never cut (the deck, the banks, the buildings).
// Instanced meshes (the far grass, which has its own amount) are left as they are, and so are the trees'
// trunks: every preset keeps them, on top of the slider's share (the user, 2026-12-22: "make the
// refelections have trunks").
//
// After the cut, what never shows in the river goes from all of them, by the ready-made lists (stage/seenParts.js; setShown):
// it stands behind what is kept, so the picture is the same. The cut is worked out first and does not change by it.

import * as THREE from 'three';
import { disposeTwinGeometry } from '../shared/twinGeometry.js';
import { isSameForAll, weld } from '../../geometry/packGeometry.js';
import { keepParts, partCount, pickTriangles } from '../../geometry/parts.js';
import { sliceInstances } from '../../vegetation/leafInstances.js';

const SOLID_FROM = 0.5; // m: a piece whose triangles are this wide or more is kept whole (design choice)
const SOLID = 10; // its score: over any other
const THIN = 0.5; // the score of a piece just under SOLID_FROM: thinner ones less, below the plants' fronts
const SNAP = 1e3; // corners within 1 mm are one corner (flat-shaded meshes repeat them)
const PLANT = (g) => !!(g.attributes.centre || g.attributes.windRoot);

/** The reflection's own tree trunks (vegetation/stylised.js): on the mirror's layer only, and not leaves. */
const isTrunks = (mesh, layer) =>
  mesh.layers.mask === 1 << layer && !!mesh.geometry.attributes.windRoot && !mesh.geometry.isInstancedBufferGeometry;

const v = new THREE.Vector3(),
  c = new THREE.Vector3(),
  e = new THREE.Vector3();

/** Which of the points `xyz` (three numbers each) are the same: { ids: a number for each point, count: how many differ }. */
function samePoints(xyz) {
  const { from, to } = weld([new THREE.BufferAttribute(xyz, 3)]);
  return { ids: to, count: from.length };
}

/**
 * The scores of a geometry's triangles, in its index order; for leaves drawn as one shared card
 * (vegetation/leafInstances.js), of its leaves. `eye` in the mesh's own space.
 */
function scoresOf(g, eye) {
  const leaves = g.isInstancedBufferGeometry;
  const index = !leaves && g.index ? g.index.array : null;
  const n = leaves ? g.instanceCount : (index ? index.length : g.attributes.position.count) / 3;
  const at = (t, k) => (leaves ? t : index ? index[t * 3 + k] : t * 3 + k);
  const P = g.attributes.position;
  const score = new Float32Array(n);
  if (PLANT(g)) {
    const C = g.attributes.centre,
      R = g.attributes.windRoot;
    const rootOf = !C && isSameForAll(g, R) ? () => 0 : (t) => at(t, 0);
    // Its clump (one centre) or its copy (one root), and how far that one's farthest part sits out.
    const centres = new Float32Array(n * 3);
    for (let t = 0; t < n; t++) {
      if (C) c.fromBufferAttribute(C, at(t, 0));
      else c.set(R.getX(rootOf(t)), 0, R.getZ(rootOf(t)));
      c.toArray(centres, t * 3);
    }
    const clumps = samePoints(centres);
    const far = new Float64Array(clumps.count);
    const out = new Float32Array(n);
    for (let t = 0; t < n; t++) {
      // A card's corners share its point; any other triangle sits at its middle.
      if (C) v.fromBufferAttribute(P, at(t, 0));
      else
        v.fromBufferAttribute(P, at(t, 0))
          .add(c.fromBufferAttribute(P, at(t, 1)))
          .add(c.fromBufferAttribute(P, at(t, 2)))
          .divideScalar(3);
      if (C) c.fromBufferAttribute(C, at(t, 0));
      else c.set(R.getX(rootOf(t)), R.getY(rootOf(t)) + R.getW(rootOf(t)) * 0.5, R.getZ(rootOf(t)));
      const d = v.distanceTo(c);
      out[t] = d;
      far[clumps.ids[t]] = Math.max(far[clumps.ids[t]], d);
      e.copy(eye).sub(c).normalize();
      score[t] = d > 1e-6 ? v.sub(c).normalize().dot(e) : 0;
    }
    for (let t = 0; t < n; t++) score[t] = (score[t] * (out[t] / (far[clumps.ids[t]] || 1)) + 1) / 2; // 0 back and inside .. 1 front
    return score;
  }
  // Pieces: corners joined (union-find over snapped positions), then each piece's box.
  const snapped = new Int32Array(P.count * 3);
  for (let i = 0; i < P.count; i++)
    v.fromBufferAttribute(P, i)
      .multiplyScalar(SNAP)
      .round()
      .toArray(snapped, i * 3);
  const spots = samePoints(snapped);
  const corner = Int32Array.from({ length: n * 3 }, (_, i) => spots.ids[index ? index[i] : i]);
  const up = Int32Array.from({ length: spots.count }, (_, i) => i);
  const find = (a) => {
    while (up[a] !== a) a = up[a] = up[up[a]];
    return a;
  };
  for (let t = 0; t < n; t++) {
    const a = find(corner[t * 3]);
    for (let k = 1; k < 3; k++) {
      const b = find(corner[t * 3 + k]);
      if (a !== b) up[b] = a;
    }
  }
  // Each piece: its triangles' widths, its area and the volume it closes (signed tetrahedra from
  // the origin; for a closed piece 4 V / A is its thickness: a pole's diameter, a slab's twice its depth).
  const widths = new Map(),
    areas = new Map(),
    volumes = new Map();
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    d = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    a.fromBufferAttribute(P, at(t, 0));
    b.fromBufferAttribute(P, at(t, 1));
    d.fromBufferAttribute(P, at(t, 2));
    const longest = Math.max(a.distanceTo(b), b.distanceTo(d), d.distanceTo(a));
    const area = c.subVectors(b, a).cross(e.subVectors(d, a)).length() / 2;
    const r = find(corner[t * 3]);
    if (!widths.has(r)) widths.set(r, []);
    widths.get(r).push(longest > 0 ? (2 * area) / longest : 0);
    areas.set(r, (areas.get(r) ?? 0) + area);
    volumes.set(r, (volumes.get(r) ?? 0) + a.dot(c.crossVectors(b, d)) / 6);
  }
  // A piece is closed when each of its edges joins two triangles: only then does V mean anything.
  const edges = new Map();
  for (let t = 0; t < n; t++)
    for (let k = 0; k < 3; k++) {
      const i = corner[t * 3 + k],
        j = corner[t * 3 + ((k + 1) % 3)];
      const key = Math.min(i, j) * spots.count + Math.max(i, j);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  const open = new Set();
  for (const [key, count] of edges) if (count === 1) open.add(find(Math.floor(key / spots.count)));
  // A piece's thickness: its triangles' middle width (an open sheet: the ground, a wall, a tick), or
  // for a closed piece 4 V / A when larger (one made of small triangles: the bridge's column and its legs).
  const thick = new Map();
  for (const [r, list] of widths) {
    list.sort((x, y) => x - y);
    const w = Math.max(list[list.length >> 1], open.has(r) ? 0 : (4 * Math.abs(volumes.get(r))) / (areas.get(r) || 1));
    thick.set(r, w >= SOLID_FROM ? SOLID : (THIN * w) / SOLID_FROM);
  }
  for (let t = 0; t < n; t++) score[t] = thick.get(find(corner[t * 3]));
  return score;
}

/**
 * The mirror trim of the meshes under `root` drawn on `layer`, scored from `eye` ([x, y, z], world:
 * the mirror's eye). set(amount): 0..1 of the triangles kept (1: all, nothing changed). dirty(): a
 * mesh was added, shown, hidden, swapped or drawn in part (the other reflection settings): update()
 * (called before each mirror render) works it out again; it returns whether it did. setShown(parts): what shows in the
 * mirror (stage/seenParts.js `mirrored`), once, before anything is drawn. copies(): the twins, for the script that makes
 * those lists: [{ mesh, twin, parts }], the mesh's parts each twin draws, in its order. Returns { set, setShown, dirty, update, copies, stats, dispose }.
 */
export function createMirrorTrim(root, { layer, eye }) {
  const E = new THREE.Vector3(...eye);
  const recs = new Map(); // mesh → { mesh, source, score, from, to, twin }
  let shown = new Map(); // mesh → for each of its parts, whether it shows in the mirror; the rest are drawn whole
  let amount = 1;
  let threshold = 0; // the least score kept
  let due = true;
  const stats = { meshes: 0, triangles: 0, kept: 0, ms: 0 };

  /** Whether a mesh in the mirror is drawn there by a twin; the others (see the top) draw themselves. */
  const takesTwin = (o) =>
    !o.isInstancedMesh &&
    !!o.geometry?.attributes.position &&
    !Array.isArray(o.material) &&
    !o.geometry.groups.length &&
    !isTrunks(o, layer);
  const scan = () => {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.userData.mirrorTwin || recs.has(o) || !o.layers.isEnabled(layer) || !takesTwin(o)) return;
      if (amount < 1 || shown.has(o)) recs.set(o, { mesh: o, source: null, score: null, from: 0, to: 0, twin: null });
    });
  };
  /** The parts of a mesh its twin draws. */
  const keptParts = ({ mesh, score, from, to }) => {
    const shows = shown.get(mesh);
    const list = [];
    for (let t = from; t < to; t++) if ((!score || score[t] >= threshold) && (!shows || shows[t])) list.push(t);
    return list;
  };
  /** A mesh's twin, its geometry still empty: its child, so in its place and hidden with it. */
  const addTwin = (mesh) => {
    const twin = new THREE.Mesh(new THREE.BufferGeometry(), mesh.material);
    twin.name = `${mesh.name} (mirror trim)`;
    twin.userData.mirrorTwin = true;
    twin.layers.set(layer);
    twin.castShadow = false;
    twin.receiveShadow = mesh.receiveShadow;
    twin.onBeforeRender = mesh.onBeforeRender;
    twin.frustumCulled = mesh.frustumCulled;
    mesh.add(twin);
    return twin;
  };
  const restore = () => {
    for (const rec of recs.values()) {
      rec.mesh.layers.enable(layer);
      if (rec.twin) rec.twin.visible = false;
    }
  };
  const update = () => {
    if (!due) return;
    due = false;
    const t0 = performance.now();
    if (amount >= 1 && !shown.size) {
      restore();
      Object.assign(stats, { kept: stats.triangles, ms: 0 });
      return;
    }
    scan();
    // Each mesh's scores (again if its geometry was swapped), over the part it draws now.
    const all = [];
    let total = 0;
    for (const [mesh, rec] of recs) {
      if (!mesh.parent) {
        disposeTwinGeometry(rec.twin?.geometry, rec.source);
        recs.delete(mesh);
        continue;
      }
      const g = mesh.geometry;
      if (rec.source !== g) {
        // A geometry whose page copy is gone (vegetation/stylised.js release) cannot be scored: its twin stays.
        if (!g.attributes.position.array) continue;
        rec.source = g;
        rec.score = amount < 1 ? scoresOf(g, mesh.worldToLocal(E.clone())) : null; // whole: nothing to choose
      }
      const n = partCount(mesh);
      const leaves = g.isInstancedBufferGeometry; // a leaf is a card of 2 triangles
      const from = leaves ? 0 : Math.floor(g.drawRange.start / 3),
        to = leaves
          ? Math.min(n, g.instanceCount)
          : Math.min(n, Math.floor((g.drawRange.start + Math.min(g.drawRange.count, n * 3)) / 3));
      rec.from = from;
      rec.to = to;
      let visible = true;
      for (let p = mesh; p; p = p.parent) if (!p.visible) visible = false;
      if (!visible) continue;
      total += (to - from) * (leaves ? 2 : 1);
      if (!rec.score) continue;
      all.push(rec.score.subarray(from, to));
      if (leaves) all.push(rec.score.subarray(from, to));
    }
    // The threshold: the score of the last triangle kept, the best first.
    if (amount < 1) {
      const keep = Math.round(total * amount);
      const merged = new Float32Array(total);
      let o = 0;
      for (const s of all) {
        merged.set(s, o);
        o += s.length;
      }
      merged.sort();
      threshold = keep > 0 ? Math.min(SOLID, merged[total - keep]) : SOLID;
    }
    let kept = 0;
    for (const [mesh, rec] of recs) {
      const g = mesh.geometry;
      if (rec.source !== g) continue; // not scored (its page copy is gone): as it was
      if (g.isInstancedBufferGeometry) {
        if (!g.attributes.position.array) continue; // its leaves can no longer be copied: the twin stays as it was
        const list = keptParts(rec);
        kept += list.length * 2;
        if (rec.twin) disposeTwinGeometry(rec.twin.geometry, rec.twinSource);
        rec.twin ??= addTwin(mesh);
        rec.twin.geometry = sliceInstances(g, list);
        rec.twinSource = g;
        rec.twin.visible = list.length > 0;
        mesh.layers.disable(layer);
        continue;
      }
      const list = keptParts(rec);
      kept += list.length;
      rec.twin ??= addTwin(mesh);
      const geo = rec.twin.geometry;
      for (const name of Object.keys(geo.attributes)) if (!g.attributes[name]) geo.deleteAttribute(name);
      for (const [name, attr] of Object.entries(g.attributes)) geo.setAttribute(name, attr);
      geo.setIndex(pickTriangles(g, list));
      if (!g.boundingSphere) g.computeBoundingSphere();
      geo.boundingSphere = g.boundingSphere.clone();
      rec.twin.visible = list.length > 0;
      mesh.layers.disable(layer);
    }
    Object.assign(stats, { meshes: recs.size, triangles: total, kept, ms: Math.round(performance.now() - t0) });
  };
  return {
    stats,
    set(next) {
      if (next === amount) return;
      amount = next;
      due = true;
    },
    dirty() {
      due = true;
    },
    setShown(parts) {
      shown = parts;
      due = true;
      for (const [mesh, shows] of shown)
        if (!takesTwin(mesh))
          keepParts(
            mesh,
            [...shows.keys()].filter((part) => shows[part]),
          );
    },
    copies: () =>
      [...recs.values()].filter(({ twin }) => twin?.visible).map((rec) => ({ ...rec, parts: keptParts(rec) })),
    update() {
      const was = due;
      update();
      return was;
    },
    dispose() {
      for (const rec of recs.values()) {
        rec.twin?.removeFromParent();
        disposeTwinGeometry(rec.twin?.geometry, rec.source);
      }
    },
  };
}
