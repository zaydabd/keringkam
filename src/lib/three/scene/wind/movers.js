// What moves: every part whose maker labelled it (windLabel.js), its kind's numbers merged with
// its own, the materials patched, and the roots and branches its shader reads. A part with no
// label stays still (named in the console when it sits beside a plant's labelled parts).

import * as THREE from 'three';
import { chainCompile } from '../shared/shaderPatch.js';
import { windLabelOf } from '../../windLabel.js';
import { NOWHERE, settings, ROOTED, KEEP_AO, CODES } from './settings.js';
import { patchVertex } from './shader/index.js';

/**
 * The kind of wind a material takes, from the label its maker gave it (windLabel.js; null: none,
 * or 'still'). Indoors (the room's plants) the gentler room numbers: leaf cards move as
 * `roomLeaf`, the rest as `room`.
 */
export function kindOf(m, indoor = false) {
  const kind = windLabelOf(m)?.kind;
  if (!kind || kind === 'still') return null;
  if (!indoor) return kind;
  return /^(tree|shrub)Leaf$/.test(kind) ? 'roomLeaf' : 'room';
}

/** What a mover's label hands over besides its kind: its measurements, or its own numbers. */
export function handed(m) {
  const { kind, ...own } = windLabelOf(m) ?? {};
  return own;
}

/**
 * Gives a mover's geometry the branch attributes its shader reads (a plant's `windLimb` and
 * `windTwig`, a vine's `windLimb`) where its generator made none: zeros, no branch. Not left to
 * the material's defaultAttributeValues: three sets those only when it first binds a geometry to
 * a program, and WebGL keeps one such value per attribute slot for every program, so another
 * program's (the ink's) came through in its place. The room's plants, which have no branches,
 * were thrown sideways and their ink stayed behind (the user, 2026-12-05: "great but some issues").
 */
function giveBranches(o) {
  const g = o.geometry;
  const kind = o.userData.windKind;
  if (!g?.attributes.position || !kind) return;
  const names = ROOTED.has(kind) ? ['windLimb', 'windTwig'] : kind.startsWith('vine') ? ['windLimb', 'windOrigin'] : []; // a vine's own frame: zeros, its matrix (vegetation/joinVines.js)
  for (const name of names)
    if (!g.attributes[name])
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
}

/**
 * Gives each rooted mover's geometry its `windRoot` (the plant's base and height, in the mesh's own
 * space), unless it has one (vegetation/stylised.js bakes one per copy). Meshes that share a
 * `userData.windPlant` (on them or an ancestor: the garden's bushes, garden.js) are one plant, so
 * stems and leaves bend as one; any other mesh is a plant of its own.
 */
