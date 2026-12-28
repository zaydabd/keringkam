// Draws only what shows. The camera has a few fixed shots (stage/shots.js), so which triangles, leaves
// and blades (geometry/parts.js) can be seen from each is known ahead of time: far fewer than there are,
// as most stand behind others. `npm run ready-made -- seen` draws the scene from the shots, in many
// moments of the wind, and from the ways between them, and writes down every part that shows (scripts/seen/).
//
// At load, each mesh's parts are put in this order, by those lists:
//
//   [ the smaller shot's | what the other shot shows more | only from elsewhere | never ]
//
// so what a view needs is always the first so many, and drawing it is one number (geometry/parts.js drawParts).
// The seat and the window are the shots a visitor rests in; every other place is `elsewhere`: the ways between
// shots and the fabrics' views. What never shows is left out altogether, unless it casts a shadow or the river
// mirrors it: the shadows and the river's mirror are drawn from other places, so they get every part.
//
// A list fits one scene only. If a mesh of it is missing or has changed, or a shot has moved, a part it calls hidden may
// now show, so none of the lists is used and everything is drawn, as it is with settings that no list is made for
// (settings/quality.js sameScene). A mesh not in the lists is drawn whole.

import * as THREE from 'three';
import { breathe } from '../../../utils/breathe.js';
import {
  cornersOfTriangles,
  drawParts,
  keepParts,
  partCount,
  partPoint,
  trianglesInPart,
} from '../../geometry/parts.js';
import { FURNITURE_LAYER, MIRROR_LAYER, SIDE_LAYER, SUN_SHADOW_LAYER } from '../shared/layers.js';

/** The marks of a part in a list: where it shows from. */
export const SEEN = { seat: 1, window: 2, elsewhere: 4 };

const WORTH = 200; // triangles: a smaller mesh is drawn whole
const KNOWN_BY = 64; // a mesh is known by where these many of its parts stand, evenly spread through it
const SAME = 1; // cm apart at most

// The layers not drawn for the view: the shadows' and the mirror's.
const ELSEWHERE_LAYERS = [MIRROR_LAYER, FURNITURE_LAYER, SIDE_LAYER, SUN_SHADOW_LAYER].reduce(
  (m, l) => m | (1 << l),
  0,
);

const point = new THREE.Vector3();

/** Where KNOWN_BY of a mesh's parts stand (x, y, z each), in whole cm: small to download. */
function placesOf(mesh, parts) {
  const places = new Int32Array(KNOWN_BY * 3);
  for (let n = 0; n < KNOWN_BY; n++)
    partPoint(mesh, Math.floor((n * parts) / KNOWN_BY), point)
      .multiplyScalar(100)
      .round()
      .toArray(places, n * 3);
  return places;
}

/** Whether a mesh's parts stay where they are, but for the wind: what drifts shows from other places in time. */
const staysPut = (mesh) =>
  [mesh.geometry.attributes.position, mesh.instanceMatrix].every((a) => !a || a.usage === THREE.StaticDrawUsage);

/** The meshes under `scene` that a list may be made for: [{ mesh, name, parts, places }]. */
async function describe(scene) {
  const users = new Map(); // position attribute -> the meshes that draw from it
  scene.traverse((o) => {
    const position = o.isMesh && o.geometry.attributes.position;
    if (position) users.set(position, [...(users.get(position) ?? []), o]);
  });
  const found = [];
  for (const [position, meshes] of users) {
    const [mesh] = meshes;
    const g = mesh.geometry;
    const whole = g.drawRange.start === 0 && g.drawRange.count === Infinity && !g.groups.length;
    if (meshes.length > 1 || !whole || !mesh.name || !position.array || !staysPut(mesh)) continue;
    if (!(mesh.layers.mask & ~ELSEWHERE_LAYERS)) continue; // the river's own copies
    const parts = partCount(mesh);
    if (parts * trianglesInPart(mesh) < WORTH) continue;
    found.push({ mesh, name: mesh.name, parts, places: placesOf(mesh, parts) });
    await breathe();
  }
  return found;
}

