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
import { BRANCH_PX, cardGrowth, createTree } from './tree.js';
import { setFarFlecks } from './farTree.js';
import { FOLIAGE_SUN } from './celFoliage.js';
import { sliceInstances, toLeafInstances, trianglesOf } from './leafInstances.js';
import { joinMeshes } from './joinMeshes.js';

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
const oakBush = {
  id: 'oakBush',
  label: 'Oak bush',
  lite: true,
  create: ({ seed, lite = false, detail, low = false, tight = 0 }) =>
    createTree({ seed, kind: 'oakBush', lite, detail, low, tight }),
  switchAt: Infinity,
};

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
  [/^proposed: far bank bush/, oakBush], // the far bank planting plan (riverside/farBankPlan.js)
  [/^proposed: step planting \(bougainvillea\)$/, bougainvillea],
];
// Drawn at the size their session modelled them, not scaled to the entry's height. Scaling also
// scales the leaf and bract cards: the bougainvillea's 11 cm bracts (its session's own size) grew
// to 18 cm, which the user saw as roses too big.
const NATURAL_SIZE = new Set([satinPothos.id, schismatoglottis.id, bougainvillea.id]);
// Plants left out of the river's reflection (the user, 2026-12-15: "get rid of bougainvillea reflections").
const NO_MIRROR = new Set([bougainvillea.id]);
// Plants that bring their own pot: they stand on the named planter's base, and its box is not drawn.
const OWN_POT = [[/^proposed: Chinese evergreen \(table\)$/, /^proposed: table pot/]];
// A `faceEye` entry is turned so its lit side (the plants shade the side towards FOLIAGE_SUN
// lighter, in model space) faces the eye, give or take FACE_SPREAD radians (design choice).
const FACE_SPREAD = 0.35;
const SUN_YAW = Math.atan2(FOLIAGE_SUN.x, FOLIAGE_SUN.z);
const SEEDS = 5; // seeds per plant, reused round the copies: each a different branching and leaf spread
const POTHOS_SPACING = 0.35; // m between pothos along a ledge trough
const WIND_REACH = 1.5; // m: more than any plant's tip sways in the strongest wind (a generous guess; it only keeps more drawn)
// The Graphics panel's tree detail (setTrees): detail goes in steps of this much, so copies at the
// same step share one model.
const DETAIL_STEP = 0.2; // a tenth of the detail's range (-1..1), the slider's 10% steps
// Branch detail (setTrees): copies are grouped by distance in steps of this factor (20%), each step
// one model per design. A design choice: finer steps cost more models for a hardly seen change.
const BRANCH_BAND = 1.2;
/** A model key (`${id}|${seed}|${lod}|${leaves}`) of a far Kuching tree: its crown is blobs (farTree.js). */
const isBlob = (key) => key.startsWith('kuchingTree|') && key.split('|')[2] === 'far';

