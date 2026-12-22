// Planting round the house: the bougainvillea layout (layouts.js), each plant cut back to
// its slot with some growth left past the cut (`grown`). On by default; ?garden=off leaves it
// out. research/tools/garden-plans.mjs draws the layout as a plan.

import * as THREE from 'three';
import { HOUSE } from '../../world/house.js';
import { LAYOUTS, LAYERS, WALLS } from './layouts.js';
import { plant as bougainvillea, createBushFoliage } from '../../../vegetation/plants/bougainvillea.js';
import { mulberry32 } from '../../../../utils/rng.js';
import {
  HEDGE,
  hedgeLumps,
  hedgeCanes,
  createHedgeStems,
  createHedgeFoliage,
} from '../../../vegetation/plants/bougainvilleaHedge.js';
import { NO_INK_LAYER, CARD_MASK_LAYER } from '../../shared/layers.js';
// The garden's tree: main's new Kuching tree in its rain-tree design (treeStudies.js rainRoadside).
import { createVineCurtain, VINE_CURTAIN } from '../../../vegetation/vineCurtain.js';
import { createHangingVine, HANGING_VINE } from '../../../vegetation/hangingVine.js';
import { LEAF_SHAPE, HEART_LEAF_SHAPE } from '../../../vegetation/leaf.js';
import { labelWind } from '../../../windLabel.js';
import { labelShadow } from '../../../shadowLabel.js';

const GH = HOUSE.ground.y; // the terrace (-0.45)
// Garden copies of the vines, for the window shot (about 1.5 m off, where a pixel is about
// 1.4 mm). The generators' tendrils (0.4-1.2 mm) and thin side shoots go below a pixel there and
// alias into a web of thin lines. So: no tendrils, fewer
// strands, every stem at least ~2.5 mm thick. ESTIMATED from the lens, not measured.
const MIN_R = 0.0025;
const thick = (o) => ({ ...o, radius: Math.max(o.radius, MIN_R), tipRadius: Math.max(o.tipRadius, MIN_R * 0.6) });
// The strands hang in soft curves from a woody runner with a second stem wound round it, their leaves
// close enough to overlap and turned every way, small and light at the tips (the user's revamp, 2026-12-23).
const GARDEN_CURTAIN = {
  ...VINE_CURTAIN,
  arch: { ...VINE_CURTAIN.arch, radius: 0.011, tipRadius: 0.004, step: 0.024 },
  twin: { radius: 0.0055, turns: 9 },
  strand: { ...thick(VINE_CURTAIN.strand), count: 8, tendril: 0, wander: 0.17, step: 0.034 },
  shoot: { ...thick(VINE_CURTAIN.shoot), tendril: 0, step: 0.026 },
  leaf: { ...VINE_CURTAIN.leaf, strandSpacing: 0.05, turn: 0.95, young: 0.75 },
  leafShape: { ...LEAF_SHAPE, segments: 28, teeth: 14, fold: 0.24, cup: 0.22 },
  proxyWeight: 0.38,
};
const GARDEN_HANGING = {
  ...HANGING_VINE,
  branch: { ...HANGING_VINE.branch, length: 0.42, radius: 0.014, tipRadius: 0.006 },
  twin: { radius: 0.0065, turns: 3.5 },
  strand: { ...thick(HANGING_VINE.strand), count: 7, tendril: 0, wander: 0.17, step: 0.034 },
  leaf: { ...HANGING_VINE.leaf, spacing: 0.056, turn: 0.95, young: 0.75 },
  leafShape: { ...HEART_LEAF_SHAPE, segments: 18, fold: 0.24 },
  proxyWeight: 0.38,
};
const GARDEN_VINE_PAINT = {
  stem: new THREE.Color('#5b4434'),
  strand: new THREE.Color('#5f6a35'),
  tendril: new THREE.Color('#8a9a55'),
  branch: new THREE.Color('#5b4434'),
};
// The vine outside the side window, whose curtain is always shut: the fewest sides and steps.
const UNSEEN_CURTAIN = {
  ...GARDEN_CURTAIN,
  arch: { ...GARDEN_CURTAIN.arch, radial: 3, step: 0.06 },
  strand: { ...GARDEN_CURTAIN.strand, radial: 3, step: 0.09 },
  shoot: { ...GARDEN_CURTAIN.shoot, radial: 3, step: 0.05 },
  leafShape: { ...LEAF_SHAPE, segments: 6 },
};
// The vine generators made into plants: create({ seed }) -> { group, stats, dispose }.
const vineCurtain = {
  id: 'vineCurtain',
  create: ({ seed, unseen }) =>
    createVineCurtain({ seed, species: unseen ? UNSEEN_CURTAIN : GARDEN_CURTAIN, paint: GARDEN_VINE_PAINT }),
};
const hangingVine = {
  id: 'hangingVine',
  create: ({ seed }) => createHangingVine({ seed, species: GARDEN_HANGING, paint: GARDEN_VINE_PAINT }),
};
const PLANTS = { bougainvillea, vineCurtain, hangingVine };