const sameMesh = (a, b) =>
  a.name === b.name && a.parts === b.parts && a.places.every((v, i) => Math.abs(v - b.places[i]) <= SAME);

/** Puts a mesh's parts in the order above, by its list. Returns how many to draw for each view. */
function sortParts(mesh, seen) {
  const marked = new Uint32Array(8); // how many parts have each mix of marks
  for (let i = 0; i < seen.length; i++) marked[seen[i]]++;
  const showing = (shot) => marked.reduce((n, parts, marks) => n + (marks & SEEN[shot] ? parts : 0), 0);
  const [first, second] = showing('seat') <= showing('window') ? ['seat', 'window'] : ['window', 'seat'];
  const rankOf = Array.from(marked, (_, marks) => (marks & SEEN[first] ? 0 : marks & SEEN[second] ? 1 : marks ? 2 : 3));
  // Where each rank ends, then every part put in at its rank's next place.
  const ends = [0, 1, 2, 3].map((rank) =>
    marked.reduce((n, parts, marks) => n + (rankOf[marks] <= rank ? parts : 0), 0),
  );
  const next = [0, ...ends];
  const order = new Uint32Array(seen.length);
  for (let i = 0; i < seen.length; i++) order[next[rankOf[seen[i]]]++] = i;
  const onlyInView = !mesh.castShadow && !mesh.layers.isEnabled(MIRROR_LAYER);
  const all = onlyInView ? ends[2] : ends[3];
  keepParts(mesh, order.subarray(0, all));
  return { [first]: ends[0], [second]: ends[1], elsewhere: ends[2], all };
}

/**
 * Sorts the meshes under `scene` by `lists` (the ready-made file, or null), before any is drawn.
 * `eyes`: where the shots stand, { seat, window } (x, y, z). Returns { meshes, show(view), stats, found }: `meshes`, a Set of those sorted; show() sets what they draw: a
 * shot's name, or null for every part. `record`: with no lists, `found` describes the meshes to make them for, each
 * with its triangles' `corners`: their data leaves the page after loading.
 */
export async function createSeenParts({ scene, lists, eyes, record = false }) {
  const found = lists || record ? await describe(scene) : [];
  const seenOf = new Map(); // mesh -> its parts' marks
  const missing = lists && String(Object.values(lists.eyes)) !== String(Object.values(eyes)) ? ['the shots'] : [];
  for (const list of lists?.meshes ?? []) {
    const match = found.find((f) => !seenOf.has(f.mesh) && sameMesh(f, list));
    if (match) seenOf.set(match.mesh, list.seen);
    else missing.push(list.name);
  }
  if (missing.length) seenOf.clear();

  const sorted = [];
  for (const [mesh, seen] of seenOf) {
    const viewLayers = mesh.layers.mask & ~ELSEWHERE_LAYERS;
    sorted.push({ mesh, drawn: sortParts(mesh, seen), viewLayers });
    await breathe();
  }
  let now = 'all';
  // A mesh with nothing to show is off the view's layers: not even asked for.
  const set = ({ mesh, drawn, viewLayers }, view) => {
    drawParts(mesh, drawn[view]);
    mesh.layers.mask = (mesh.layers.mask & ELSEWHERE_LAYERS) | (drawn[view] ? viewLayers : 0);
  };
  for (const entry of sorted) {
    if (!entry.mesh.castShadow) continue;
    entry.mesh.onBeforeShadow = () => drawParts(entry.mesh, entry.drawn.all);
    entry.mesh.onAfterShadow = () => drawParts(entry.mesh, entry.drawn[now]);
  }
  if (record && !lists) for (const f of found) f.corners = cornersOfTriangles(f.mesh);
  return {
    found: record ? found : [],
    meshes: new Set(seenOf.keys()),
    stats: { sorted: sorted.length, missing },
    show(view) {
      const next = view === null ? 'all' : view in SEEN ? view : 'elsewhere';
      if (next === now) return;
      now = next;
      for (const entry of sorted) set(entry, now);
    },
  };
}
