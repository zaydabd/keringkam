// The house, one of the scene's two items (the other is riverside/): the room, its furniture,
// curtains and fabrics, the house's shell, and the garden and plants round it. Where the garden
// ends, the riverside starts. scene/index.js wires it in; like every item it returns
// { group, dispose() } and, if it moves, update(t, dt), plus what the rest of the scene needs from it.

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
import { GARDEN_LAYOUT, buildGarden, buildBeds } from './garden/garden.js';
import { joinVines } from '../../vegetation/joinVines.js';
import { joinMeshes, shareColours } from '../../vegetation/joinMeshes.js';
import { breathe } from '../../../utils/breathe.js';
import { shadeWalls, shadePleats, glossBoards, blockBacklight, buildContactShadows } from './surfaces.js';
import { loadFabrics } from './fabricLoader.js';
import { NO_INK_LAYER, INK_COVER_LAYER, coverInk } from '../shared/layers.js';
import { clayMaterial, FLAT_GREY } from '../shared/debugMaterials.js';
import { labelWind } from '../../windLabel.js';
import { labelShadow } from '../../shadowLabel.js';

/**
 * Builds the house. `theme` is the room's theme, `light` its overall level, `sky` the sky light
 * (the contact shadows fall its way), `TX` the texture detail setting (quality.js TEXTURES), `models` the model detail (MODELS).
 * `built`: a promise of the whole scene, which the fabrics wait for.
 * Resolves to { group, dispose, fabrics, stats }: `fabrics` is the fabric loader
 * (house/fabricLoader.js, which adds its own group to `scene`).
 */
export async function createHouse({
  built,
  renderer,
  scene,
  theme: THEME,
  debug,
  clay,
  off,
  TX,
  models,
  gradientMap,
  light: LIGHT,
  sky,
  warmFabrics,
  onFabricsMade,
  onFabricsPlaced,
  onFabricsFull,
  onFabricPhoto,
}) {
  const owned = [];
  const own = (x) => (x && owned.push(x), x);
  const L = THEME.light;
  const group = new THREE.Group();
  group.name = 'house';
  const stats = {};
  const T = THEME.textures;
  // The room's painted textures at twice their size on a drawing buffer of ratio 1.5 or more (the
  // texture detail setting, quality.js TEXTURES): seen from the seat, a plank texel covered about
  // 1.3-2.7 screen pixels at 2x (512 texels a metre), so the grain was magnified into blur.
  // Made at load: changing the setting reloads the page.
  const paintDetail = renderer.getPixelRatio() >= TX.paintDetailFrom ? 2 : 1;
  const textures = {};
  for (const [name, paint] of Object.entries({
    planks: () => paintPlanks(1, T.planks.boards),
    floor: () => paintPlanks(9, T.planks.floor),
    wall: () => paintPlanks(5, T.planks.wall),
    valance: () => paintCurtain(12, T.curtains.valance),
    sheer: () => paintCurtain(16, T.curtains.drape),
    decor: () => paintDecor(14, T.decor),
    blob: () => paintGlow('round'),
    footBlob: () => paintGlow('contact'),
  })) {
    const was = setPaintDetail(paintDetail);
    textures[name] = paint();
    setPaintDetail(was);
    await breathe();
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
  if (!clay && !off.has('gloss')) {
    const { window: windowGloss } = L.gloss;
    glossBoards(materials.floor, { window: windowGloss, ...L.gloss.floor, light: LIGHT, view: debug === 'gloss' });
    glossBoards(materials.top, { window: windowGloss, ...L.gloss.top, light: LIGHT, view: debug === 'gloss' });
  }
  const b = new Builder({ roundness: models.roundness });
  // Each object rolls its own dice (house/builder.js), so this order does not change the look.
  buildRoom(b.as('room'));
  await breathe();
  buildLattice(b.as('lattice'));
  buildCurtains(b.as('curtains'));
  buildSeat(b.as('furniture'), PLAN.settee);
  for (const c of PLAN.chairs) {
    await breathe();
    buildSeat(b, c);
  }
  for (const t of PLAN.tables) buildTable(b, t);
  const overlaps = furnitureOverlaps();
  if (overlaps.length) console.warn('furniture overlaps:', overlaps.join('; '));
  buildHangings(b.as('hangings'));
  const plants = roomPlantsProposal(PLAN);
  buildPots(b.as('pots'), plants);
  await breathe();
  const room = new THREE.Group();
  room.name = 'room';
  room.add(...b.build(materials));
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
    floorPots(PLAN),
  ); // they fall the way the sky's light travels
  group.add(contact.group);
  await breathe();
  (own(contact.mat), own(contact.core), own(contact.foot));

  // The house outside the room (house/exterior.js): its own builder, so it can be shown or
  // hidden as one (a script's off=house). Seen only from outside: the room's views do not change.
  const hb = new Builder();
  buildExterior(hb.as('house'));
  buildBeds(hb.as('garden beds'), GARDEN_LAYOUT);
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
  shell.visible = !off.has('house');
  group.add(shell);

  // The fabrics (house/fabricLoader.js). They are in place before the room is seen, so they do not pop in. Low texture detail keeps their 512 px previews.
  const fabrics = own(
    loadFabrics({
      renderer,
      scene,
      built,
      theme: THEME,
      clay,
      flat: debug === 'flat',
      previewsOnly: TX.fabrics === 'preview',
      warm: warmFabrics,
      onMade: onFabricsMade,
      onPlaced: onFabricsPlaced,
      onFull: onFabricsFull,
      onPhoto: onFabricPhoto,
    }),
  );
  if (off.has('contact')) contact.group.visible = false;
  if (clay) contact.group.visible = false; // painted shadows: the clay render shows only the sun's

  const vineBlockout = own(
    await buildFloraStylised(plants, {
      shadow: { lights: ['sun'] },
      palette: true,
    }),
  ); // their shadows in the sun patches
  group.add(vineBlockout.group);
  stats.plants = vineBlockout.stats;
  await breathe();
  // Planting round the house (garden.js).
  const garden = own(buildGarden({ layout: GARDEN_LAYOUT }));
  garden.group.visible = !off.has('house');
  group.add(garden.group);
  stats.garden = garden.stats;
  return {
    group,
    fabrics,
    /** The planting round the house (garden.js), or null: lit by the scene's sun (scene/index.js). */
    outsidePlants: garden?.group ?? null,
    /** The house's outside (house/exterior.js: cladding, roof, posts, ground, the garden's beds): the view's culling (stage/viewCull.js). */
    outsideShell: shell,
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
    dispose() {
      for (let i = owned.length - 1; i >= 0; i--) owned[i].dispose();
    },
  };
}
