// `?flora=stylised`: the approved stylised plants (vegetation/plants/*.js) stand at the proposed
// layout entries (house/garden/plants.js and riverside/plants.js) instead of the markers. Each entry gets one copy of its plant,
// based at the entry's `at`, turned by its `yaw` and scaled so its height matches the entry's
// (satin pothos, the table's Schismatoglottis and the bougainvillea keep their modelled size).
// The level of detail is picked once per copy, by its distance from `eye` against the plant's
// `switchAt` (the camera stays near the window, so a static pick is enough), unless the entry names its own `lod`. Copies of the same
// plant, seed and level are baked into one mesh per material, so each costs no extra draw call.
// Sizes, seeds and the bush's footprint are design choices, tuned by eye.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plant as kuchingTree } from './plants/kuchingTree.js';
import { plant as pedada } from './plants/pedada.js';
import { plant as nipah } from './plants/nipah.js';
import { plant as satinPothos } from './plants/satinPothos.js';
import { plant as aglaonema } from './plants/aglaonema.js';
import { plant as bougainvillea } from './plants/bougainvillea.js';
import { plant as schismatoglottis } from './plants/schismatoglottis.js';
import { createTree } from './tree.js';
import { FOLIAGE_SUN } from './celFoliage.js';

import { labelWind } from '../windLabel.js';
import { labelShadow } from '../shadowLabel.js';
/**
 * The `?flora=` flag: 'stylised' (the stylised plants, vegetation/stylised.js; the default, the user's
 * choice, 25 Nov 2026) or null (?flora=off).
 */
export function floraMode(params) {
  const f = params.get('flora') ?? 'stylised';
  return f === 'stylised' ? f : null;
}

// The oak bush preset (vegetation/tree.js) as a plant: one level of detail, used near and far.
/** A copy's place in the mirror's thinning (setMirrorAmount): 0..1, from where it stands. */
function copyRank(c) {
  const h = Math.sin(c.at[0] * 12.9898 + c.at[2] * 78.233) * 43758.5453;
  return h - Math.floor(h);
}

// `lite`: the same bush with fewer triangles, for the river's reflection (tree.js LITE).
const oakBush = { id: 'oakBush', label: 'Oak bush', lite: true, create: ({ seed, lite = false }) => createTree({ seed, kind: 'oakBush', lite }), switchAt: Infinity };

// Layout group → plant. Groups not listed (the rubber plant, trailing markers, grass, fern, the
// window vines that already exist) get nothing.
const PLANT_OF = [
  [/^proposed: rain tree/, kuchingTree], // the user's Kuching trees: rain tree, kapok, trumpet tree
  [/^proposed: pedada/, pedada],
  [/^proposed: nipah/, nipah],
  [/^proposed: Chinese evergreen \(floor\)$/, aglaonema],
  [/^proposed: Chinese evergreen \(table\)$/, schismatoglottis], // the user's choice: the Schismatoglottis on the table
  [/^proposed: satin pothos \((stand|ledge)\)$/, satinPothos],
  [/^proposed: bougainvillea/, bougainvillea], // outside the middle window (riverside/index.js)
  [/^proposed: step planting \(oak bush\)$/, oakBush], // by the Assembly's side stairs
  [/^proposed: near bank shrub/, oakBush], // our side's planted bank (riverside/nearLayout.js)
  [/^proposed: far bank bush/, oakBush], // the far bank planting plan (riverside/farBankPlan.js)
  [/^proposed: step planting \(bougainvillea\)$/, bougainvillea],
];
// Drawn at the size their session modelled them, not scaled to the entry's height. Scaling also
// scales the leaf and bract cards: the bougainvillea's 11 cm bracts (its session's own size) grew
// to 18 cm, which the user saw as roses too big.
const NATURAL_SIZE = new Set([satinPothos.id, schismatoglottis.id, bougainvillea.id]);
// Plants that bring their own pot: they stand on the named planter's base, and its box is not drawn.
const OWN_POT = [[/^proposed: Chinese evergreen \(table\)$/, /^proposed: table pot/]];
// A `faceEye` entry is turned so its lit side (the plants shade the side towards FOLIAGE_SUN
// lighter, in model space) faces the eye, give or take FACE_SPREAD radians (design choice).
const FACE_SPREAD = 0.35;
const SUN_YAW = Math.atan2(FOLIAGE_SUN.x, FOLIAGE_SUN.z);
const SEEDS = 5; // seeds per plant, reused round the copies: each a different branching and leaf spread
const POTHOS_SPACING = 0.35; // m between pothos along a ledge trough
// The Graphics panel's Tree leaves (setTrees): the fewest kept, and how much wider the kept cards
// may grow (1/sqrt of the share kept keeps the crown's cover; 2.2 is the lite tree's own, tree.js LITE).
export const TREE_LEAVES = { min: 0.25, grow: 2 };
const WIND_REACH = 1.5; // m: more than any plant's tip sways in the strongest wind (a generous guess; it only keeps more drawn)
/** A model key (`${id}|${seed}|${lod}|${leaves}`) of a far Kuching tree: its crown is blobs (farTree.js). */
const isBlob = (key) => key.startsWith('kuchingTree|') && key.split('|')[2] === 'far';