export const GARDEN = {
  kerb: { w: 0.1, h: 0.12 }, // concrete edging round each bed
  grown: 0.2, // how far past its cut a trimmed plant may grow, as a share of the cut (with noise ±grownNoise)
  grownNoise: 0.1,
  // The bougainvillea's leaf and bract cards are sized for a shrub seen from across the room or
  // further; at the window they read as big flat stickers (the user: "the plants look weird").
  // Garden copies draw them at this share of their size.
  cardScale: 0.6,
  // A bougainvillea slot is a thick bush from the soil up (the user: "they should be thick bushes",
  // not clumps floating on bare stems). Its outside is covered in clumps of leaf and bract cards
  // `spacing` apart, on rings from just above the bed to the top of the dome. Sizes are guesses.
  // `core`: a solid body of this share of the slot that only the AO sees (see bushCore).
  // `pink`: the share of flowers in the mix. `bract`: a flower card's size as a share of a leaf card's.
  bush: { spacing: 0.1, clump: 0.12, card: 0.2, bract: 0.6, cards: 14, core: 0.85, pink: 0.4 },
  // The wind's branch data (scene/wind/) for the leaves on a bush or hedge, which have no branches
  // of their own: a bush's clumps swing with one of `canes` canes round it (from near its base, by
  // which way they face) and with their sprig (the clumps in one `sprig` m cell swing as one, about
  // a joint `sprigIn` m inside the bush); each of a hedge's lumps swings about a joint `lumpIn` m
  // inside it. Guesses, tuned by eye.
  wind: { canes: 8, sprig: 0.25, sprigIn: 0.3, lumpIn: 0.35 },
  // What nobody in the room can see is drawn with one card in `cards`, each larger to cover the same
  // (the user, 2026-12-23: "make those models low detail"). The places come from
  // scripts/measure/seen-outside.mjs: the slots marked `unseen` (layouts.js), and of the hedge under
  // the windows its ends past `x`, its foot under `foot` and its river side (from `out` m off the
  // middle) under `top`. World metres.
  unseen: { cards: 5, atlas: 64, x: [-5.1, 2.4], foot: -0.4, out: 0.2, top: 0.65 },
};

/** Whether a hedge lump is out of sight of everyone in the room (GARDEN.unseen). */
function lumpUnseen(sl, { x, y, z }) {
  const U = GARDEN.unseen;
  return sl.unseen || x < U.x[0] || x > U.x[1] || y < U.foot || (z < sl.at[1] - U.out && y < U.top);
}

const baseOf = (sl) => sl.base ?? GH; // where a slot stands

/**
 * The garden's layout (the user's choice, 25 Nov 2026), or null for ?garden=off. ?off=vines leaves
 * out the vines hanging from the window heads and the eaves, to see the bougainvillea behind them.
 */
export function gardenChoice(params) {
  const off = new Set((params.get('off') ?? '').split(','));
  return params.get('garden') === 'off' ? null : { layout: LAYOUTS.bougainvillea, noVines: off.has('vines') };
}

const VINE_LAYERS = new Set(['curtain', 'hanging']);

/** Is a bed edge along a wall of the house (no kerb there)? */
function onWall([ax, az], [bx, bz]) {
  const near = (a, b) => Math.abs(a - b) < 0.05;
  return (
    (near(az, WALLS.Z0 - 0.02) && near(bz, WALLS.Z0 - 0.02)) ||
    (near(ax, WALLS.X1 + 0.02) && near(bx, WALLS.X1 + 0.02)) ||
    (near(ax, WALLS.X0 - 0.02) && near(bx, WALLS.X0 - 0.02))
  );
}

