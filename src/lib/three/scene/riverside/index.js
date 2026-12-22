// What you see out of the windows of the Sarawak Malay house (#/interior): the Sarawak River at
// Kuching, with the Darul Hana Bridge and the State Legislative Assembly building on the far bank.
//
// Reference R3 (a painting supplied by the user; not in the repo) gives the view and its look: a
// muddy river curving past the house, a mown embankment on the far side, two roofed boats, the bridge on the left, the gold-roofed Assembly
// building on the right, blue sky with cumulus. site.js holds the layout (estimates read off the
// painting); sourced sizes are in assembly.js and bridge.js. Our own bank is the Kuching
// Waterfront's street and railing (pass e11, the user's choice and photos; waterfront.js). The
// house's garden (garden.js) replaced the old painted bush below the window.
//
// The view is built object by object, each after its skill in .claude/skills:
//   farbank            banks.js     procedural-geometry (swept cross-sections, contracts)
//   forecourt          forecourt.js procedural-architecture (the Assembly's river front; pass e7)
//   waterfront         waterfront.js procedural-geometry (pass e11: our side's street and railing)
//   river              water.js     water-optics
//   assembly: rebuilt from the user's Sketchfab model (pass w5, research/INTERIOR-NOTES.md).
//   boats: Kuching river taxis (penambang) in boats.js, gated against photos (pass w6).
//   bridge: the user's own model (bridge.js; scripts/build-bridge.mjs), loaded from its file.
//   skyline: removed in pass e7 (the user's far-bank renders and the river-front photo show trees there).
//   trees: the far bank's trees, palms and bushes (trees.js), removed in pass e14 (the user found them
//     ugly; see git history before that pass).
// `stage` (a list of the names above, plus 'sky') builds only those, to look at one object alone.
// The solids are on layer 0, so the ink pass outlines them like the room; the sky is on layer 1.
// All solids share one flat paint material: a part is one colour, and the ink pass draws a seam
// where two colours meet (toon.js). The haze is the scene fog.

import * as THREE from 'three';
import { paintPaving, paintAssembly, paintStylized, styleGain } from './paint.js';
import { paintSoftSky } from './sky.js';
import { createSunDisc } from './sunDisc.js';
import { SlotWriter, createContract } from './contract.js';
import { SITE, WINDOW_EYE } from '../world/site.js';
import { mulberry32 } from '../../../utils/rng.js';
import { buildForecourt, forecourtFrame, FORECOURT } from './forecourt.js';
import { OUTSIDE_THEME } from '../themes/index.js';
import { ASSEMBLY_STYLE } from '../themes/outside.js';
import { buildFarBank, BANK_PAINT } from './banks.js';
import { FAR_GRASS_GROUND } from './grass.js';
import { buildFarFur, FAR_FUR } from './fur.js';
import { createGrassBladeMaterial } from '../../vegetation/grassBlades.js';
import {
  bladePatches,
  farBankProposal,
  farBankShoreRow,
  rainTreesAtStairs,
  SHORE_ROW,
  bareKapokToRainAndTrumpet,
} from './plants.js';
import { BRIDGE, bridgePoint, bridgeClash, underBridge } from './bridgePlace.js';
import { bankRow } from './bankRow.js';
import { buildLayoutPlaceholders } from './landscapePlan.js';
import { farBankPlanEntries, farBankPlanFlora, plannedOut } from './farBankPlan.js';
import { buildFloraStylised } from '../../vegetation/stylised.js';
import { isGone, HIDDEN_FROM_VIEW } from './unseenPlants.js';
import { groupOf, isBlob, isCut } from './treeView.js';
import { DESIGN_BY_SEED } from '../../vegetation/plants/kuchingTree.js';
import { buildNearWaterfront } from './waterfront.js';
import { planAssembly, compileAssembly } from './assembly.js';
import { PENAMBANG, planBoat, compileBoat } from './boats.js';
import { checkBoats } from './placement.js';
import { createBridge } from './bridge.js';
import { createWater, fresnelF0, WAVES, FLOW, WIND } from './water.js';
import { createHyacinth } from './hyacinth.js';
import { NO_INK_LAYER, MIRROR_LAYER } from '../shared/layers.js';
import { createMirrorTrim } from '../style/mirrorTrim.js';
import { clayMaterial, FLAT_GREY } from '../shared/debugMaterials.js';
import { labelWind } from '../../windLabel.js';

// metres a tree under the bridge's landing tries stepping away from it (design choice)
const BRIDGE_STEPS = [3, 6, 9, 12, 15, 18, 21];
// m: the outside's plants are baked per square this size (vegetation/stylised.js `chunk`), so the
// view and the room's walls skip most squares (stage/viewCull.js). Measured 2026-12-08 at the seat:
// 30 m squares GPU 9.8 ms, CPU most; 60 m GPU 9.5 ms, CPU 6.7 ms (one mesh: 17.2 and 4.5 ms);
// 50 m strips along the river GPU 12.3 ms, CPU 6.3 ms. More squares, more draw calls.
const FLORA_CHUNK = 60;