// How each vertex attribute moves with a copy: points, directions, or view-space card offsets
// (`corner`, in metres, which the model matrix does not scale); the wind's branch joints (a point
// and a length: scene/wind/).
const POINTS = ['position', 'centre'];
const DIRECTIONS = ['normal', 'proxyNormal', 'tanU', 'tanV', 'face', 'tangent'];
const SCALED = ['corner'];
const JOINTS = ['windLimb', 'windTwig'];

function bake(geometry, matrix, rotation, scale) {
  const g = geometry.clone();
  for (const [name, attr] of Object.entries(g.attributes)) {
    if (POINTS.includes(name)) attr.applyMatrix4(matrix);
    else if (DIRECTIONS.includes(name)) attr.applyMatrix3(rotation);
    else if (SCALED.includes(name)) for (let i = 0; i < attr.array.length; i++) attr.array[i] *= scale;
    else if (JOINTS.includes(name)) {
      // The joint moves with the copy (applyMatrix4 takes x, y, z of each); a length grows with it.
      // No branch (length 0) stays none.
      attr.applyMatrix4(matrix);
      for (let i = 3; i < attr.array.length; i += 4) {
        if (attr.array[i] === 0) attr.array.fill(0, i - 3, i);
        attr.array[i] *= scale;
      }
    } else continue;
    attr.needsUpdate = true;
  }
  return g;
}

/** Turns layout entries into copies: [{ plant, at, yaw, height, index }]. */
function copiesOf(entries, eye) {
  const out = [];
  entries.forEach((e, index) => {
    const plant = PLANT_OF.find(([re]) => re.test(e.group))?.[1];
    if (!plant) return;
    if (plant === satinPothos) {
      // A ledge trough is longer than one pothos: one every POTHOS_SPACING along it.
      const n = Math.max(1, Math.round(e.width / POTHOS_SPACING));
      for (let i = 0; i < n; i++) {
        const dx = (i - (n - 1) / 2) * (e.width / n);
        out.push({ plant, at: [e.at[0] + dx, e.at[1], e.at[2]], yaw: (index + i) * 2.1, height: e.height, squash: 1, index: index + i });
      }
      return;
    }
    const potRe = OWN_POT.find(([re]) => re.test(e.group))?.[1];
    const pot = potRe && entries.find((p) => p.kind === 'planter' && potRe.test(p.group));
    const at = pot ? [e.at[0], pot.at[1], e.at[2]] : e.at;
    let yaw = e.yaw ?? index * 2.1;
    if (e.faceEye && eye) yaw = Math.atan2(eye[0] - at[0], eye[2] - at[2]) - SUN_YAW + (((yaw % 1) + 1) % 1 - 0.5) * 2 * FACE_SPREAD;
    out.push({ plant, at, yaw, height: e.height, squash: e.squash ?? 1, index, lod: e.lod, leaves: e.leaves, seed: e.seed, group: e.group });
  });
  return out;
}

