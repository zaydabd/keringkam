// The house, one of the scene's two items (the other is riverside/): the room, its furniture,
// curtains and fabrics, the house's shell, and the garden and plants round it. Where the garden
// ends, the riverside starts. scene/index.js wires it in; like every item it returns
// { group, update(t, dt), dispose() }, plus what the rest of the scene needs from it.

import * as THREE from 'three';
import { paintPlanks, paintCurtain, paintDecor, paintGlow } from './paint.js';
import { setPaintDetail } from '../paint/core.js';
import { PLAN } from '../world/plan.js';
import { Builder } from './builder.js';
import { buildRoom } from './room.js';
import { buildExterior } from './exterior.js';
import { buildLattice } from './lattice.js';
import { buildCurtains, CURTAIN } from './curtains.js';
import { buildSeat, furnitureOverlaps, buildTable } from './furniture.js';
import { buildHangings } from './hangings.js';
import { buildPots } from './pots.js';
import { roomPlantsProposal, floorPots } from './garden/plants.js';
import { buildFloraStylised } from '../../vegetation/stylised.js';
import { gardenChoice, buildGarden, buildBeds } from './garden/garden.js';
import { joinVines } from '../../vegetation/joinVines.js';
import { joinMeshes, shareColours } from '../../vegetation/joinMeshes.js';
import { shadeWalls, shadePleats, glossBoards, blockBacklight, buildContactShadows } from './surfaces.js';
import { createFloorMirror } from './floorMirror.js';
import { loadFabrics } from './fabricLoader.js';
import { NO_INK_LAYER, INK_COVER_LAYER, coverInk } from '../shared/layers.js';
import { clayMaterial, FLAT_GREY } from '../shared/debugMaterials.js';
import { labelWind } from '../../windLabel.js';
import { labelShadow } from '../../shadowLabel.js';

/**
 * Builds the house. `theme` is the room's theme, `light` its overall level, `sky` the sky light
 * (the contact shadows fall its way), `TX` the texture detail setting (quality.js TEXTURES),
 * `mirrorFloor` whether the floor mirrors the room.
 * Returns { group, update, dispose, fabrics, stats }: `fabrics` is the fabric loader
 * (house/fabricLoader.js, which adds its own group to `scene`).
 */