/** Adds the layout's beds (mulch, and a concrete kerb on every edge not against the house) to the house's builder. */
export function buildBeds(b, layout) {
  const K = GARDEN.kerb;
  for (const bed of layout.beds) {
    const shape = new THREE.Shape(bed.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, GH + 0.025, 0);
    b.add('earth', g, 0, false);
    bed.forEach((p, i) => {
      const q = bed[(i + 1) % bed.length];
      if (!onWall(p, q))
        b.beam(
          'concrete',
          new THREE.Vector3(p[0], GH + K.h / 2, p[1]),
          new THREE.Vector3(q[0], GH + K.h / 2, q[1]),
          K.w,
          K.h,
          0.04,
        );
    });
  }
}

/** A cheap hash noise in [-1, 1] for a point: the uneven edge of a cut. */
function noise(x, y, z) {
  const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return (h - Math.floor(h)) * 2 - 1;
}

/**
 * How far a world point is into a slot's volume: below 1 inside, 1 on its surface. The volume is
 * a dome on straight sides: full width from the ground to half height, then rounding over the top,
 * so a trimmed bush stays full down to the soil.
 */
function reachOf(sl, p) {
  const cy = baseOf(sl) + sl.h / 2;
  const up = Math.max(0, p.y - cy);
  return Math.hypot((p.x - sl.at[0]) / sl.rx, up / (sl.h / 2), (p.z - sl.at[1]) / sl.rz);
}

/** Leaf and bract cards: drawn without ink, and hiding the ink of what is behind them (toon.js masks). */
function cardsMaskInk(mesh) {
  mesh.layers.set(NO_INK_LAYER);
  mesh.layers.enable(CARD_MASK_LAYER);
}

/** The slot's shape (straight sides to half height, then a dome) as a unit lathe: radius 1, height 1. */
const BUSH_SHAPE = (() => {
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(1, 0), new THREE.Vector2(1, 0.5)];
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a), 0.5 + 0.5 * Math.sin(a)));
  }
  return new THREE.LatheGeometry(pts, 20);
})();

/**
 * A solid body inside a bougainvillea bush, the slot's shape shrunk, that only the AO's depth and
 * normal render sees (post/ao.js): it draws no colour, no depth and no ink. The AO's render does
 * not turn the cards to the camera, so without it the AO saw the stems and the wall behind the
 * leaves and shaded their shapes through them (the user: "how come it is see through?").
 */