// How each vertex attribute moves with a copy: points, directions, or view-space card offsets
// (`corner`, in metres, which the model matrix does not scale); the wind's branch joints (a point
// and a length: scene/wind/).
const POINTS = ['position', 'centre'];
const DIRECTIONS = ['normal', 'proxyNormal', 'tanU', 'tanV', 'face', 'tangent'];
const SCALED = ['corner'];
const JOINTS = ['windLimb', 'windTwig'];
// Memory (the user, 2026-12-15: "settings should only be on save then you apply then reload the
// page ... we want to save memory"): the Graphics settings are applied once, at load. After that
// (release, below) nothing reads the baked plants' vertex data on the page again, so each mesh's
// copy is dropped once it is on the graphics card; only the index stays (the reflection's trim
// picks its triangles from it when the bridge arrives: style/mirrorTrim.js).
function dropArray(a) {
  a.gpuBytes = a.array.byteLength; // for the measuring scripts (research/memory/)
  a.array = null;
}
// Compact plant data (quality.js compactPlants): how each attribute is packed. Directions in -1..1
// as signed bytes; colour and shade in 0..1 as bytes (above 1: half floats); a texture spot in 0..1
// as 16-bit steps (beyond it, the bark's repeats: left as it is, half floats would shift the bark);
// the cards' corners and the small codes (kind, barkRep) as half floats. The rest stays 4 bytes.
const PACK_DIRECTIONS = new Set(['normal', 'proxyNormal', 'tanU', 'tanV', 'face', 'tangent']);
const PACK_BYTES = new Set(['color', 'ao']);
const PACK_HALF = new Set(['corner', 'kind', 'barkRep', 'cell']);
function packAttributes(geometry) {
  for (const [name, a] of Object.entries(geometry.attributes)) {
    if (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array)) continue;
    let lo = Infinity,
      hi = -Infinity;
    for (const v of a.array) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const Attr = a.isInstancedBufferAttribute ? THREE.InstancedBufferAttribute : THREE.BufferAttribute;
    const norm = (Arr, scale) =>
      new Attr(
        Arr.from(a.array, (v) => Math.round(v * scale)),
        a.itemSize,
        true,
      );
    const half = () => {
      const h = new Attr(
        Uint16Array.from(a.array, (v) => THREE.DataUtils.toHalfFloat(v)),
        a.itemSize,
      );
      h.isFloat16BufferAttribute = true; // three.js uploads it as half floats (WebGLAttributes)
      return h;
    };
    let packed = null;
    if (PACK_DIRECTIONS.has(name) && lo >= -1 && hi <= 1) packed = norm(Int8Array, 127);
    else if (PACK_BYTES.has(name)) packed = lo >= 0 && hi <= 1 ? norm(Uint8Array, 255) : half();
    else if (name === 'uv' && lo >= 0 && hi <= 1) packed = norm(Uint16Array, 65535);
    else if (PACK_HALF.has(name)) packed = half();
    if (packed) geometry.setAttribute(name, packed);
  }
}
/** Empties a model's geometries (its materials and textures stay: the baked meshes draw with them). */
function stripModel(model) {
  model?.group.traverse((o) => {
    const g = o.geometry;
    if (!g) return;
    g.dispose();
    for (const name of Object.keys(g.attributes)) g.deleteAttribute(name);
    g.morphAttributes = {};
    g.setIndex(null);
  });
}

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
export function copiesOf(entries, eye) {
  const out = [];
  entries.forEach((e, index) => {
    const plant = PLANT_OF.find(([re]) => re.test(e.group))?.[1];
    if (!plant) return;
    if (plant === satinPothos) {
      // A ledge trough is longer than one pothos: one every POTHOS_SPACING along it.
      const n = Math.max(1, Math.round(e.width / POTHOS_SPACING));
      for (let i = 0; i < n; i++) {
        const dx = (i - (n - 1) / 2) * (e.width / n);
        out.push({
          plant,
          at: [e.at[0] + dx, e.at[1], e.at[2]],
          yaw: (index + i) * 2.1,
          height: e.height,
          squash: 1,
          index: index + i,
        });
      }
      return;
    }
    const potRe = OWN_POT.find(([re]) => re.test(e.group))?.[1];
    const pot = potRe && entries.find((p) => p.kind === 'planter' && potRe.test(p.group));
    const at = pot ? [e.at[0], pot.at[1], e.at[2]] : e.at;
    let yaw = e.yaw ?? index * 2.1;
    if (e.faceEye && eye)
      yaw = Math.atan2(eye[0] - at[0], eye[2] - at[2]) - SUN_YAW + ((((yaw % 1) + 1) % 1) - 0.5) * 2 * FACE_SPREAD;
    out.push({
      plant,
      at,
      yaw,
      height: e.height,
      squash: e.squash ?? 1,
      index,
      lod: e.lod,
      leaves: e.leaves,
      seed: e.seed,
      group: e.group,
    });
  });
  return out;
}

// The squares (FLORA_CHUNK) from this row of z away from the house get the palette join: past the
// stairs, z -4 (measured on the top-down map, research/memory/treemap.mjs; 2026-12-16).
const PALETTE_CELL_Z = -4;
/** A baked mesh's square ([cx, cz], from the ` [cx,cz]` its name ends with), or null. */
const cellOfMesh = (o) =>
  o.name
    .match(/\[(-?\d+),(-?\d+)\]$/)
    ?.slice(1)
    .map(Number) ?? null;

/**
 * The plants for `entries`, plus a plain box for each planter entry (except the rubber plant's
 * pot: that plant was cancelled). `eye` picks each copy's level (null: all near). `layer` is
 * enabled on every mesh (the river's mirror). `shadow`: the lights the plants and pots cast for
 * (shadowLabel.js; none when not given): a leaf's shadow takes its card's shape and the wind's
 * move from its own material (scene/stage/shadows.js). `chunk` (m, 0 = off): copies baked per square
 * of that size instead of all in one mesh, so the ones out of view can be skipped. Returns { group, stats, placed, dispose }; `placed`
 * lists each copy as { kind: 'plant', id, at, height, radius } (m; the radius is its widest half).
 * `nearAlways(copy, seed)`: a copy it names is drawn near (the full model) at any distance; an
 * object returned gives its `variant` (a named design, where the plant has them: kuchingTree).
 * `far(copy)` (or null): true draws the copy far (a Kuching tree's blob crown), false near; null
 * (or no `far`) leaves it to its distance from `eye` (the plant's switchAt). nearAlways wins.
 * `trees` ({ ids, bushes, from: [x, z], keep(copy), group(copy, isBush) }, or null): the Graphics
 * panel's tree detail for the near copies of the plants in `ids` and `bushes` that take a `detail`
 * (setTrees, below): `group` names each copy's detail group (riverside/treeView.js groupOf); `keep`
 * the trees in front (by the stairs, our verge), which keep the design's leaf cards; `from` is where
 * the Branch detail measures their distance.
 * `hidden` ([[plant id, x, z]], or null): the copies standing there (within 5 cm) that setHidden
 * leaves out of the view; their mirror copies stay.
 * `palette` (joinMeshes' option, or null): which meshes prune joins with a palette material; by
 * default the squares past the stairs and the far trunks.
 * `branchReach` (m from `trees.from`, or `eye`): the copies further have no branches, their leaves
 * stay (the user, 2026-12-16: "priotize the brnaches only nearby.. and any far trees get cut").
 */