export { SITE };
/** The mirrored camera of the river draws this layer: the outside without the water. Lights must be on it too. */
/** The pink tree in the left window (see createRiverside): where it stands [x, y, z], its height and width (m), its turn.
 * About 5 m from the house, on the line from the left and middle windows to the bridge's cut end, so its crown hides
 * that end from people walking in the room (the user, 2026-12-22: 'in a way that we dont see the bridge being cut in half'). */
export const LEFT_PINK = { at: [-6, SITE.ground, -11], height: 8, width: 9, yaw: 0.6 };

export const OBJECTS = ['farbank', 'forecourt', 'waterfront', 'river', 'assembly', 'bridge', 'boats', 'sky'];

// The sky is keyed down like the rest of the outdoors, so its blue survives an exposure set for
// the shaded room (themes/outside.js air.skyKey).
const SKY_KEY = OUTSIDE_THEME.air.skyKey;

/**
 * Builds the outside. `fog` is the scene's fog (the daylight haze: the sky's horizon and the
 * water use its colour too); `light` scales what gives off its own light, to match the scene's
 * lamps; `key` darkens the outdoor paint so it keeps its colour next to a room exposed for
 * shade; `mode` 'flat' or 'silhouette' are the checks the geometry skill asks for, 'clay' the
 * clay render of the clay theme (plain grey, no painted textures, no water shader); `stage` lists
 * the objects to build (default: all).
 */
// m from the window where the far trees' leaf clumps start to grow, the step and the most (a
// factor on the entry's own `leaves`): judged in the window view (2026-12-09).
const FAR_LEAVES = { from: 170, step: 0.25, max: 2 };
// m from the window beyond which the view's meshes may skip the ink pass (farInkMeshes): the
// ink's lines fade out by 26 m (style/toon.js fade), with room for the eye moving round the room.
const INK_CLEAR = 40;