function bushCore(sl, material) {
  const k = GARDEN.bush.core;
  const box = sl.shape === 'box';
  const mesh = new THREE.Mesh(box ? UNIT_BOX : BUSH_SHAPE, material);
  mesh.name = 'bush core';
  mesh.layers.set(NO_INK_LAYER);
  if (box) mesh.scale.set(sl.w - 0.15, sl.h - 0.08, sl.d - 0.15);
  else mesh.scale.set(sl.rx * k, sl.h * k, sl.rz * k);
  mesh.position.set(sl.at[0], baseOf(sl), sl.at[1]);
  return mesh;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // standing on its base

/**
 * Bract share of a clump at `height` (0 at the bed, 1 at the top): the user's mix, 60% leaves and
 * 40% flowers over the bush (GARDEN.bush.pink), evenly, only a little more towards the top (the top is
 * what the window looks down on). Tuned so the bract
 * cards come to about that share (stats.pink).
 */
const bractAt = (height) => GARDEN.bush.pink * (1.0 + 0.4 * THREE.MathUtils.smoothstep(height, 0.2, 1));

/**
 * A box hedge's leaf lumps (the isolated hedge in the plant preview, layered like the trees),
 * moved onto its slot. Lumps with their centre in the house are left out; single leaf cards that
 * would reach into it are dropped in createHedgeFoliage.
 */
function placedLumps(sl, seed) {
  const base = baseOf(sl);
  const out = [];
  const W = GARDEN.wind;
  for (const l of hedgeLumps([sl.w, sl.d, sl.h], seed)) {
    l.centre.x += sl.at[0];
    l.centre.y += base;
    l.centre.z += sl.at[1];
    const j = l.centre.clone().addScaledVector(l.normal, -W.lumpIn);
    l.wind = { limb: null, twig: [j.x, j.y, j.z, W.lumpIn + l.r] };
    if (lumpUnseen(sl, l.centre)) l.far = GARDEN.unseen.cards;
    if (!inHouse(l.centre)) out.push(l);
  }
  return out;
}

/**
 * The clumps covering a bougainvillea slot's outside (world space): rings up its straight sides
 * and over its dome. None close enough to the house for a card to show through the wall into the
 * room (the cards turn to face the camera, so they reach a clump and a card from their centre). More bracts higher up and on the outside (guess).
 */
function bushClumps(sl, seed) {
  const rand = mulberry32(seed);
  const B = GARDEN.bush;
  const base = baseOf(sl);
  const half = sl.h / 2;
  const out = [];
  const p = new THREE.Vector3();
  const clear = B.clump + B.card * 0.75;
  for (let y = base + B.clump * 0.4; y <= base + sl.h; y += B.spacing * 0.8) {
    const up = Math.max(0, y - base - half) / half;
    const f = Math.sqrt(Math.max(0, 1 - up * up));
    const ex = sl.rx * f;
    const ez = sl.rz * f;
    const n = Math.max(1, Math.round((2 * Math.PI * Math.hypot(ex, ez) * Math.SQRT1_2) / B.spacing));
    const turn = rand() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = turn + ((k + 0.3 * rand()) / n) * Math.PI * 2;
      const r = 0.95 + 0.1 * rand();
      p.set(sl.at[0] + ex * r * Math.cos(a), y + (rand() - 0.5) * B.spacing * 0.3, sl.at[1] + ez * r * Math.sin(a));
      if (inHouse(p, clear)) continue;
      const height = (p.y - base) / sl.h;
      const normal = new THREE.Vector3(Math.cos(a) / sl.rx, up / half, Math.sin(a) / sl.rz).normalize();
      out.push({ centre: p.clone(), normal, b: bractAt(height), wind: bushWind(sl, base, p) });
    }
  }
  return out;
}

/** The wind's branch data for a clump at `p` on a bush slot: its cane and its sprig (GARDEN.wind). */
function bushWind(sl, base, p) {
  const W = GARDEN.wind;
  const half = sl.h / 2;
  const around = (q) => Math.atan2((q.z - sl.at[1]) / sl.rz, (q.x - sl.at[0]) / sl.rx); // where on the slot's ellipse
  const share = (((around(p) / (2 * Math.PI)) % 1) + 1) % 1;
  const a = ((Math.floor(share * W.canes) + 0.5) / W.canes) * 2 * Math.PI;
  const limb = [
    sl.at[0] + 0.3 * sl.rx * Math.cos(a),
    base + 0.05 * sl.h,
    sl.at[1] + 0.3 * sl.rz * Math.sin(a),
    Math.hypot(Math.max(sl.rx, sl.rz), sl.h),
  ];
  // The sprig: the cell's centre, moved in along the bush's normal there.
  const c = new THREE.Vector3(
    Math.floor(p.x / W.sprig) + 0.5,
    Math.floor(p.y / W.sprig) + 0.5,
    Math.floor(p.z / W.sprig) + 0.5,
  ).multiplyScalar(W.sprig);
  const ac = around(c);
  const up = Math.max(0, c.y - base - half) / half;
  c.addScaledVector(new THREE.Vector3(Math.cos(ac) / sl.rx, up / half, Math.sin(ac) / sl.rz).normalize(), -W.sprigIn);
  return { limb, twig: [c.x, c.y, c.z, W.sprigIn + GARDEN.bush.clump] };
}

const inHouse = (p, m = 0.03) => p.x > WALLS.X0 - m && p.x < WALLS.X1 + m && p.z > WALLS.Z0 - m && p.z < WALLS.Z1 + m;

/**
 * Keeps the triangles of `mesh` whose vertices all lie inside the slot's volume grown by
 * `grown` (± noise), out of the house's walls and above the ground. Returns the share kept.
 */