function giveRoots(movers, kinds) {
  const plants = new Map(); // key -> { box, meshes }
  for (const o of movers) {
    if (!ROOTED.has(kinds.get(o)) || o.isInstancedMesh || !o.geometry?.attributes.position) continue;
    if (o.geometry.attributes.windRoot) continue;
    let key = o.uuid;
    for (let a = o; a; a = a.parent) {
      if (a.userData.windPlant != null) {
        key = `plant:${a.userData.windPlant}`;
        break;
      }
    }
    if (!plants.has(key)) plants.set(key, { box: new THREE.Box3(), meshes: [] });
    const p = plants.get(key);
    o.geometry.computeBoundingBox();
    p.box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
    p.meshes.push(o);
  }
  const root = new THREE.Vector3();
  const axis = new THREE.Vector3();
  for (const { box, meshes } of plants.values()) {
    for (const o of meshes) {
      if (o.geometry.attributes.windRoot) continue; // a geometry shared with a mesh already done
      root.set((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
      o.worldToLocal(root);
      const height = (box.max.y - box.min.y) / axis.setFromMatrixColumn(o.matrixWorld, 1).length();
      const n = o.geometry.attributes.position.count;
      const a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) a.set([root.x, root.y, root.z, height], i * 4);
      o.geometry.setAttribute('windRoot', new THREE.BufferAttribute(a, 4));
    }
  }
}

/**
 * Walks the plants under `roots` (outside) and `room` (indoors), then the `curtains` and
 * `valances`; patches each labelled material with the wind (`shared`: the clock's uniforms;
 * `at`: the measurements handed over, filled in here with the flags'). Returns { movers, seen,
 * kinds, stats, patch, remember, code, defaults }.
 */
export function gatherMovers({ roots, room, curtains, valances, shared, at }) {
  const seen = new Map(); // material -> its [mode, params]
  const kinds = new Map(); // material or object -> its kind
  const stats = { materials: 0, kinds: {} };
  // A mesh without these attributes reads these (the curtains, grass and vines need no root; no
  // branch: length 0; only a fabric is free).
  const defaults = {
    windRoot: [0, 0, 0, 1],
    windLimb: [0, 0, 0, 0],
    windTwig: [0, 0, 0, 0],
    windOrigin: [0, 0, 0, 0],
    windFree: [0],
  };
  const patch = (m, kind) => {
    const [mode, params, parts] = settings(kind, handed(m)); // its kind's numbers, its own over them
    seen.set(m, [mode, params]);
    kinds.set(m, kind);
    const own = { windMode: { value: mode }, windKind: { value: params }, windParts: { value: parts } };
    // The move alone, also for the part's shadow (stage/shadows.js draws it with its own material).
    m.userData.windPatch = (shader) => {
      Object.assign(shader.uniforms, shared, own);
      patchVertex(shader, null, mode, at);
    };
    m.userData.windKey = `wind-${mode}`;
    chainCompile(m, `wind-${mode}`, (shader) => {
      m.userData.windPatch(shader);
      m.userData.windShader = fnv(shader.vertexShader); // for census()
    });
    m.defaultAttributeValues = { ...m.defaultAttributeValues, ...defaults };
    stats.materials++;
    stats.kinds[kind] = (stats.kinds[kind] ?? 0) + 1;
  };
  const movers = new Set();
  // A mesh with no label stays still; one beside labelled parts was most likely forgotten, so it
  // is named in the console (parts left still on purpose say 'still').
  const unlabelled = [];
  const walk = (root, indoor) => {
    root?.updateMatrixWorld(true);
    root?.traverse((o) => {
      for (const m of [o.material].flat()) {
        if (!m) continue;
        if (seen.has(m)) {
          if (seen.get(m)) movers.add(o);
          continue;
        }
        const kind = kindOf(m, indoor);
        seen.set(m, null);
        if (!windLabelOf(m) && o.isMesh) unlabelled.push(o);
        if (!kind) continue;
        if (kind === 'flag') at.flag = { ...NOWHERE.flag, ...handed(m) };
        patch(m, kind);
        movers.add(o);
        const edge = m.userData.edge; // the bougainvillea's edge pass (materials.js)
        if (edge && !seen.has(edge)) patch(edge, kind);
      }
    });
  };
  for (const root of roots) walk(root, false);
  walk(room, true);
  for (const o of unlabelled) {
    if (
      !o.parent?.name ||
      !o.parent.children.some(
        (c) => c !== o && /^(tree|shrub|vine|grass)/.test(windLabelOf([c.material].flat()[0])?.kind),
      )
    )
      continue; // beside a plant's parts
    let path = '';
    for (let p = o; p; p = p.parent) path = `${p.name || p.type}/${path}`;
    console.warn(`[wind] no label, left still: ${path}`);
  }
  for (const mesh of [curtains, valances]) {
    const kind = mesh?.material && kindOf(mesh.material);
    if (!kind || seen.has(mesh.material)) continue;
    patch(mesh.material, kind);
    movers.add(mesh);
  }
  // Each moving object remembers how it moves, for the materials that draw everything (the ink).
  const remember = (o) => {
    const kind = kinds.get([o.material].flat()[0]);
    o.userData.windKind = kind;
    kinds.set(o, kind);
    // Out of the room's AO (post/ao.js): it is worked out once while the view holds still, so a
    // moving vine left a grey copy of itself where it had been (the user: "a ghosting effect on
    // the vines"). What moves a centimetre or so stays in it.
    if (!KEEP_AO.has(kind)) o.userData.noAO = true;
  };
  movers.forEach(remember);
  giveRoots(movers, kinds);
  movers.forEach(giveBranches);
  stats.objects = movers.size;
  // The ink's per-vertex code for a mover (see patchOverrides).
  const code = (o) => {
    const g = o.geometry;
    if (!g?.attributes.position || g.attributes.windCode) return;
    g.setAttribute(
      'windCode',
      new THREE.Uint8BufferAttribute(
        new Uint8Array(g.attributes.position.count).fill(CODES.indexOf(o.userData.windKind) + 1),
        1,
        true, // normalised: toon.js FILLS
      ),
    );
  };
  return { movers, seen, kinds, stats, patch, remember, code, defaults };
}

/** A short hash of a string (FNV-1a, 32 bit), for census(). */
export function fnv(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}