export function buildFloraStylised(
  entries,
  {
    palette = null,
    branchReach = Infinity,
    compact = false,
    eye = null,
    layer,
    potColour = 'white',
    shadow = null,
    chunk = 0,
    nearAlways = null,
    far = null,
    trees = null,
    hidden = null,
    leafGrow = 1,
    removed = null,
    low = false,
    leafTight = 0,
  } = {},
) {
  const root = new THREE.Group();
  root.name = 'flora-stylised';
  if (shadow) labelShadow(root, shadow);
  const models = new Map(); // `${id}|${seed}|${lod}|${leaves}` → { result, height, list: [copy] }
  const eyeV = eye && new THREE.Vector3(...eye);
  for (const c of copiesOf(entries, eye)) {
    if (removed?.(c)) continue; // `removed(copy)`: copies left out of the scene altogether (riverside/unseenPlants.js 'gone')
    const seed = c.seed ?? 1 + (c.index % SEEDS); // an entry's own `seed` wins (it picks a Kuching tree's design)
    const forced = nearAlways?.(c, seed);
    const variant = forced?.variant;
    const farNow = forced ? false : far?.(c); // `far(copy)`: true or false decides; null leaves it to the distance
    const lod =
      c.lod ??
      (farNow != null
        ? farNow
          ? 'far'
          : 'near'
        : eyeV && eyeV.distanceTo(new THREE.Vector3(...c.at)) > c.plant.switchAt
          ? 'far'
          : 'near'); // an entry's own `lod` wins
    const key = `${c.plant.id}|${seed}|${lod}|${c.leaves ?? 1}${variant ? `|${variant}` : ''}`;
    if (!models.has(key)) {
      const result = c.plant.create({ seed, lod, leaves: c.leaves, variant, grow: leafGrow, low, tight: leafTight }); // `tight`: Leaf tightness (tree.js); // `low`: the lower details' leaf rules (kuchingTree.js); // `grow`: the untuned plants' leaf cards (pedada.js), the panel's lower details; `leaves`: a factor on the leaf clumps' size, where the plant takes one
      result.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(result.group);
      // With a mirror layer, a plant that has a lite version (fewer triangles, kuchingTree.js) shows
      // that one in the mirror and its full one only in the view: the river's reflection is
      // blurred by its ripples (the user's ask, 2026-12-08).
      const lite =
        layer != null && c.plant.lite ? c.plant.create({ seed, lod, leaves: c.leaves, variant, lite: true }) : null;
      // `make(detail)`: the same model at a lower detail (setTrees), for the tuned trees.
      const tuned =
        !!trees && [...trees.ids, ...(trees.bushes ?? [])].includes(c.plant.id) && !!c.plant.lite && lod === 'near';
      const make = tuned
        ? (detail, branchPx, front) =>
            c.plant.create({ seed, lod, leaves: c.leaves, variant, detail, branchPx, front, low, tight: leafTight })
        : null;
      // `px`: its branches can also go by their size on screen (setTrees `branches`; kuchingTree.js).
      models.set(key, {
        result,
        lite,
        make,
        px: tuned && !!c.plant.branchPx,
        top: box.max.y,
        spread: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2,
        list: [],
      });
    }
    // The tree detail's group (setTrees): its place in the window view (riverside/treeView.js).
    if (trees) {
      c.detailGroup = trees.group(c, !!trees.bushes?.includes(c.plant.id));
      c.inFront = !!trees.keep?.(c);
    }
    models.get(key).list.push(c);
    // Each copy for the research scripts' maps (research/uhd620/topdown.mjs).
    (root.userData.copies ??= []).push({
      id: c.plant.id,
      key,
      group: c.group,
      at: c.at,
      width: c.width,
      detailGroup: c.detailGroup ?? null,
    });
  }

  const disposables = [];
  const stats = { copies: {}, triangles: 0, meshes: 0 };
  // Where each copy stands and how big it is (the blend's shadows, scene/style/blend.js).
  const placed = [];
  for (const [key, { top, spread, list }] of models) {
    const id = key.split('|')[0];
    for (const c of list) {
      const s = NATURAL_SIZE.has(id) ? 1 : c.height / top;
      // `blob`: a far Kuching tree (its crown low-poly blobs, farTree.js), which setBlobs can hide.
      placed.push({
        kind: 'plant',
        id,
        at: [...c.at],
        height: top * s,
        radius: spread * s * c.squash,
        ...(isBlob(key) && { blob: true }),
      });
    }
  }
  const mirrorMeshes = [];
  const blobMeshes = []; // the far Kuching trees' meshes, the view's and the mirror's (setBlobs)
  let blobsOn = true;
  // The tuned trees' meshes (setTrees): { mesh, model, part, copies, levels, rec }.
  const treeMeshes = [];
  // Every view mesh (setHidden): { mesh, copies, ends, gone, full, cut, twin, both }. `gone`: which
  // copies setHidden leaves out; `full` the geometry with every copy, `cut` without those.
  const viewRecs = [];
  const isHidden = (c) =>
    !!hidden?.some(([id, x, z]) => id === c.plant.id && Math.abs(c.at[0] - x) < 0.05 && Math.abs(c.at[2] - z) < 0.05);
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    rot = new THREE.Matrix3();
  // One copy of a model's part, placed and sized (`top`: the model's height, from its full detail).
  const bakeCopy = (c, part, id, top) => {
    const s = NATURAL_SIZE.has(id) ? 1 : c.height / top;
    q.setFromAxisAngle(up, c.yaw);
    // `squash` narrows a copy across (x, z) without lowering it; card corners follow the height.
    m.compose(new THREE.Vector3(...c.at), q, new THREE.Vector3(s * c.squash, s, s * c.squash)).multiply(
      part.matrixWorld,
    );
    rot.setFromMatrix4(
      new THREE.Matrix4().makeRotationFromQuaternion(q).multiply(new THREE.Matrix4().extractRotation(part.matrixWorld)),
    );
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
  };
  // A branches part with its trunk only (tree.js writeBranches: the trunk leads its index), as a part
  // bakeCopy takes ({ geometry, matrixWorld, material, name }); null for a part without one.
  const trunks = new Map();
  const TRUNKS = ' (trunks)'; // the far trees' trunk-only meshes, by name
  const isTrunks = (o) => o.name.includes(TRUNKS);
  const trunkOf = (part) => {
    const g = part.geometry,
      end = g.userData.trunkEnd;
    if (!end || !g.index || end >= g.index.count) return null;
    if (!trunks.has(part)) {
      const index = g.index.array.subarray(0, end);
      let max = 0;
      for (const i of index) if (i > max) max = i;
      const t = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes))
        t.setAttribute(
          name,
          new THREE.BufferAttribute(a.array.slice(0, (max + 1) * a.itemSize), a.itemSize, a.normalized),
        );
      t.setIndex(new THREE.BufferAttribute(index.slice(), 1));
      trunks.set(part, { geometry: t, matrixWorld: part.matrixWorld, material: part.material, name: part.name });
    }
    return trunks.get(part);
  };
  // The copies' geometries in one, with each copy's end in its index (`ends`).
  let released = false;
  function onUploaded() {
    if (released) dropArray(this);
    else this.uploaded = true;
  }
  // `cards`: the tree leaves (vegetation/tree.js), drawn as one shared card a leaf (leafInstances.js).
  const merged = (baked, cards = false) => {
    const ends = [];
    for (const g of baked) ends.push((ends.at(-1) ?? 0) + (g.index ? g.index.count : g.attributes.position.count));
    const geometry = baked.length > 1 ? mergeGeometries(baked) : baked[0];
    if (baked.length > 1) baked.forEach((g) => g.dispose());
    geometry.computeBoundingSphere();
    // The sphere holds the points only: camera-facing cards reach their corner's length past
    // their point, and the wind sways everything a little. Padded, so the camera's culling never
    // drops a mesh with a card or a swaying tip still in view.
    const corner = geometry.attributes.corner;
    let reach = 0;
    if (corner) for (let i = 0; i < corner.array.length; i++) reach = Math.max(reach, Math.abs(corner.array[i]));
    geometry.boundingSphere.radius += reach * Math.SQRT2 + WIND_REACH;
    let out = { geometry, ends };
    const leaves = cards ? toLeafInstances(geometry, ends) : null;
    if (leaves) {
      geometry.dispose();
      out = leaves;
    }
    if (compact) packAttributes(out.geometry);
    // On the graphics card: dropped from the page, once released (release, below).
    for (const a of Object.values(out.geometry.attributes)) a.onUpload(onUploaded);
    return out;
  };
  for (const [key, model] of models) {
    const { result, lite, make, top, list } = model;
    const [id, , lod] = key.split('|');
    stats.copies[`${id} ${lod}`] = (stats.copies[`${id} ${lod}`] ?? 0) + list.length;
    // [part, where it shows]: 'both' (the view, and the mirror layer when given), 'view' or 'mirror'.
    const parts = [];
    result.group.traverse((o) => o.isMesh && parts.push([o, lite ? 'view' : 'both']));
    lite?.group.updateMatrixWorld(true);
    lite?.group.traverse((o) => o.isMesh && parts.push([o, 'mirror']));
    // `chunk` > 0: the copies are baked per square of that many metres, so the camera skips the
    // squares out of its view (three.js culls whole meshes) and the room's walls can hide some
    // (stage/viewCull.js). 0: one mesh for all the copies.
    const cells = new Map();
    for (const c of list) {
      const cell = chunk > 0 ? `${Math.floor(c.at[0] / chunk)},${Math.floor(c.at[2] / chunk)}` : '';
      if (!cells.has(cell)) cells.set(cell, []);
      cells.get(cell).push(c);
    }
    const reachFrom = trees?.from ?? (eye && [eye[0], eye[2]]);
    const near = (c) => !reachFrom || Math.hypot(c.at[0] - reachFrom[0], c.at[2] - reachFrom[1]) <= branchReach;
    // The far copies' branches: their trunk only (the user, 2026-12-16: "keeps some of the trunks in
    // the window view please"), a mesh of their own (setTrees leaves it as it is).
    const jobs = [];
    for (const [cell, all] of cells)
      for (const [part, shows] of parts) {
        if (part.name !== 'branches' || shows === 'mirror') {
          jobs.push([cell, part, shows, all, false]);
          continue;
        }
        jobs.push([cell, part, shows, all.filter(near), false]);
        const trunk = trunkOf(part);
        if (trunk) jobs.push([cell, trunk, shows, all.filter((c) => !near(c)), true]);
      }
    for (const [cell, part, shows, cellList, trunkJob] of jobs) {
      if (!cellList.length) continue;
      // A mirror-only mesh lists its copies by their rank (copyRank), so setMirrorAmount can draw
      // the first part of it: the copies under the amount, the same few everywhere.
      const copies = shows === 'mirror' ? [...cellList].sort((a, b) => copyRank(a) - copyRank(b)) : cellList;
      const { geometry, ends } = merged(
        copies.map((c) => bakeCopy(c, part, id, top)),
        !!part.material.userData.leafCards,
      );
      const mesh = new THREE.Mesh(geometry, part.material);
      mesh.name = `${key} ${part.name}${trunkJob ? TRUNKS : ''}${shows === 'mirror' ? ' (lite)' : ''}${cell ? ` [${cell}]` : ''}`;
      mesh.frustumCulled = true;
      if (shows === 'mirror') {
        mesh.layers.set(layer);
        mirrorMeshes.push({
          mesh,
          ranks: copies.map(copyRank),
          ends,
          blob: isBlob(key),
          branches: part.name === 'branches',
        });
      } else if (shows === 'both' && layer != null && !NO_MIRROR.has(id)) mesh.layers.enable(layer);
      if (isBlob(key)) blobMeshes.push({ mesh, mirror: shows === 'mirror' });
      const rec =
        shows === 'mirror'
          ? null
          : {
              mesh,
              copies,
              ends,
              gone: copies.map(isHidden),
              full: geometry,
              cut: null,
              twin: null,
              both: shows === 'both' && layer != null && !NO_MIRROR.has(id),
            };
      if (rec?.gone.some(Boolean)) viewRecs.push(rec);
      // A tuned tree's view mesh: setTrees bakes its copies again at their detail.
      if (make && shows !== 'mirror' && !trunkJob)
        treeMeshes.push({ mesh, model, part: part.name, copies, levels: copies.map(() => '1.0|'), rec });
      root.add(mesh);
      disposables.push(geometry);
      stats.triangles += trianglesOf(geometry);
      stats.meshes++;
    }
    trunks.forEach((t) => t.geometry.dispose());
    trunks.clear();
    disposables.push(result); // its materials (and its own geometries)
    if (lite) disposables.push(lite);
    // The models are not drawn, only baked from: their geometries are emptied now, and setTrees
    // makes a model again when it needs one (memory, the user, 2026-12-15: "do 1 and two").
    stripModel(result);
    stripModel(lite);
    model.dropped = true;
  }

  // Planters and the plant stand: plain boxes, the neutral grey of unglazed pots.
  const rubber = entries.find((e) => /rubber plant/.test(e.group));
  const ownPots = OWN_POT.filter(([re]) => entries.some((e) => re.test(e.group))).map(([, potRe]) => potRe);
  const pots = entries.filter(
    (e) =>
      e.kind === 'planter' &&
      !(rubber && e.at[0] === rubber.at[0] && e.at[2] === rubber.at[2]) &&
      !ownPots.some((re) => re.test(e.group)),
  );
  if (pots.length) {
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mat = labelWind(new THREE.MeshStandardMaterial({ color: potColour, roughness: 0.9 }), 'still');
    const mesh = new THREE.InstancedMesh(geo, mat, pots.length);
    mesh.name = 'flora-stylised pots';
    pots.forEach((e, i) =>
      mesh.setMatrixAt(
        i,
        m.compose(
          new THREE.Vector3(...e.at),
          q.setFromAxisAngle(up, e.yaw ?? 0),
          new THREE.Vector3(e.width, e.height, e.depth ?? e.width),
        ),
      ),
    );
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
  let joined = false; // prune joined the meshes: the setters below no longer apply
  let mirrorBranches = true; // setMirrorBranches
  const setMirrorAmount = (f) => {
    if (joined) return;
    mirrorAmount = f;
    for (const { mesh, ranks, ends, blob, branches } of mirrorMeshes) {
      let k = 0;
      while (k < ranks.length && ranks[k] < f) k++;
      if (mesh.geometry.isInstancedBufferGeometry) mesh.geometry.instanceCount = k ? ends[k - 1] : 0;
      else mesh.geometry.setDrawRange(0, k ? ends[k - 1] : 0);
      mesh.visible = k > 0 && (!blob || blobsOn) && (!branches || mirrorBranches);
    }
  };
  /**
   * The Graphics panel's Blob trees (quality.js): off hides the far Kuching trees (blob crowns) in
   * the view and the mirror, and marks their `placed` entries hidden (the painted shadows skip
   * them: style/blend.js). Returns whether any changed.
   */
  const setBlobs = (on) => {
    if (on === blobsOn || joined) return false;
    blobsOn = on;
    for (const { mesh, mirror } of blobMeshes) if (!mirror) mesh.visible = on;
    setMirrorAmount(mirrorAmount);
    for (const p of placed) if (p.blob) p.hidden = !on;
    return true;
  };
  /**
   * The Graphics panel's Hidden trees (quality.js): on, the copies `hidden` names are left out of
   * the view (their meshes draw a geometry without them, sharing its vertices); a mesh that also
   * draws the mirror keeps them there in a mirror-only twin. Returns whether it changed.
   */
  let hiddenOn = false;
  const applyHidden = (rec) => {
    if (!rec.gone.some(Boolean)) return;
    if (hiddenOn && !rec.cut) {
      const { full, ends, gone } = rec;
      if (full.isInstancedBufferGeometry) {
        const kept = [],
          left = [];
        ends.forEach((end, i) => {
          for (let k = i ? ends[i - 1] : 0; k < end; k++) (gone[i] ? left : kept).push(k);
        });
        rec.cut = sliceInstances(full, kept, onUploaded);
        if (rec.both) {
          rec.twin = new THREE.Mesh(sliceInstances(full, left, onUploaded), rec.mesh.material);
          rec.twin.name = `${rec.mesh.name} (hidden, mirror)`;
          rec.twin.layers.set(layer);
          rec.twin.castShadow = false;
          rec.twin.receiveShadow = rec.mesh.receiveShadow;
          root.add(rec.twin);
        }
        // The settings stay until the page loads again: the leaves of every copy are not kept twice
        // (the cut and the twin hold them all between them).
        const was = disposables.indexOf(full);
        if (was >= 0) disposables.splice(was, 1);
        full.dispose();
        rec.full = rec.cut;
      } else {
        const src = full.index ? full.index.array : null;
        const Arr = full.attributes.position.count > 65535 ? Uint32Array : Uint16Array;
        const kept = [],
          left = [];
        ends.forEach((end, i) => {
          for (let k = i ? ends[i - 1] : 0; k < end; k++) (gone[i] ? left : kept).push(src ? src[k] : k);
        });
        const part = (list) => {
          const g = new THREE.BufferGeometry();
          for (const [name, a] of Object.entries(full.attributes)) g.setAttribute(name, a);
          g.setIndex(new THREE.BufferAttribute(Arr.from(list), 1));
          g.boundingSphere = full.boundingSphere.clone();
          return g;
        };
        rec.cut = part(kept);
        if (rec.both) {
          rec.twin = new THREE.Mesh(part(left), rec.mesh.material);
          rec.twin.name = `${rec.mesh.name} (hidden, mirror)`;
          rec.twin.layers.set(layer);
          rec.twin.castShadow = false;
          rec.twin.receiveShadow = rec.mesh.receiveShadow;
          root.add(rec.twin);
        }
      }
    }
    rec.mesh.geometry = hiddenOn ? rec.cut : rec.full;
    if (rec.twin) rec.twin.visible = hiddenOn;
  };
  // A view mesh's geometry with every copy, baked again (setTrees): the cut one is made again when needed.
  const replaceFull = (rec, geometry, ends) => {
    // Let go of the old one (disposables held the first bake's, its vertex data, for good); dispose() frees the new one through treeMeshes.
    const was = disposables.indexOf(rec.full);
    if (was >= 0) disposables.splice(was, 1);
    rec.full.dispose();
    if (rec.cut !== rec.full) rec.cut?.dispose();
    if (rec.twin) {
      rec.twin.removeFromParent();
      rec.twin.geometry.dispose();
    }
    Object.assign(rec, { full: geometry, ends, cut: null, twin: null });
    rec.mesh.geometry = geometry;
    applyHidden(rec);
  };
  const setHidden = (on) => {
    if (on === hiddenOn || !hidden || joined) return false;
    hiddenOn = on;
    for (const rec of viewRecs) applyHidden(rec);
    return true;
  };
  // Where the Branch detail measures the tuned copies' distances from.
  const from = trees && new THREE.Vector2(...trees.from);
  for (const t of treeMeshes) {
    t.groups = t.copies.map((c) => c.detailGroup);
    t.inFront = t.copies.map((c) => c.inFront);
    // Branch detail (setTrees `branches`): each copy's branches by their size on screen, from its
    // real distance, in BRANCH_BAND steps (the nearer end, so a step never draws less than it should);
    // the copies in one step share a model. Only a plant's branches: its leaves stay as they are.
    t.bands =
      t.model.px && t.part === 'branches'
        ? t.copies.map(
            (c) =>
              BRANCH_BAND **
              Math.floor(
                Math.log(Math.max(1, from.distanceTo(new THREE.Vector2(c.at[0], c.at[2])))) / Math.log(BRANCH_BAND),
              ),
          )
        : null;
  }
  const levelModels = new Map(); // `${key}@${detail}@${band}` → the model at that detail (setTrees)
  /**
   * The Graphics panel's tree detail (quality.js): each tuned copy at its group's detail, `zones`
   * ({ hero, best, second, third, worst }, -1..1; 0 is the lite tree, -1 lower still: tree.js
   * createTree `detail`), in DETAIL_STEP steps. A group behind is never finer than one in front
   * (scene/index.js applyTrees; the user, 2026-12-16: "i see the triangles at the back more detailed
   * than at the front switch it"). The trees in front keep the design's leaf cards
   * (kuchingTree.js `front`). The meshes whose copies changed step are baked again (their geometry
   * swapped; the materials stay). `branches` (0..1): the Branch detail, 1 every branch as modelled,
   * lower the branches of the plants that take it (the Kuching trees) by their size on screen
   * (tree.js BRANCH_PX), 0 the most. Returns { triangles, rebuilt, models, ms }.
   */
  const setTrees = ({ zones, branches = 1 }) => {
    if (joined) return null;
    const amount = Math.round((1 - branches) * 100) / 100;
    const step = (v) => Math.round(v / DETAIL_STEP) * DETAIL_STEP;
    const t0 = performance.now();
    if (low) setFarFlecks(cardGrowth(zones.worst)); // the lower details: the far crowns' flecks as big as the back group's cards
    const levelOf = (g) => step(zones[g] ?? 1);
    const used = new Set();
    let rebuilt = 0,
      triangles = 0;
    for (const t of treeMeshes) {
      const key = t.mesh.name.split(' ')[0];
      // Each copy's model: `${detail}|${band}` (band empty: its branches as modelled).
      // The `front` copies keep the design's leaf cards (kuchingTree.js): with the lower details' cards
      // the hero and the best group; else the hero and the trees in front (by the stairs, our verge),
      // as the design has them (the best group's other trees would change its crowns at full detail).
      const front = (i) =>
        low ? t.groups[i] === 'hero' || t.groups[i] === 'best' : t.groups[i] === 'hero' || t.inFront[i];
      const levels = t.groups.map(
        (g, i) =>
          `${levelOf(g).toFixed(1)}|${amount > 0 && t.bands ? `${t.bands[i]}~${amount}` : ''}${front(i) ? '|front' : ''}`,
      );
      // A level other than the full model's needs a model of its own; so does the full model's, emptied after the first bake.
      const own = (s) => s !== '1.0|' || t.model.dropped;
      for (const s of levels) if (own(s)) used.add(`${key}@${s}`);
      if (levels.some((s, i) => s !== t.levels[i])) {
        const baked = t.copies.map((c, i) => {
          const s = levels[i];
          let model = t.model.result;
          if (own(s)) {
            const k = `${key}@${s}`;
            if (!levelModels.has(k)) {
              const [l, b, f] = s.split('|');
              const band = b && Number(b.split('~')[0]);
              const made = t.model.make(
                Number(l),
                band ? { perM: BRANCH_PX.perMAt1m / Number(band), amount } : null,
                f === 'front',
              );
              made.group.updateMatrixWorld(true);
              levelModels.set(k, made);
            }
            model = levelModels.get(k);
          }
          let part = null;
          model.group.traverse((o) => o.isMesh && o.name === t.part && (part ??= o));
          return bakeCopy(c, part, key.split('|')[0], t.model.top);
        });
        const leafPart = t.part === 'leaves' && t.mesh.material.userData.leafCards;
        const { geometry, ends } = merged(baked, !!leafPart);
        replaceFull(t.rec, geometry, ends);
        t.levels = levels;
        rebuilt++;
      }
      const g = t.mesh.geometry;
      triangles += trianglesOf(g);
    }
    // Every model is freed once baked from (memory, the user, 2026-12-15): the next call makes again
    // the ones it needs, for the meshes whose copies change level.
    const models = levelModels.size;
    for (const made of levelModels.values()) made.dispose();
    levelModels.clear();
    return { triangles: Math.round(triangles), rebuilt, models, ms: Math.round(performance.now() - t0) };
  };
  return {
    group: root,
    stats,
    placed,
    setMirrorAmount,
    setBlobs,
    setTrees,
    setHidden,
    /**
     * Once the settings are applied (at load: they are not changed while the page runs): the
     * meshes they leave undrawn are taken out (the reflection's copies the amount, Blob trees or
     * Reflected branches leave out), and every baked mesh's vertex data leaves the page once it is
     * on the graphics card (dropArray, after release). The order: scene/stage/loadSteps.js.
     */
    prune() {
      for (let i = mirrorMeshes.length - 1; i >= 0; i--) {
        const { mesh, ranks, blob, branches } = mirrorMeshes[i];
        const drawn = ranks.some((r) => r < mirrorAmount) && (!blob || blobsOn) && (!branches || mirrorBranches);
        if (drawn) continue;
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mirrorMeshes.splice(i, 1);
      }
      for (let i = blobMeshes.length - 1; i >= 0; i--) {
        const { mesh } = blobMeshes[i];
        if (blobsOn || !mesh.parent) continue;
        mesh.removeFromParent();
        if (!mirrorMeshes.some((m) => m.mesh === mesh)) mesh.geometry.dispose();
        blobMeshes.splice(i, 1);
      }
      // The meshes the same in all but their tree shape, joined per square (joinMeshes.js): after
      // this the settings above cannot change (they are applied once, at load).
      // `palette`: trees of different colours (bark, leaves) share one material too, each one's colours
      // a row of a small table (the user, 2026-12-16: "everything above the 11 draw should have less than 4").
      const joinedNow = joinMeshes(root, {
        // Only the squares past the stairs and the far trunks: a palette costs the graphics card a
        // little per pixel (about 1 ms measured in the near squares), and those fill most of the picture.
        palette: palette ?? ((o) => isTrunks(o) || (cellOfMesh(o)?.[1] ?? Infinity) <= PALETTE_CELL_Z),
        // The river's own copies (the mirror layer only) in one mesh each, not per square: the mirror's
        // camera looks up from under the water, so far fewer of them fall out of its view (the user,
        // 2026-12-16: "for reflections.. i thin we can reduce it significantly").
        // The far trees' trunks too: small, and far, so few fall out of view.
        cellOf: (o) =>
          layer != null && o.layers.mask === 1 << layer
            ? 'mirror'
            : isTrunks(o)
              ? 'trunks'
              : (cellOfMesh(o)?.join() ?? ''),
        onJoined: (g) => {
          for (const a of Object.values(g.attributes)) a.onUpload(onUploaded);
        },
      });
      disposables.push(...joinedNow.materials);
      stats.joined = {
        before: joinedNow.before,
        after: joinedNow.after,
        dropped: joinedNow.dropped,
        palettes: joinedNow.materials.length,
      };
      joined = true;
      // The lists of the meshes made before (the setters' own) let go of them, and their vertex data
      // with them: the meshes now drawn are on the root, and dispose() frees them through disposables.
      const drawnNow = new Set();
      root.traverse((o) => o.isMesh && drawnNow.add(o.geometry));
      for (let i = disposables.length - 1; i >= 0; i--) {
        if (disposables[i].isBufferGeometry) disposables.splice(i, 1);
      }
      disposables.push(...drawnNow);
      treeMeshes.length = 0;
      viewRecs.length = 0;
      mirrorMeshes.length = 0;
      blobMeshes.length = 0;
    },
    // `draw` ({ renderer, scene, camera }, optional): the scene drawn once, unseen (into a 1 px
    // target, every layer, no culling of the plants), so every drawn plant mesh is on the graphics
    // card now and its page copy can go, not only the ones the first frames happen to draw.
    release(draw = null) {
      released = true;
      if (draw) {
        const { renderer, scene, camera } = draw;
        const target = new THREE.WebGLRenderTarget(1, 1);
        const cam = camera.clone();
        cam.layers.enableAll();
        const culled = [];
        root.traverse((o) => o.isMesh && o.frustumCulled && (culled.push(o), (o.frustumCulled = false)));
        const was = renderer.getRenderTarget();
        renderer.setRenderTarget(target);
        renderer.render(scene, cam);
        renderer.setRenderTarget(was);
        for (const o of culled) o.frustumCulled = true;
        target.dispose();
      }
      root.traverse((o) => {
        if (!o.isMesh) return;
        for (const a of Object.values(o.geometry.attributes)) if (a.uploaded && a.array) dropArray(a);
      });
    },
    /**
     * The Graphics panel's Reflected branches (quality.js): off leaves the branches of the trees and
     * bushes with a lite copy (the Kuching trees, the pedada, the oak bushes) out of the river; their
     * leaves stay. Returns whether it changed.
     */
    setMirrorBranches: (on) => {
      if (on === mirrorBranches) return false;
      mirrorBranches = on;
      setMirrorAmount(mirrorAmount);
      return true;
    },
    dispose: () => {
      const owned = new Set(disposables);
      for (const t of treeMeshes) owned.add(t.rec.full);
      for (const rec of viewRecs) {
        if (rec.cut) owned.add(rec.cut);
        if (rec.twin) owned.add(rec.twin.geometry);
      }
      for (const d of owned) d.dispose();
      for (const made of levelModels.values()) made.dispose();
    },
  };
}