function trim(mesh, sl, grown = GARDEN.grown) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const index = g.index ? g.index.array : [...Array(pos.count).keys()];
  const p = new THREE.Vector3();
  const inside = new Uint8Array(pos.count);
  for (let v = 0; v < pos.count; v++) {
    p.fromBufferAttribute(pos, v).applyMatrix4(mesh.matrixWorld);
    const reach = 1 + grown + GARDEN.grownNoise * noise(Math.round(p.x * 6), Math.round(p.y * 6), Math.round(p.z * 6));
    inside[v] = reachOf(sl, p) <= reach && p.y >= baseOf(sl) - 0.05 && !inHouse(p) ? 1 : 0;
  }
  const kept = [];
  for (let t = 0; t < index.length; t += 3)
    if (inside[index[t]] && inside[index[t + 1]] && inside[index[t + 2]])
      kept.push(index[t], index[t + 1], index[t + 2]);
  g.setIndex(kept);
  return kept.length / Math.max(1, index.length);
}

/** Places a vine in its hanging panel: scaled to the panel's height, its top centre at the top. */
function hang(vine, sl) {
  const holder = new THREE.Group();
  vine.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(vine);
  const size = box.getSize(new THREE.Vector3());
  const k = sl.h / size.y;
  vine.scale.setScalar(k);
  vine.position.set(-((box.min.x + box.max.x) / 2) * k, -box.max.y * k, -((box.min.z + box.max.z) / 2) * k);
  holder.add(vine);
  holder.rotation.y = sl.yaw ?? 0;
  holder.scale.x = sl.sx ?? 1; // `sx`: narrower than grown (fewer strands across), e.g. a thinner curtain
  holder.position.set(sl.at[0], sl.top, sl.at[1]);
  return holder;
}

/**
 * The garden of a layout, trimmed. Returns { group, stats, casters, dispose } (casters: the
 * blend's shadow casters, scene/style/blend.js);
 * the beds go into the house's builder (buildBeds).
 */
export function buildGarden({ layout, noVines = false }) {
  const group = new THREE.Group();
  group.name = 'garden';
  const disposables = [];
  const slots = layout.slots;
  const stats = { layout: layout.label, slots: slots.length, kept: {} };
  const coreMaterial = labelWind(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 'still'); // seen by the AO only (bushCore)
  disposables.push(coreMaterial);
  const casters = []; // the blend's painted shadows (scene/style/blend.js): the hedges as boxes, the bushes as crowns
  for (const [n, sl] of slots.entries()) {
    if (noVines && VINE_LAYERS.has(sl.layer)) continue;
    if (sl.shape === 'box')
      casters.push({ kind: 'box', at: [sl.at[0], baseOf(sl), sl.at[1]], hx: sl.w / 2, hz: sl.d / 2, h0: 0, h1: sl.h });
    else if (sl.shape !== 'hang' && !VINE_LAYERS.has(sl.layer))
      casters.push({
        kind: 'plant',
        id: 'mound',
        at: [sl.at[0], baseOf(sl), sl.at[1]],
        height: sl.h,
        radius: Math.max(sl.rx ?? 0.5, sl.rz ?? 0.5),
      });
    const kind = PLANTS[LAYERS[sl.layer].plant];
    if (sl.shape === 'box') {
      // A box hedge is its leaves alone, on a body only the AO sees: no shrub inside to trim.
      group.add(...bushParts(sl, n, coreMaterial, disposables, stats));
      continue;
    }
    const made = kind.create({ seed: 1 + (n % 5), lod: 'near', unseen: sl.unseen });
    if (sl.shape === 'hang') {
      // A vine hangs whole in its panel: scaled to its height, its top at the panel's top, uncut.
      labelShadow(made.group, { lights: sl.unseen ? [] : ['sun'] }); // the unseen one's falls outside the room
      group.add(hang(made.group, sl));
      disposables.push(made);
      continue;
    }
    disposables.push(made);
    const plant = made.group;
    plant.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry = o.geometry.clone(); // each copy its own geometry: trimming changes it
      const corner = o.geometry.attributes.corner; // a card's offset from its centre (bougainvillea)
      if (corner && kind === bougainvillea) {
        for (let i = 0; i < corner.array.length; i++) corner.array[i] *= GARDEN.cardScale;
        corner.needsUpdate = true;
      }
    });
    // Sizes. The bougainvillea keeps its generator's width (its cards are sized for that:
    // vegetation/stylised.js NATURAL_SIZE), but is drawn taller where its slot is taller than the
    // shrub (~2 m): a climber is the shrub stretched up the wall, then cut narrow. The rest are
    // scaled a little over their cut.
    plant.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(plant);
    const top = box.max.y;
    if (kind === bougainvillea) plant.scale.set(1, Math.max(1, (sl.h * 1.1) / top), 1);
    else plant.scale.setScalar((sl.h * 1.15) / top);
    plant.rotation.y = n * 1.7;
    plant.position.set(sl.at[0], baseOf(sl), sl.at[1]);
    plant.userData.windPlant = `garden ${n}`; // its stems, leaves and outer cards bend as one plant (scene/wind/)
    plant.updateMatrixWorld(true);
    const kept = [];
    // A bougainvillea's stems stay inside its leaves, and its own leaves keep close to the bush's
    // surface, not loose beyond it (the user: "the spread is so much that it is loose").
    const isB = kind === bougainvillea;
    plant.traverse((o) => o.isMesh && kept.push(trim(o, sl, isB ? (o.name === 'stems' ? -0.2 : 0.05) : GARDEN.grown)));
    stats.kept[`${sl.layer} ${n}`] = +(kept.reduce((a, k) => a + k, 0) / kept.length).toFixed(2);
    plant.traverse((o) => o.isMesh && disposables.push(o.geometry));
    if (kind === bougainvillea) {
      plant.traverse((o) => o.isMesh && o.geometry.attributes.corner && cardsMaskInk(o));
      // Out of the AO's depth and normal render (post/ao.js): its cards face the camera, which that
      // render does not do, so the AO saw the stems behind them and drew them through the leaves.
      plant.traverse((o) => o.isMesh && (o.userData.noAO = true));
    }
    group.add(plant);
    if (kind === bougainvillea) group.add(...bushParts(sl, n, coreMaterial, disposables, stats));
  }
  return { group, stats, casters, dispose: () => disposables.forEach((d) => d.dispose()) };
}