/**
 * The plants for `entries`, plus a plain box for each planter entry (except the rubber plant's
 * pot: that plant was cancelled). `eye` picks each copy's level (null: all near). `layer` is
 * enabled on every mesh (the river's mirror). `shadow`: the lights the plants and pots cast for
 * (shadowLabel.js; none when not given): a leaf's shadow takes its card's shape and the wind's
 * move from its own material (scene/stage/shadows.js). `chunk` (m, 0 = off): copies baked per square
 * of that size instead of all in one mesh, so the ones out of view can be skipped. Returns { group, stats, placed, dispose }; `placed`
 * lists each copy as { kind: 'plant', id, at, height, radius } (m; the radius is its widest half).
 * `trees` ({ ids, from: [x, z], keep(copy) }, or null): the Graphics panel's tree settings for the
 * plants in `ids` that have a lite version (setTrees, below): their near copies also get a lite
 * copy in the view, and copies are kept in order of their distance from `from`, the ones `keep`
 * names first (always full). `trees.liteFar(copy, seed)`: a copy that would be far (a blob crown)
 * is drawn instead with the plant's lite version, a whole tree (the pink trumpet trees, 2026-12-09).
 */
export function buildFloraStylised(entries, { eye = null, layer, potColour = 'white', shadow = null, chunk = 0, trees = null } = {}) {
  const root = new THREE.Group();
  root.name = 'flora-stylised';
  if (shadow) labelShadow(root, shadow);
  const models = new Map(); // `${id}|${seed}|${lod}|${leaves}` → { result, height, list: [copy] }
  const eyeV = eye && new THREE.Vector3(...eye);
  for (const c of copiesOf(entries, eye)) {
    const lod = c.lod ?? (eyeV && eyeV.distanceTo(new THREE.Vector3(...c.at)) > c.plant.switchAt ? 'far' : 'near'); // an entry's own `lod` wins
    const seed = c.seed ?? 1 + (c.index % SEEDS); // an entry's own `seed` wins (it picks a Kuching tree's design)
    const liteFar = lod === 'far' && !!c.plant.lite && !!trees?.liteFar?.(c, seed);
    const key = liteFar ? `${c.plant.id}|${seed}|near|${c.leaves ?? 1}|lite` : `${c.plant.id}|${seed}|${lod}|${c.leaves ?? 1}`;
    if (!models.has(key)) {
      // `leaves`: a factor on the leaf clumps' size, where the plant takes one. A liteFar copy: the
      // lite tree, in the view and the mirror alike (no second copy).
      const result = liteFar ? c.plant.create({ seed, lod: 'near', leaves: c.leaves, lite: true }) : c.plant.create({ seed, lod, leaves: c.leaves });
      result.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(result.group);
      // With a mirror layer, a plant that has a lite version (fewer triangles, kuchingTree.js) shows
      // that one in the mirror and its full one only in the view: the river's reflection is
      // blurred by its ripples (the user's ask, 2026-12-08).
      const tuned = !!trees && trees.ids.includes(c.plant.id) && !!c.plant.lite && lod === 'near' && !liteFar;
      const lite = (layer != null || tuned) && c.plant.lite && !liteFar ? c.plant.create({ seed, lod, leaves: c.leaves, lite: true }) : null;
      models.set(key, { result, lite, tuned, top: box.max.y, spread: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2, list: [] });
    }
    models.get(key).list.push(c);
  }

  const disposables = [];
  const stats = { copies: {}, triangles: 0, liteTriangles: 0, meshes: 0 };
  // Where each copy stands and how big it is (the blend's shadows, scene/style/blend.js).
  const placed = [];
  for (const [key, { top, spread, list }] of models) {
    const id = key.split('|')[0];
    for (const c of list) {
      const s = NATURAL_SIZE.has(id) ? 1 : c.height / top;
      // `blob`: a far Kuching tree (its crown low-poly blobs, farTree.js), which setBlobs can hide.
      placed.push({ kind: 'plant', id, at: [...c.at], height: top * s, radius: spread * s * c.squash, ...(isBlob(key) && { blob: true }) });
    }
  }
  const mirrorMeshes = [];
  const blobMeshes = []; // the far Kuching trees' meshes, the view's and the mirror's (setBlobs)
  let blobsOn = true;
  // The tree settings' meshes (setTrees): { mesh, lite, dists, ends, leaf: { index, corner, rank } | null }.
  const treeMeshes = [];
  const from = trees && new THREE.Vector2(...trees.from);
  // A copy's place in the full-detail order: the kept ones first (-1), then by distance (m).
  const reach = (c) => (trees.keep?.(c) ? -1 : from.distanceTo(new THREE.Vector2(c.at[0], c.at[2])));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), rot = new THREE.Matrix3();
  for (const [key, { result, lite, tuned, top, list }] of models) {
    const [id, , lod] = key.split('|');
    const label = `${id} ${lod}${key.endsWith("|lite") ? " lite" : ""}`;
    stats.copies[label] = (stats.copies[label] ?? 0) + list.length;
    // [part, where it shows]: 'both' (the view, and the mirror layer when given), 'view' or 'mirror'.
    const parts = [];
    result.group.traverse((o) => o.isMesh && parts.push([o, lite && layer != null ? 'view' : 'both']));
    lite?.group.updateMatrixWorld(true);
    if (layer != null) lite?.group.traverse((o) => o.isMesh && parts.push([o, 'mirror']));
    // A tuned tree's lite copy in the view too: setTrees draws the far copies with it.
    if (tuned) lite.group.traverse((o) => o.isMesh && parts.push([o, 'viewLite']));
    // `chunk` > 0: the copies are baked per square of that many metres, so the camera skips the
    // squares out of its view (three.js culls whole meshes) and the room's walls can hide some
    // (stage/viewCull.js). 0: one mesh for all the copies.
    const cells = new Map();
    for (const c of list) {
      const cell = chunk > 0 ? `${Math.floor(c.at[0] / chunk)},${Math.floor(c.at[2] / chunk)}` : '';
      if (!cells.has(cell)) cells.set(cell, []);
      cells.get(cell).push(c);
    }
    for (const [cell, cellList] of cells) for (const [part, shows] of parts) {
      // A mirror-only mesh lists its copies by their rank (copyRank), so setMirrorAmount can draw
      // the first part of it: the copies under the amount, the same few everywhere.
      // A tuned tree's view meshes list theirs nearest first (setTrees).
      const copies = shows === 'mirror' ? [...cellList].sort((a, b) => copyRank(a) - copyRank(b)) : tuned ? [...cellList].sort((a, b) => reach(a) - reach(b)) : cellList;
      const baked = copies.map((c) => {
        const s = NATURAL_SIZE.has(id) ? 1 : c.height / top;
        q.setFromAxisAngle(up, c.yaw);
        // `squash` narrows a copy across (x, z) without lowering it; card corners follow the height.
        m.compose(new THREE.Vector3(...c.at), q, new THREE.Vector3(s * c.squash, s, s * c.squash)).multiply(part.matrixWorld);
        rot.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q).multiply(new THREE.Matrix4().extractRotation(part.matrixWorld)));
        const g = bake(part.geometry, m, rot, s);
        // The copy's base and height, per vertex, for the wind (scene/wind/): copies baked into
        // one mesh each bend from their own base, and a copy's stems and leaves bend as one. A
        // plant in its own pot bends from `windBase` m up (its soil).
        const n = g.attributes.position.count;
        const root = new Float32Array(n * 4);
        const base = (c.plant.windBase ?? 0) * s;
        for (let i = 0; i < n; i++) root.set([c.at[0], c.at[1] + base, c.at[2], top * s - base], i * 4);
        g.setAttribute('windRoot', new THREE.BufferAttribute(root, 4));
        return g;
      });
      const ends = [];
      for (const g of baked) ends.push((ends.at(-1) ?? 0) + (g.index ? g.index.count : g.attributes.position.count));
      const geometry = baked.length > 1 ? mergeGeometries(baked) : baked[0];
      if (baked.length > 1) baked.forEach((g) => g.dispose());
      geometry.computeBoundingSphere();
      // The sphere holds the points only: camera-facing cards reach their corner's length past
      // their point, and the wind sways everything a little. Padded, so the camera's culling never
      // drops a mesh with a card or a swaying tip still in view.
      const corner = geometry.attributes.corner;
      let cardReach = 0;
      if (corner) for (let i = 0; i < corner.array.length; i++) cardReach = Math.max(cardReach, Math.abs(corner.array[i]));
      // A tuned tree's cards grow up to TREE_LEAVES.grow times as setTrees thins them.
      if (tuned) cardReach *= TREE_LEAVES.grow;
      geometry.boundingSphere.radius += cardReach * Math.SQRT2 + WIND_REACH;
      const mesh = new THREE.Mesh(geometry, part.material);
      mesh.name = `${key} ${part.name}${shows === 'mirror' ? ' (lite)' : ''}${cell ? ` [${cell}]` : ''}`;
      mesh.frustumCulled = true;
      if (shows === 'mirror') {
        mesh.layers.set(layer);
        mirrorMeshes.push({ mesh, ranks: copies.map(copyRank), ends, blob: isBlob(key) });
      }
      if (isBlob(key)) blobMeshes.push({ mesh, mirror: shows === 'mirror' });
      else if (shows === 'both' && layer != null) mesh.layers.enable(layer);
      if (tuned && shows !== 'mirror') {
        // Leaf cards (they have corners): each card a rank, so setTrees keeps the same ones everywhere.
        const leaf = corner && geometry.index ? {
          index: geometry.index.array.slice(),
          corner: corner.array.slice(),
          rank: Float32Array.from({ length: geometry.index.count / 6 }, (_, k) => {
            const h = Math.sin(k * 12.9898 + 4.1414) * 43758.5453;
            return h - Math.floor(h);
          }),
        } : null;
        treeMeshes.push({ mesh, lite: shows === 'viewLite', dists: copies.map(reach), ends, leaf });
      }
      root.add(mesh);
      disposables.push(geometry);
      // The view's lite copies of tuned trees are counted apart: setTrees draws a copy with one or the other.
      stats[shows === 'viewLite' ? 'liteTriangles' : 'triangles'] += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
      stats.meshes++;
    }
    disposables.push(result); // its materials (and its own geometries)
    if (lite) disposables.push(lite);
  }

  // Planters and the plant stand: plain boxes, the neutral grey of unglazed pots.
  const rubber = entries.find((e) => /rubber plant/.test(e.group));
  const ownPots = OWN_POT.filter(([re]) => entries.some((e) => re.test(e.group))).map(([, potRe]) => potRe);
  const pots = entries.filter((e) => e.kind === 'planter' && !(rubber && e.at[0] === rubber.at[0] && e.at[2] === rubber.at[2]) && !ownPots.some((re) => re.test(e.group)));
  if (pots.length) {
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mat = labelWind(new THREE.MeshStandardMaterial({ color: potColour, roughness: 0.9 }), 'still');
    const mesh = new THREE.InstancedMesh(geo, mat, pots.length);
    mesh.name = 'flora-stylised pots';
    pots.forEach((e, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(...e.at), q.setFromAxisAngle(up, e.yaw ?? 0), new THREE.Vector3(e.width, e.height, e.depth ?? e.width))));
    if (layer != null) mesh.layers.enable(layer);
    root.add(mesh);
    disposables.push(geo, mat);
    stats.meshes++;
  }
  /**
   * 0..1 of the lite copies drawn in the mirror (0: none): the Graphics panel's Reflected trees and
   * bushes. A copy shows while its rank is under the amount, so they thin out evenly. Plants without
   * a lite version (both the view and the mirror) stay.
   */
  let mirrorAmount = 1;
  const setMirrorAmount = (f) => {
    mirrorAmount = f;
    for (const { mesh, ranks, ends, blob } of mirrorMeshes) {
      let k = 0;
      while (k < ranks.length && ranks[k] < f) k++;
      mesh.geometry.setDrawRange(0, k ? ends[k - 1] : 0);
      mesh.visible = k > 0 && (!blob || blobsOn);
    }
  };
  /**
   * The Graphics panel's Blob trees (quality.js): off hides the far Kuching trees (blob crowns) in
   * the view and the mirror, and marks their `placed` entries hidden (the painted shadows skip
   * them: style/blend.js). Returns whether any changed.
   */
  const setBlobs = (on) => {
    if (on === blobsOn) return false;
    blobsOn = on;
    for (const { mesh, mirror } of blobMeshes) if (!mirror) mesh.visible = on;
    setMirrorAmount(mirrorAmount);
    for (const p of placed) if (p.blob) p.hidden = !on;
    return true;
  };
  /**
   * The Graphics panel's tree settings (quality.js): `fullUpTo` m from `trees.from`: the copies
   * nearer (and the kept ones) are drawn full, the rest with their lite copy; `leaves` 0..1 of
   * each tuned tree's leaf cards, the rest drawn bigger (card area / leaves, at most
   * TREE_LEAVES.grow times as wide) so the crowns stay covered. Returns the triangles drawn of
   * the tuned trees: { full, lite }.
   */
  const setTrees = ({ fullUpTo = Infinity, leaves = 1 } = {}) => {
    const keep = Math.min(1, Math.max(TREE_LEAVES.min, leaves));
    const grow = Math.min(TREE_LEAVES.grow, 1 / Math.sqrt(keep));
    const drawn = { full: 0, lite: 0 };
    for (const { mesh, lite, dists, ends: built, leaf } of treeMeshes) {
      const g = mesh.geometry;
      let ends = built;
      if (leaf) {
        // Each copy's cards, filtered by rank, written over the front of the index.
        const out = g.index.array;
        ends = [];
        let w = 0, r = 0;
        for (const end of built) {
          for (; r < end; r += 6) if (leaf.rank[r / 6] < keep) out.set(leaf.index.subarray(r, r + 6), (w += 6) - 6);
          ends.push(w);
        }
        g.index.needsUpdate = true;
        const corner = g.attributes.corner;
        for (let i = 0; i < corner.array.length; i++) corner.array[i] = leaf.corner[i] * grow;
        corner.needsUpdate = true;
      }
      let k = 0;
      while (k < dists.length && dists[k] <= fullUpTo) k++;
      const cut = k ? ends[k - 1] : 0, total = ends.at(-1) ?? 0;
      const [start, count] = lite ? [cut, total - cut] : [0, cut];
      g.setDrawRange(start, count);
      mesh.visible = count > 0;
      drawn[lite ? 'lite' : 'full'] += count / 3;
    }
    return drawn;
  };
  // The tuned copies' distances (m, the kept ones left out): the panel's slider spans these.
  const far = treeMeshes.flatMap((t) => t.dists).filter((d) => d >= 0);
  if (far.length) stats.treeReach = [Math.round(Math.min(...far)), Math.round(Math.max(...far))];
  setTrees();
  return { group: root, stats, placed, setMirrorAmount, setTrees, setBlobs, treeMeshes: treeMeshes.map((t) => t.mesh), dispose: () => disposables.forEach((d) => d.dispose()) };
}