// `low`: the lower details' leaf cards (tree.js LOW_CARDS; scene/index.js lowTrees). The plants never seen
// from the house are always left out (unseenPlants.js).
export function createRiverside({
  leafTight = 0,
  low = false,
  leafGrow = 1,
  keepMirror = false,
  branchReach = Infinity,
  compactPlants = false,
  gradientMap,
  seed = 0,
  fog,
  haze = OUTSIDE_THEME.air.daylight,
  light = 1,
  key = 1,
  sun,
  mode,
  stage,
  flora = null,
  layout = null,
  grass = null,
}) {
  const group = new THREE.Group();
  const disposables = [];
  const S = SITE;
  const reports = {};
  const w = new SlotWriter();
  const want = (name) => !stage || stage.includes(name);
  const copy = (from, to, dx = 0, dy = 0, dz = 0) => {
    const dst = w.slot(to);
    for (let i = 0; i < from.position.length; i += 3)
      dst.position.push(from.position[i] + dx, from.position[i + 1] + dy, from.position[i + 2] + dz);
    dst.normal.push(...from.normal);
    dst.uv.push(...from.uv);
    dst.uv1.push(...from.uv1);
    dst.hasUv1 ||= from.hasUv1;
    dst.color.push(...from.color);
    dst.triangles += from.triangles;
  };

  // --- The banks (banks.js) ---------------------------------------------------------------------
  // ?flora=stylised (the default; house/garden/plants.js and riverside/plants.js): the entries where the stylised plants stand.
  const floraEntries = [];
  const bladeFrom = w.slot('blade').triangles;
  if (want('farbank'))
    reports.farbank = buildFarBank(w, { seed, paint: flora === 'stylised' ? FAR_GRASS_GROUND : null });
  if (flora && want('farbank')) {
    const ticks = { 'far slope ticks': BANK_PAINT.tick };
    floraEntries.push(...bladePatches(w.slot('blade'), bladeFrom, ticks));
  }
  // Proposed far-bank planting (house/garden/plants.js and riverside/plants.js): markers only, a composition to judge.
  if (flora && want('farbank')) {
    const { place } = reports.farbank;
    const forecourt = forecourtFrame().xRange;
    floraEntries.push(
      ...farBankProposal({ place, forecourt, rand: mulberry32(613 + seed), stepPlanting: flora === 'stylised' }),
    );
    if (layout !== 'plan' && flora === 'stylised') {
      // Keep the beds from the seeded proposal and the bridge planting from the site plan.
      // Only the three existing grove/apron trees east of the bridge stay in place.
      const fixed = farBankPlanFlora(reports.farbank.groundAt, { leaves: SHORE_ROW.leaves }).filter(
        (e) => e.kind !== 'tree' || (e.at[0] > 0 && !isCut({ plant: { id: 'kuchingTree' }, at: e.at })),
      );
      for (let i = floraEntries.length - 1; i >= 0; i--) {
        if (floraEntries[i].kind === 'tree') floraEntries.splice(i, 1);
      }
      floraEntries.push(...fixed, ...bankRow(reports.farbank));
    } else {
      // Each tree keeps the design its place in the list gave it (vegetation/stylised.js: seed 1 +
      // index mod 5), pinned here so trees moved or left out below do not change the others.
      floraEntries.forEach((e, i) => {
        if (e.kind === 'tree' && e.seed == null) e.seed = 1 + (i % 5);
      });
      // A tree whose crown would reach into the bridge's far landing (the user saw some poking
      // through its ramps) steps away from the nearest deck, BRIDGE_STEPS metres at a time, onto the
      // ground there; one that finds no clear place is left out. SHORE_ROW.crown: the share of the
      // crown kept clear.
      const { groundAt } = reports.farbank;
      const clash = (e, x, z) => bridgeClash([x, z], (e.width * SHORE_ROW.crown) / 2, e.height);
      for (let i = floraEntries.length - 1; i >= 0; i--) {
        const e = floraEntries[i];
        const hit = e.kind === 'tree' && clash(e, e.at[0], e.at[2]);
        if (!hit) continue;
        const dx = e.at[0] - hit[0],
          dz = e.at[2] - hit[1],
          n = Math.hypot(dx, dz) || 1;
        const step = BRIDGE_STEPS.map((d) => [e.at[0] + (dx / n) * d, e.at[2] + (dz / n) * d]).find(
          ([x, z]) => !clash(e, x, z),
        );
        if (step) e.at = [step[0], groundAt(step[0], step[1]) - 0.05, step[1]];
        else floraEntries.splice(i, 1);
      }
      // The shore tree row (plants.js), clear of the trees above, with two trees at the bridge's far
      // ramp foot (the model's first end; BRIDGE.model.ends).
      const avoid = floraEntries.filter((e) => e.kind === 'tree').map((e) => [e.at[0], e.at[2]]);
      floraEntries.push(
        ...farBankShoreRow({
          place,
          forecourt,
          avoid,
          bridgeFoot: bridgePoint(BRIDGE.model.ends[0], S.bridge),
          underBridge,
        }),
      );
      rainTreesAtStairs(floraEntries, { place, forecourt });
      bareKapokToRainAndTrumpet(floraEntries, { place, forecourt, free: (e) => !clash(e, e.at[0], e.at[2]) });
      // The far bank planting plan (farBankPlan.js, the user's OK 2026-12-03): the trees it takes out
      // go, and its plants go in. Under ?layout=plan the plan is drawn as placeholders instead.
      if (layout !== 'plan') {
        for (let i = floraEntries.length - 1; i >= 0; i--)
          if (floraEntries[i].kind === 'tree' && plannedOut(floraEntries[i])) floraEntries.splice(i, 1);
        floraEntries.push(...farBankPlanFlora(groundAt, { leaves: SHORE_ROW.leaves }));
      }
    }
  }
  if (want('forecourt')) reports.forecourt = buildForecourt(w); // the Assembly's river front on the embankment (pass e7)
  if (want('waterfront')) reports.waterfront = buildNearWaterfront(w); // our side: the waterfront's street and railing (pass e11)
  // Our side's planting (verge trees, bank shrubs, the belt behind the house) was deleted on 2026-12-18 (the user: 'get rid of the trees too at our side').
  // One pink trumpet tree on our bank, its crown in the left window's view from the seat, over the bridge's cut end (the user,
  // 2026-12-18: 'i need a fully detailed pink tree on the left window to cover the empty bridge'). Seed 3: the trumpet
  // tree's design (kuchingTree.js DESIGN_BY_SEED); full detail at any distance, as every pink tree (nearAlways below).
  if (flora && want('waterfront'))
    floraEntries.push({
      group: 'proposed: rain tree (pink, left window)',
      kind: 'tree',
      ...LEFT_PINK,
      squash: 1,
      seed: 3,
      lod: 'near',
    });

  // --- Assembly building (planned, then compiled; measured on the user's Sketchfab model) -------
  if (want('assembly')) {
    const building = new SlotWriter();
    reports.assembly = compileAssembly(planAssembly(), building);
    // Scene materials by role. Since pass e15 the concrete and glass have their own painted map
    // (paint.js paintAssembly): each quad's 0..1 uv goes into the left half (glass) or the right
    // (concrete), inset so the halves do not bleed into each other.
    const slotOf = { gold: 'gold', rib: 'assembly', glass: 'assembly', stone: 'assembly' };
    // Pass e16 (?asm=c|cd): light painted in, as in a Ghibli background: darker at the foot, lighter
    // to the top, over the whole building (the glass keeps its colour).
    const lit = ASSEMBLY_STYLE && OUTSIDE_THEME.textures.assemblyStyle.light[ASSEMBLY_STYLE];
    if (lit && lit[0] !== lit[1]) {
      let y0 = Infinity,
        y1 = -Infinity;
      for (const s of building.slots.values())
        for (let i = 1; i < s.position.length; i += 3) {
          y0 = Math.min(y0, s.position[i]);
          y1 = Math.max(y1, s.position[i]);
        }
      for (const [name, s] of building.slots) {
        if (name === 'glass') continue;
        for (let i = 0; i < s.color.length; i++) {
          const t = (s.position[i - (i % 3) + 1] - y0) / (y1 - y0);
          s.color[i] = Math.min(1, s.color[i] * (lit[0] + (lit[1] - lit[0]) * t));
        }
      }
    }
    const inset = 4 / 512;
    const half = { glass: 0, rib: 0.5, stone: 0.5 };
    for (const [name, s] of building.slots) {
      if (name in half) {
        const uv = s.uv.map((v, i) =>
          i % 2 === 0 ? half[name] + inset + v * (0.5 - 2 * inset) : inset * 2 + v * (1 - 4 * inset),
        );
        s.uv.length = 0;
        s.uv.push(...uv);
      } else if (name === 'gold' && ASSEMBLY_STYLE) {
        // pass e16: the gold's own brushwork tile. A triangle written without uvs (all 0, 0) takes
        // the tile's middle, not its corner, so it is not all edge highlight.
        const uv = s.uv.slice();
        for (let t = 0; t < uv.length; t += 6) {
          if (uv.slice(t, t + 6).every((v) => v === 0)) uv.splice(t, 6, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5);
        }
        s.uv.length = 0;
        s.uv.push(...uv.map((v) => inset * 2 + v * (1 - 4 * inset)));
      }
      copy(s, slotOf[name], S.assembly.x, S.lawn, S.assembly.z);
    }
  }

  // --- Boats: Kuching river taxis (boats.js; planned, compiled, checked against photos) ---------
  // Off by default since 2026-12-03 (the user: they look bad); ?stage=boats still builds them.
  if (stage?.includes('boats')) {
    reports.boats = S.boats.map((b) => compileBoat(planBoat(PENAMBANG, b.scheme), w, b, S.water));
    reports.boatPlacement = checkBoats(S.boats); // where they sit in the window shot (placement.js)
  }

  // --- Geometry per material -------------------------------------------------------------------
  const geometry = (name) => {
    const s = w.slot(name);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(s.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(s.color, 3));
    return g;
  };
  const hazeStyle = new THREE.Color(haze).getStyle().slice(4, -1);
  const skySeed = (OUTSIDE_THEME.sky.seed ?? 0) + seed; // the sky's own seed (themes/outside.js sky.seed)
  const skyStyle = { ...OUTSIDE_THEME.sky[OUTSIDE_THEME.sky.style], haze: hazeStyle };
  const textures = {
    sky: paintSoftSky(25 + skySeed, skyStyle), // no clouds: takram's are drawn over it (post/takramClouds.js)
  };
  if (w.slots.has('paving')) textures.paving = paintPaving(61, OUTSIDE_THEME.textures.paving); // the waterfront's street (pass e11)
  const asmStyle = OUTSIDE_THEME.textures.assemblyStyle;
  if (w.slots.has('assembly'))
    textures.assembly = paintAssembly(71, OUTSIDE_THEME.textures.assembly, ASSEMBLY_STYLE, asmStyle); // the Assembly's glass and concrete (pass e15)
  if (ASSEMBLY_STYLE && w.slots.has('gold')) textures.gold = paintStylized(73, ASSEMBLY_STYLE, asmStyle); // ?asm=c|d|cd (pass e16)
  disposables.push(...Object.values(textures));
  const toon = ({ map, side = THREE.FrontSide } = {}) => {
    let m;
    if (mode === 'silhouette') m = new THREE.MeshBasicMaterial({ color: '#000000', fog: false, side });
    else if (mode === 'flat') m = new THREE.MeshToonMaterial({ gradientMap, color: FLAT_GREY, side });
    else if (mode === 'clay') {
      // plain grey, lit as it is; keyed down like the paint so sunlit ground does not burn out
      m = clayMaterial({ side });
      m.color.multiplyScalar(key);
    } else {
      m = new THREE.MeshToonMaterial({ gradientMap, vertexColors: true, side, map: map ?? null });
      m.color.multiplyScalar(key);
    }
    disposables.push(m);
    return m;
  };
  const materials = {
    paint: toon(),
    blade: toon({ side: THREE.DoubleSide }),
    gold: toon({ side: THREE.DoubleSide }), // the Assembly building's gold: plain paint; its folds come from the facets
    flag: toon({ side: THREE.DoubleSide }), // the forecourt's flags: their own mesh, which the wind moves (scene/wind/)
  };
  // The waterfront's street (pass e11): its colour is the painted map; flat and clay modes leave it plain.
  if (textures.paving) materials.paving = toon({ map: mode ? null : textures.paving });
  // The Assembly's concrete and glass (pass e15): vertex colours times the painted map.
  if (textures.assembly) materials.assembly = toon({ map: mode ? null : textures.assembly });
  // Pass e16 (?asm=c|d|cd): the gold gets its brushwork map, and both are brightened by the
  // paper's inverse so the light strokes can rise above the plain colour.
  if (ASSEMBLY_STYLE && !mode) {
    if (textures.gold) {
      materials.gold = toon({ side: THREE.DoubleSide, map: textures.gold });
      materials.gold.color.multiplyScalar(styleGain(asmStyle));
    }
    if (materials.assembly) materials.assembly.color.multiplyScalar(styleGain(asmStyle));
  }
  // The forecourt's flags (forecourt.js) move in the wind (scene/wind/), from their size: each
  // `length` m out from its pole and `height` m deep, resting with its foot drawn in by `droop`.
  if (materials.flag)
    labelWind(materials.flag, 'flag', {
      length: FORECOURT.flags.flag[0],
      height: FORECOURT.flags.flag[1],
      droop: FORECOURT.flags.droop,
    });
  for (const name of Object.keys(materials)) {
    if (!w.slots.has(name)) continue;
    const mesh = new THREE.Mesh(geometry(name), materials[name]);
    disposables.push(mesh.geometry);
    mesh.name = name;
    // The paving is not mirrored: the river hides its reflection behind the kerb and the edge
    // face (pass e11 tidy: 0.003% of the window shot's pixels change, under the 1% rule).
    if (name !== 'paving') mesh.layers.enable(MIRROR_LAYER);
    group.add(mesh);
  }

  // --- The river: one plane at the water level, under both banks' toes (water.js) --------------
  // It mirrors everything else out here: those meshes are also on MIRROR_LAYER, the water is not.
  const E = S.extent;
  const water = createWater({
    keep: keepMirror,
    level: S.water,
    layer: MIRROR_LAYER,
    pale: haze,
    fog,
    light: light * SKY_KEY,
    key,
    sun,
  });
  disposables.push(water);
  const wind = { strength: WIND.strength, dir: [...WIND.dir] }; // the one wind control (setWind below)
  water.setWind(wind.strength, wind.dir);
  const hasRiver = want('river') && mode !== 'silhouette' && mode !== 'clay'; // the plain river mirrors nothing
  if (want('river')) {
    const river = new THREE.PlaneGeometry(E.x1 - E.x0, E.z1 - E.z0, 1, 1)
      .rotateX(-Math.PI / 2)
      .translate((E.x0 + E.x1) / 2, S.water, (E.z0 + E.z1) / 2);
    river.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(new Array(river.attributes.position.count * 3).fill(0.5), 3),
    ); // one part, for the ink pass
    let riverMaterial = water.material;
    if (mode === 'silhouette') {
      riverMaterial = new THREE.MeshBasicMaterial({ color: '#8a8a8a', fog: false });
      disposables.push(riverMaterial);
    } else if (mode === 'clay') riverMaterial = toon();
    const riverMesh = new THREE.Mesh(river, riverMaterial);
    disposables.push(river);
    riverMesh.name = 'water';
    group.add(riverMesh);
    const c = createContract('river');
    c.is('waves in the shared list', WAVES.length, 5);
    c.max('steepest band (k A)', Math.max(...WAVES.map((v) => v.k * v.amplitude)), 0.08);
    c.max(
      'summed steepness (q k A), below 1: no loops',
      WAVES.reduce((a, v) => a + v.q * v.k * v.amplitude, 0),
      1,
    );
    c.near(
      'phase speed of the longest band (m/s) = sqrt(g / k)',
      WAVES[0].omega / WAVES[0].k,
      Math.sqrt((9.81 * WAVES[0].length) / (2 * Math.PI)),
      1e-6,
    );
    c.near('Fresnel at normal incidence, from the air', fresnelF0(false), 0.0204, 0.0005);
    c.near('Fresnel at normal incidence, from below (the same)', fresnelF0(true), fresnelF0(false), 1e-9);
    reports.river = {
      contract: c.assert(),
      stats: {
        waves: WAVES.map((v) => ({
          length: v.length,
          amplitude: v.amplitude,
          slope: +(v.k * v.amplitude).toFixed(4),
          speed: +(v.omega / v.k).toFixed(2),
        })),
      },
    };
  }

  // --- Sky: a painted dome; its horizon is the haze colour (layer 1: no ink) -------------------
  // and the sun's disc (sunDisc.js). The clouds are takram's (post/takramClouds.js).
  let sunDisc = null;
  if (want('sky')) {
    const skyMat = new THREE.MeshBasicMaterial({
      map: mode === 'silhouette' || mode === 'clay' ? null : textures.sky,
      color: '#ffffff',
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    skyMat.color.setScalar(mode === 'silhouette' ? light * 2 : light * SKY_KEY * (OUTSIDE_THEME.sky.gain ?? 1));
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1300, 32, 16), skyMat);
    sky.rotation.y = 1.1 + skySeed;
    sky.renderOrder = -1;
    sky.name = 'sky';
    sky.layers.set(NO_INK_LAYER);
    sky.layers.enable(MIRROR_LAYER);
    disposables.push(skyMat, sky.geometry);
    group.add(sky);
    if (mode !== 'silhouette' && mode !== 'clay' && sun) {
      sunDisc = createSunDisc({ toSun: sun, sky: skyMat.color });
      group.add(sunDisc.group);
      disposables.push(sunDisc);
    }
  }

  // What was built: triangles per mesh, against the budget.
  const triangles = {};
  let total = 0;
  for (const m of group.children) {
    if (!m.geometry) continue; // the sun's disc (a group)
    const n = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    triangles[m.name] = n;
    total += n;
  }
  const budget = createContract('outside budget');
  // 155,196 built (pass e11, both waterfronts). The user set no limit; the history of this number
  // (95,000 to 240,000 and back) is in research/INTERIOR-NOTES.md, pass by pass.
  budget.max('triangles', total, 160000);
  budget.max('meshes (draw calls)', group.children.filter((m) => m.geometry).length, 9); // 6 since pass e5 (the mud and turf meshes went with the near bank); 7 since e11 (the paving); 8 since e15 (the Assembly's painted concrete and glass); 9 since the wind (the flags, 2026-12-04); the sun's disc is its own group (sunDisc.js, one small draw)
  reports.budget = { contract: budget.assert() };
  const stats = { triangles: total, meshes: group.children.filter((m) => m.geometry).length, perMesh: triangles };

  // The bridge (bridge.js): the user's model, its own mesh with its painted albedo. Loaded from its
  // file, so it is added after the budget (about 52,000 triangles; stats.bridge once loaded).
  let bridgePending = false;
  let setBridgeHidden = null; // the bridge's setHidden (bridge.js)
  if (want('bridge')) {
    const splash = {
      time: water.material.uniforms.uTime,
      wind: water.material.uniforms.uWindStrength,
      flow: FLOW.dir,
      color: water.material.uniforms.uFoam.value.toArray(),
    };
    const bridge = createBridge({
      place: S.bridge,
      water: S.water,
      bankY: S.ground,
      material: toon({ side: THREE.DoubleSide }),
      flagMaterial: toon({ side: THREE.DoubleSide }),
      painted: !mode,
      sun,
      splash,
    });
    disposables.push(bridge);
    group.add(bridge.mesh);
    setBridgeHidden = bridge.setHidden;
    bridgePending = true;
    bridge.ready
      .then((r) => {
        if (!r) return; // disposed while it loaded
        reports.bridge = r;
        stats.bridge = r.triangles;
        if (!mode) water.setPiers(r.footprints); // the foam round the piers (water.js)
      })
      .catch((e) => e.name !== 'AbortError' && console.error('[bridge]', e))
      .finally(() => (bridgePending = false));
  }

  // Floating water hyacinth drifting down the river (hyacinth.js), also after the budget: two
  // instanced meshes, moved each frame.
  const hyacinth = want('river')
    ? createHyacinth({ level: S.water, material: toon(), rand: mulberry32(907 + seed), layers: [MIRROR_LAYER] })
    : null;
  if (hyacinth) {
    disposables.push(hyacinth);
    group.add(hyacinth.mesh);
    reports.hyacinth = hyacinth.report;
  }

  // ?flora=stylised: the approved plants at the same entries (vegetation/stylised.js), also after the budget.
  // ?layout=plan: the far bank planting plan (farBankPlan.js) and today's trees as placeholders
  // coloured by role, in place of the detailed trees; the trees the plan takes out are left out.
  if (layout === 'plan' && reports.farbank) {
    const trees = floraEntries.filter((e) => e.kind === 'tree' && !plannedOut(e));
    const plan = farBankPlanEntries(reports.farbank.groundAt);
    const marks = buildLayoutPlaceholders(trees, plan);
    disposables.push(marks);
    group.add(marks.group);
    reports.layout = marks.counts;
    for (let i = floraEntries.length - 1; i >= 0; i--) if (floraEntries[i].kind === 'tree') floraEntries.splice(i, 1);
  }
  // Far detailed Kuching trees take bigger leaf clumps by their distance from the window (the
  // user, 2026-12-09: "some of the trees still look bare bones ... make it as good as the other
  // trees"): past FAR_LEAVES.from metres a crown's cards shrink below a pixel or two and its
  // branches show through. The factor grows with the distance (in FAR_LEAVES.step steps, so copies
  // still share models) up to FAR_LEAVES.max; the branches stay full. Not the belt behind the house.
  for (const e of floraEntries) {
    if (e.kind !== 'tree' || !/^proposed: rain tree/.test(e.group) || /behind the house/.test(e.group)) continue;
    const d = Math.hypot(e.at[0] - WINDOW_EYE[0], e.at[2] - WINDOW_EYE[2]);
    const grow = Math.min(
      FAR_LEAVES.max,
      Math.max(1, Math.round(d / FAR_LEAVES.from / FAR_LEAVES.step) * FAR_LEAVES.step),
    );
    if (grow > 1) e.leaves = (e.leaves ?? 1) * grow;
  }
  const stylised =
    flora === 'stylised'
      ? buildFloraStylised(floraEntries, {
          eye: WINDOW_EYE,
          layer: MIRROR_LAYER,
          chunk: FLORA_CHUNK,
          leafGrow,
          leafTight,
          low,
          removed: (c) => isGone(c) || isCut(c),
          compact: compactPlants,
          branchReach,
          // The pink trumpet trees are the full detailed tree at any distance, not the far blob crown (the
          // user, 2026-12-09: "putting the pink tree as normal trees ... dont reduce the detail"); the
          // river shows their lite copy, as for every near tree. Not the belt behind the house (never seen).
          // Their crowns like the rain trees' (treeStudies.js tabebuiaDense), so the pink holds far off.
          // Blob or full by the user's line in the window view (treeView.js isBlob; the user, 2026-12-18:
          // "everything ahead of the red line are blobs ... get rid of every other blobs"); the trees
          // inside their circle left out (isCut).
          far: (c) => (c.plant.id === 'kuchingTree' ? isBlob(c) : null),
          nearAlways: (c, seed) =>
            c.plant.id === 'kuchingTree' &&
            DESIGN_BY_SEED[(seed - 1) % DESIGN_BY_SEED.length] === 'tabebuia' &&
            !/behind the house/.test(c.group) && { variant: 'tabebuiaDense' },
          // The Graphics panel's tree detail (setTrees): every tree and bush in a band by its place in the
          // window view (treeView.js groupOf); the trees by the stairs and our side's verge trees with the
          // hero. The far pink ones above are in the bands with the rest (the user, 2026-12-10: "include
          // them with the other trees in the sliders").
          trees: {
            ids: ['kuchingTree'],
            bushes: ['oakBush'],
            from: [WINDOW_EYE[0], WINDOW_EYE[2]],
            keep: (c) => /by the stairs|near verge/.test(c.group),
            group: (c) => groupOf(c, { kept: /by the stairs|near verge/.test(c.group) }),
          },
          // The plants never seen from inside the house that leave the view (unseenPlants.js), for the
          // scene's setHidden, always on.
          hidden: HIDDEN_FROM_VIEW,
        })
      : null;
  if (stylised) group.add(stylised.group);
  // ?flora=stylised: the far bank covered in grass like fur (fur.js), over its dark-green ground
  // (grass.js FAR_GRASS_GROUND). One instanced draw, after the budget like the plants. Layer 1: the
  // ink pass would outline every blade.
  let furMaterial = null;
  let furMirror = null; // the far grass's mirror copy (fur.js mirrorFur): setReflection
  let setFurGrass = null; // the far grass's Graphics settings (fur.js farFurGrass): setGrass
  if (flora === 'stylised' && want('farbank')) {
    // The blades in the trees' cel shading (FAR_FUR.cel), strong by default (the user's OK, 3 Dec
    // 2026); ?grass=soft for the softer one, ?grass=off for the plain toon blades.
    const pick = grass ?? FAR_FUR.cel.default;
    const cel = !mode && FAR_FUR.cel.strengths[pick] ? pick : null;
    furMaterial = cel ? createGrassBladeMaterial(cel) : toon({ side: THREE.DoubleSide });
    if (cel) disposables.push(furMaterial);
    const fur = buildFarFur(reports.farbank, { seed, material: furMaterial, cel });
    for (const mesh of fur.meshes) mesh.layers.set(NO_INK_LAYER); // the view only: the mirror takes the thinned copy (fur.js MIRROR_FUR)
    fur.mirror.layers.set(MIRROR_LAYER);
    disposables.push(...fur.meshes.map((mesh) => mesh.geometry), fur.mirror.geometry);
    furMirror = fur.mirror;
    setFurGrass = fur.setGrass;
    group.add(...fur.meshes, fur.mirror);
    reports.farFur = { stats: fur.stats };
  }

  // What casts the blend's shadows (scene/style/blend.js): each part says its own (a builder's
  // report's `shadows`: the far bank's street edges, the near waterfront's benches, railing, steps
  // and edges; the plants where they stand), and the paint that takes them.
  const casters = [...(stylised?.placed ?? []), ...Object.values(reports).flatMap((r) => r?.shadows ?? [])];
  const ground = mode
    ? { toon: [], toonUp: [], cel: [] }
    : {
        toonUp: [materials.paint, materials.paving].filter(Boolean),
        toon: [materials.blade, ...(furMaterial && !furMaterial.isShaderMaterial ? [furMaterial] : [])],
        cel: furMaterial?.isShaderMaterial ? [furMaterial] : [],
      };

  // The Graphics panel's Reflection detail (style/mirrorTrim.js): the mirror's triangles cut, the
  // insides and backs of the plants and the thin poles first; scored from the window's eye under the water.
  const mirrorTrim = createMirrorTrim(group, {
    layer: MIRROR_LAYER,
    eye: [WINDOW_EYE[0], 2 * S.water - WINDOW_EYE[1], WINDOW_EYE[2]],
  });
  let bridgeWas = bridgePending; // the bridge loads later: the trim takes it in then

  return {
    group,
    reports,
    /** The Reflection detail's last cut: { meshes, triangles, kept, ms } (style/mirrorTrim.js). */
    mirrorTrim: mirrorTrim.stats,
    stats,
    /** The blend's shadow casters ({ kind, at, ... }, scene/style/blend.js shadowShapes). */
    casters,
    /** The materials that take the blend's shadows: { toon, toonUp, cel }. */
    ground,
    /** True while the bridge's model is still loading. */
    get pending() {
      return bridgePending;
    },
    /** The sun's disc (sunDisc.js; its update(light) each frame), or null. */
    sunDisc,
    /** ?flora=stylised: the plants' group (baked per FLORA_CHUNK square), or null: the view's culling (stage/viewCull.js). */
    flora: stylised?.group ?? null,
    floraPlaced: stylised?.placed ?? [], // where each outside plant stands (research/memory/treemap.mjs)
    /** ?flora=stylised: { copies, triangles, meshes } of the plants, or null. */
    floraStats: stylised?.stats ?? null,
    /**
     * How much of the river's reflection is drawn (the Graphics panel, quality.js): `trees` the lite
     * trees and bushes, `grass` the far bank's grass, each 0 (none) .. 1 (all); `detail` the share
     * of the reflection's triangles kept (style/mirrorTrim.js; the grass's blades too), 1 all.
     */
    /** The River reflection setting: kept while still (true) or drawn every frame (water.js setKeep). */
    setMirrorKept: (on) => water.setKeep(on),
    setReflection({ trees = 1, grass = 1, detail = 1 } = {}) {
      stylised?.setMirrorAmount(trees);
      furMirror?.userData.setAmount(grass * detail);
      mirrorTrim.set(detail);
      mirrorTrim.dirty();
    },
    /**
     * The far bank's grass in the view (the Graphics panel, quality.js): density 0..1 of the built
     * blades, detail 'high' | 'low' (fur.js farFurGrass). Returns { fine, coarse, triangles }, or null without the grass.
     */
    setGrass(settings) {
      return setFurGrass?.(settings) ?? null;
    },
    /**
     * The trees' detail by group (the Graphics panel, quality.js): `zones` ({ hero, best, second,
     * third, worst }, -1..1; treeView.js), `branches` the Branch detail (vegetation/stylised.js setTrees). Returns { triangles, rebuilt, models, ms }, or null without the plants.
     */
    /**
     * After the Graphics settings are applied at load: the plants' undrawn meshes go, the
     * reflection's trim scores what is left, and the plants' vertex data leaves the page once it is
     * on the graphics card (vegetation/stylised.js prune, release). The outline trim must have scored first.
     */
    prune() {
      stylised?.prune();
    },
    release(draw) {
      mirrorTrim.dirty();
      mirrorTrim.update();
      stylised?.release(draw);
    },
    setTrees(settings) {
      const drawn = stylised?.setTrees(settings) ?? null;
      // The reflection's trim shares the old geometries' vertex data, now freed: it is worked out again.
      if (drawn?.rebuilt) mirrorTrim.dirty();
      return drawn;
    },
    /**
     * The plants never seen from inside the house (unseenPlants.js) and the bridge's unseen triangles
     * (bridgeSeen.js) left out of the view or not (always out: scene/index.js applyTrees). Returns whether that changed.
     */
    setHidden(on) {
      const plants = stylised?.setHidden(on) ?? false;
      const bridge = setBridgeHidden?.(on) ?? false;
      if (plants || bridge) mirrorTrim.dirty();
      return plants || bridge;
    },
    /** The far Kuching trees (blob crowns) shown or not (the Graphics panel's Blob trees). Returns whether that changed. */
    setBlobs(on) {
      const changed = stylised?.setBlobs(on) ?? false;
      if (changed) mirrorTrim.dirty();
      return changed;
    },
    /** The trees' and bushes' branches in the river or not (the Graphics panel's Reflected branches). Returns whether that changed. */
    setMirrorBranches(on) {
      const changed = stylised?.setMirrorBranches(on) ?? false;
      if (changed) mirrorTrim.dirty();
      return changed;
    },
    /**
     * The view's meshes the ink pass draws (layer 0) that lie wholly further than INK_CLEAR m from
     * the window: the ink pass leaves them out at Light outlines, where their lines were 0 (the
     * trees, the pedada, the bridge...). Worked out on each call, from where they are now.
     */
    farInkMeshes() {
      group.updateMatrixWorld(true);
      const out = [];
      const sphere = new THREE.Sphere();
      group.traverse((m) => {
        if (!m.isMesh || !m.layers.isEnabled(0) || m.name.includes('(lite)')) return;
        if (m.isInstancedMesh) {
          if (!m.boundingSphere) m.computeBoundingSphere();
          sphere.copy(m.boundingSphere);
        } else {
          if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
          sphere.copy(m.geometry.boundingSphere);
        }
        sphere.applyMatrix4(m.matrixWorld);
        const { center, radius } = sphere;
        if (
          Number.isFinite(radius) &&
          Math.hypot(center.x - WINDOW_EYE[0], center.y - WINDOW_EYE[1], center.z - WINDOW_EYE[2]) - radius > INK_CLEAR
        )
          out.push(m);
      });
      return out;
    },
    /** Moves the water and what floats on it. t in seconds (dt unused). */
    update(t) {
      water.tick(t);
      hyacinth?.update(t, wind);
    },
    /** The wind on the river: strength 0 (still) .. 1, and the direction it blows towards [x, z] (optional). */
    setWind(strength, dir) {
      wind.strength = THREE.MathUtils.clamp(strength, 0, 1);
      if (dir) wind.dir = [...dir];
      water.setWind(wind.strength, wind.dir);
    },
    /** The river's wind as uniforms (uWind, uWindStrength, uWindTime), for the plants' wind to share (wind/). */
    windUniforms: {
      uWind: water.material.uniforms.uWind,
      uWindStrength: water.material.uniforms.uWindStrength,
      uWindTime: water.material.uniforms.uWindTime,
    },
    /** Draws the river's mirror image. Call each frame before the scene is drawn. */
    renderMirror(renderer, scene, camera) {
      if (bridgeWas !== bridgePending) {
        bridgeWas = bridgePending;
        mirrorTrim.dirty();
      }
      if (mirrorTrim.update()) water.redraw(); // what the river shows changed: a kept image is drawn again
      if (hasRiver && group.visible) water.renderMirror(renderer, scene, camera);
    },
    setWaterView(v) {
      water.material.uniforms.uView.value = v;
    },
    dispose() {
      mirrorTrim.dispose();
      for (const d of disposables) d.dispose();
      stylised?.dispose();
    },
  };
}