/** A bougainvillea slot's leaves (cards on clumps over its outside), a seen hedge's arching stems, and its AO body. */
function bushParts(sl, n, coreMaterial, disposables, stats) {
  const B = GARDEN.bush;
  const canes =
    sl.shape === 'box' && !sl.unseen
      ? hedgeCanes(1 + n, {
          x: [
            Math.max(sl.at[0] - sl.w / 2, GARDEN.unseen.x[0]) + 0.2,
            Math.min(sl.at[0] + sl.w / 2, GARDEN.unseen.x[1]) - 0.2,
          ],
          y: baseOf(sl) + sl.h,
          z: sl.at[1],
        })
      : { stems: [], lumps: [] };
  const leaves =
    sl.shape === 'box'
      ? createHedgeFoliage(
          1 + n,
          [...placedLumps(sl, 101 + n), ...canes.lumps],
          sl.unseen ? { ...HEDGE, atlas: GARDEN.unseen.atlas } : HEDGE,
          (p, size) => !inHouse(p, size * 0.75),
        )
      : createBushFoliage(1 + n, bushClumps(sl, 101 + n), {
          radius: B.clump,
          card: B.card,
          bractCard: B.card * B.bract,
          count: B.cards,
        });
  leaves.mesh.name = `bush ${n}`;
  leaves.mesh.userData.windPlant = `garden ${n}`; // one plant with the slot's shrub (scene/wind/)
  cardsMaskInk(leaves.mesh);
  leaves.mesh.userData.noAO = true;
  disposables.push(leaves);
  stats.pink ??= {};
  stats.pink[`${sl.layer} ${n}`] = +(leaves.bracts / (leaves.leaves + leaves.bracts)).toFixed(2);
  const parts = [leaves.mesh, bushCore(sl, coreMaterial)];
  if (canes.stems.length) {
    const wood = createHedgeStems(canes.stems);
    wood.mesh.userData.windPlant = `garden ${n}`;
    cardsMaskInk(wood.mesh); // no ink on them: a line each side turned them into black wire
    wood.mesh.userData.noAO = true;
    disposables.push(wood);
    parts.push(wood.mesh);
  }
  return parts;
}