export function createHouse({
  renderer,
  scene,
  camera,
  theme: THEME,
  params,
  debug,
  clay,
  off,
  seed,
  stage,
  flora,
  TX,
  gradientMap,
  light: LIGHT,
  sky,
  mirrorFloor = false,
  onFabricsMade,
  onFabricsPlaced,
  onFabricsFull,
}) {
  const owned = [];
  const own = (x) => (x && owned.push(x), x);
  const num = (k) => (params.has(k) ? Number(params.get(k)) || 0 : null);
  const L = THEME.light;
  const group = new THREE.Group();
  group.name = 'house';
  const stats = {};
  const T = THEME.textures;
  // The room's painted textures at twice their size on a drawing buffer of ratio 1.5 or more (the
  // texture detail setting, quality.js TEXTURES): seen from the seat, a plank texel covered about
  // 1.3-2.7 screen pixels at 2x (512 texels a metre), so the grain was magnified into blur.
  // ?paint=1 keeps the designed size. Made at load: changing the setting reloads the page.
  const paintAt = num('paint') ?? (renderer.getPixelRatio() >= TX.paintDetailFrom ? 2 : 1);
  const paintWas = setPaintDetail(paintAt);
  // Those a theme may paint its own way: its part of the theme's textures, and the painter.
  const PAINTED = {
    planks: [(from) => from.planks.boards, (look) => paintPlanks(1 + seed, look)],
    floor: [(from) => from.planks.floor, (look) => paintPlanks(9 + seed, look)],
    wall: [(from) => from.planks.wall, (look) => paintPlanks(5 + seed, look)],
    valance: [(from) => from.curtains.valance, (look) => paintCurtain(12 + seed, look)],
    sheer: [(from) => from.curtains.drape, (look) => paintCurtain(16 + seed, look)],
    decor: [(from) => from.decor, (look) => paintDecor(14, look)],
  };
  const textures = {
    ...Object.fromEntries(Object.entries(PAINTED).map(([k, [part, paint]]) => [k, paint(part(T))])),
    blob: paintGlow('round'),
    footBlob: paintGlow('contact'),
  };
  setPaintDetail(paintWas);
  // Another theme's textures (themes/index.js), painted into the ones the materials already have, one
  // a frame. A later call takes over from one still at it.
  const shownPart = Object.fromEntries(Object.entries(PAINTED).map(([k, [part]]) => [k, part(T)]));
  let turn = 0;
  async function repaint(next) {
    const mine = ++turn;
    for (const [k, [part, paint]] of Object.entries(PAINTED)) {
      if (part(next) === shownPart[k]) continue;
      shownPart[k] = part(next);
      const was = setPaintDetail(paintAt);
      const fresh = paint(shownPart[k]);
      setPaintDetail(was);
      textures[k].image = fresh.image;
      textures[k].needsUpdate = true;
      await new Promise(requestAnimationFrame);
      if (mine !== turn) return false;
    }
    return true;
  }
  const aniso = Math.min(TX.anisotropy, renderer.capabilities.getMaxAnisotropy());
  for (const t of Object.values(textures)) own(t).anisotropy = aniso;
  const D = THREE.DoubleSide;
  const M = THEME.materials;
  const G = THEME.glow;
  const materials = {};
  for (const [key, color, map, extra] of [
    ['floor', M.floor, textures.floor],
    ['wall', M.wall, textures.wall],
    ['ceiling', M.ceiling, textures.wall],
    ['frame', M.frame, textures.planks],
    ['wood', M.wood, textures.planks],
    ['top', M.top, textures.planks],
    ['lattice', M.lattice, textures.planks],
    [
      'valance',
      M.valance,
      textures.valance,
      { side: D, emissive: G.valance, emissiveMap: textures.valance, emissiveIntensity: L.glow.valance },
    ], // lit from behind
    [
      'sheer',
      M.sheer,
      textures.sheer,
      { side: D, emissive: G.sheer, emissiveMap: textures.sheer, emissiveIntensity: L.glow.sheer },
    ],
    ['decor', M.decor, textures.decor],
    ['plain', M.plain, null], // painted and glazed small things, each part its own colour
    ['ties', M.plain, null], // the curtains' ties: apart, for they cast no shadow
    ['weave', M.weave, textures.planks], // the mats' strips, each its own colour
    // The house outside (house/exterior.js)
    ['clad', M.clad, textures.wall],
    ['zinc', M.zinc, null],
    ['trim', M.trim, textures.planks],
    ['post', M.post, textures.planks],
    ['concrete', M.concrete, null],
    ['ground', M.ground, null],
    ['earth', M.earth, null],
  ]) {
    if (clay) {
      // Plain grey, lit as it is.
      materials[key] = clayMaterial({ fog: false, side: extra?.side ?? THREE.FrontSide });
      continue;
    }
    materials[key] = new THREE.MeshToonMaterial({ color, map, vertexColors: true, gradientMap, fog: false, ...extra });
    materials[key].emissiveIntensity *= LIGHT;
    if (debug === 'flat') {
      materials[key].map = null;
      materials[key].color.set(FLAT_GREY);
    }
  }

  // The curtains move in the wind (scene/wind/), from where they hang: the back windows' sheers
  // from the rod under the valance, tied back at the tie; the side window's (on the right wall)
  // loose from its rod to its sill. The valances stir at their hem.
  const Wn = PLAN.window;
  labelWind(materials.sheer, 'curtain', {
    valance: [...Wn.valance],
    tie: Wn.tie,
    rod: CURTAIN.rod,
    top: Wn.y1,
    sideWall: PLAN.room.x1,
    sideSill: PLAN.sideWindow.y0,
    near: [
      PLAN.settee.x - PLAN.settee.w / 2,
      PLAN.settee.x + PLAN.settee.w / 2,
      PLAN.settee.back,
      CURTAIN.beforeSettee,
    ],
  });
  labelWind(materials.valance, 'valance', { valance: [...Wn.valance] });
  for (const m of Object.values(materials)) own(m);
  if (!clay) shadeWalls(materials.wall, PLAN.room.top, L.windowWallShade);
  if (!clay) for (const m of [materials.sheer, materials.valance]) shadePleats(m, L.pleatShade);
  // The room mirrored in the floor (house/floorMirror.js).
  const floorMirror = mirrorFloor && !clay && !debug && !off.has('gloss') ? own(createFloorMirror()) : null;
  if (!clay && !off.has('gloss')) {
    const { window: windowGloss } = L.gloss;
    glossBoards(materials.floor, {
      window: windowGloss,
      ...L.gloss.floor,
      light: LIGHT,
      view: debug === 'gloss',
      mirror: floorMirror?.uniforms,
    });
    glossBoards(materials.top, { window: windowGloss, ...L.gloss.top, light: LIGHT, view: debug === 'gloss' });
  }
  const b = new Builder();
  // Each object rolls its own dice (house/builder.js), so this order does not change the look.
  buildRoom(b.as('room'));
  buildLattice(b.as('lattice'));
  buildCurtains(b.as('curtains'));
  buildSeat(b.as('furniture'), PLAN.settee);
  for (const c of PLAN.chairs) buildSeat(b, c);
  for (const t of PLAN.tables) buildTable(b, t);
  const overlaps = furnitureOverlaps();
  if (overlaps.length) console.warn('furniture overlaps:', overlaps.join('; '));
  buildHangings(b.as('hangings'));
  const plants = flora === 'stylised' ? roomPlantsProposal(PLAN) : [];
  buildPots(b.as('pots'), plants);
  const room = new THREE.Group();
  room.name = 'room';
  room.add(...b.build(materials));
  // The skirting stands in the boards, and beams run under them: the floor's mirror cuts them off at
  // its top (floorMirror.js cut). Its own material: the house outside shares the other.
  const skirting = floorMirror && room.getObjectByName('frame');
  if (skirting) {
    skirting.material = own(materials.frame.clone());
    skirting.material.clippingPlanes = [floorMirror.cut];
    renderer.localClippingEnabled = true;
  }
  // The room's shadows (shadowLabel.js): everything casts the sun's but what hangs flat on the
  // walls and the curtains' ties (their dark patches on the table looked like stains); the furniture and pots the sky's too; the furniture, walls and frames the side window's.
  for (const mesh of room.children) {
    // Only the thin cloth transmits sunlight. The carved panels admit it through their holes.
    if (!clay && !['sheer', 'valance'].includes(mesh.name)) blockBacklight(mesh.material);
    const lights = ['sun'];
    if (['wood', 'top', 'plain'].includes(mesh.name)) lights.push('sky');
    if (['wood', 'top', 'plain', 'wall', 'frame'].includes(mesh.name)) lights.push('side');
    labelShadow(mesh, { lights: ['decor', 'weave', 'ties'].includes(mesh.name) ? [] : lights });
    // The mats' strips are finer than an ink line: their frames are outlined, they are not.
    if (mesh.name === 'weave') mesh.layers.set(NO_INK_LAYER);
    if (mesh.name === 'sheer') mesh.userData.noAO = true; // sheer cloth (ao.js)
  }
  group.add(room);
  const contact = buildContactShadows(
    textures.blob,
    sky.target.position.clone().sub(sky.position),
    textures.footBlob,
    flora === 'stylised' ? floorPots(PLAN) : [],
  ); // they fall the way the sky's light travels
  group.add(contact.group);
  (own(contact.mat), own(contact.core), own(contact.foot));
  room.visible = contact.group.visible = !stage;
  const contactAt = [contact.mat, contact.core, contact.foot].map((m) => [m, m.opacity]);

  // The house outside the room (house/exterior.js): its own builder, so it can be shown or
  // hidden as one (?off=house). Seen only from outside: the room's views do not change.
  const hb = new Builder();
  buildExterior(hb.as('house'));
  const gardenPick = gardenChoice(params);
  if (gardenPick) buildBeds(hb.as('garden beds'), gardenPick.layout);
  const shell = new THREE.Group();
  shell.name = 'shell';
  shell.add(...hb.build(materials));
  // The wall lining and closed door seal the seams between the room's boards.
  // Leave the eaves and deep reveals out to keep the designed window light.
  labelShadow(shell.getObjectByName('frame'), { lights: ['sun'] });
  if (!clay) materials.ground.fog = true;
  // Its parts that differ only in colour drawn as one mesh (vegetation/joinMeshes.js shareColours):
  // `shared` gives the material each part now draws with.
  const swapped = shareColours(shell);
  for (const m of new Set(swapped.values())) own(m);
  const shared = (m) => swapped.get(m) ?? m;
  stats.shellJoined = joinMeshes(shell);
  shell.visible = !stage && !off.has('house');
  group.add(shell);

  // The fabrics (house/fabricLoader.js). The first frame waits for them (see tick), so they do
  // not pop in. Low texture detail or ?fabrics=preview keeps their 512 px previews.
  const fabrics = own(
    loadFabrics({
      renderer,
      scene,
      camera,
      theme: THEME,
      clay,
      flat: debug === 'flat',
      stage,
      previewsOnly: (params.get('fabrics') ?? TX.fabrics) === 'preview',
      onMade: onFabricsMade,
      onPlaced: onFabricsPlaced,
      onFull: onFabricsFull,
    }),
  );
  if (off.has('contact')) contact.group.visible = false;
  if (clay) contact.group.visible = false; // painted shadows: the clay render shows only the sun's

  let vineBlockout = null;
  if (flora === 'stylised') {
    vineBlockout = own(
      buildFloraStylised(plants, {
        shadow: { lights: ['sun'] },
        palette: true,
      }),
    ); // their shadows in the sun patches
    vineBlockout.group.visible = !stage;
    group.add(vineBlockout.group);
    stats.plants = vineBlockout.stats;
  }
  // Planting round the house (garden.js); ?garden=off leaves it out.
  const garden = gardenPick ? own(buildGarden(gardenPick)) : null;
  if (garden) {
    garden.group.visible = !stage && !off.has('house');
    group.add(garden.group);
    stats.garden = garden.stats;
  }
  if (floorMirror) group.add(floorMirror.edge);
  floorMirror?.add(room);
  floorMirror?.add(vineBlockout?.group);
  return {
    group,
    fabrics,
    /** Paints another theme's textures (its `textures`) on the room, one a frame. Resolves true when all are on, false when a later call took over. */
    repaint,
    /** The room mirrored in its floor (house/floorMirror.js), or null: drawn before each frame (scene/index.js). */
    floorMirror,
    /** The planting round the house (garden.js), or null: lit by the scene's sun (scene/index.js). */
    outsidePlants: garden?.group ?? null,
    /** The house's outside (house/exterior.js: cladding, roof, posts, ground, the garden's beds): the view's culling (stage/viewCull.js). */
    outsideShell: shell,
    /** The painted shadows under the furniture, at `share` of their strength (the flood lifts it off the floor). */
    setContactShadows(share) {
      for (const [m, full] of contactAt) m.opacity = full * share;
    },
    /** The room's plants (vegetation/stylised.js), or null: the wind sways them (scene/wind/). */
    roomPlants: vineBlockout?.group ?? null,
    /** The room's plants joined into fewer meshes (vegetation/joinMeshes.js), once their settings are applied (scene/index.js). */
    prunePlants: () => {
      vineBlockout?.prune();
      if (!garden) return;
      stats.garden.vinesJoined = joinVines(garden.group); // the garden's vines: a mesh per part, not per vine
      garden.group.traverse((o) => o.isMesh && o.layers.isEnabled(INK_COVER_LAYER) && coverInk(o)); // the joined ones hide the ink behind them too
    },
    /** The grass round the house (outside only): the scene's mix adjusts it (scene/style/mix.js). */
    outsideGround: clay ? null : shared(materials.ground),
    /** The house's outside paint (house/exterior.js; nothing in the room uses it): the blend's bounce (scene/style/blend.js). */
    outsideMaterials: clay
      ? []
      : [...new Set(['clad', 'zinc', 'trim', 'post', 'concrete', 'ground', 'earth'].map((k) => shared(materials[k])))],
    /** The house's ground outside (the lawn, the bank's earth, the concrete): it takes the blend's shadows. */
    outsideShadowed: clay ? [] : [...new Set([materials.ground, materials.earth, materials.concrete].map(shared))],
    /** The garden's shadow casters (garden.js), for the blend (scene/style/blend.js). */
    outsideCasters: garden?.casters ?? [],
    stats,
    update() {}, // nothing in the house moves yet
    dispose() {
      for (let i = owned.length - 1; i >= 0; i--) owned[i].dispose();
    },
  };
}
