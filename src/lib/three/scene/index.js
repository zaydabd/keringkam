// The Sarawak Malay house interior (#/interior): a hand-drawn rendition of one room, built from a
// reference photo the user supplied (R1, research/INTERIOR-NOTES.md): the sitting room of a
// Sarawak Malay house, looking at the window wall. Dark red-brown board walls, full-height windows
// with lattice panels at the bottom, pleated floral valances and tied-back sheer curtains, golden
// wood settee, armchairs and tables, and woven hangings on the side wall.
// It is a rendition, not a copy. Sizes are estimated from the photo (see PLAN).
//
// Structure (after .claude/skills/threejs-procedural-architecture): PLAN holds every size in
// metres and can be serialised; the build* functions turn it into parts; the Builder merges the
// parts into one mesh per material. Debug views: ?debug=nopost (no ink pass) or ?debug=flat
// (no textures), e.g. /?debug=flat#/interior. Both log the triangle count.
// Look: watercolour, after R2 (a painting of the same room; see watercolour.js). Layout and items
// stay as in R1.
//
// Pass graph (each has one owner and a way to switch it off; see research/INTERIOR-NOTES.md):
//   scene (linear HDR) -> ink (toon.js) -> pigment (watercolour.js) -> finish (exposure from
//   settings/exposure.js, the one tone map, sRGB, grade) -> anti-aliasing (SMAA).
// Inspection, all as URL parameters before the #:
//   debug = 1 (inspect the live scene) or a diagnostic view (see utils/urlOptions.js)
//   off   = ink, pigment, grade, aa, outside, ao, contact, gloss (comma-separated: switches those off),
//           the lights: sun, sky, side, bounce, and skyshadow (the sky light casts no shadow)
//   cam   = design (default) | near | far      look = x,y (turns the view, -1..1)
//   view  = seat (default) | window | fabric-<name> (start in that camera shot; SHOTS below)
//   seed  = n (moves the pigment field and the painted textures)
//   t     = seconds (stops the clock of the view outside, so two captures match pixel for pixel)
//   eye = x,y,z   yaw = deg   pitch = deg   fov = deg   (a free camera, for close-ups)
//   perf  (or perf=n: n seconds per shot) a timed run from the seat to the window (perf.js)
//   dpr   = n (draws at this pixel ratio and never steps it down; default: the device's, up to 3)
//   plantsun = old (the plants outside keep their own light, not the scene's sun)
//   theme = original (default) | detailed | clay: the theme (themes/index.js). clay is the clay render, the
//           scene without its look (themes/clay.js); theme=off still means clay. The theme
//           picker in Interior.svelte sets it.

import * as THREE from 'three';
import './shared/stableShadows.js'; // soft shadow edges dithered on the world, not the screen
import { toonGradient } from '../../utils/three.js';
import { createRiverside, LEFT_PINK, OBJECTS } from './riverside/index.js';
import { createHouse } from './house/index.js';
import { createMeter } from './post/meter.js';
import { createExposure } from './settings/exposure.js';
import { LIVE_DEBUG, OUTLINES, SHADOWS, TEXTURES, isLive, normalise, treeDetailOf } from './settings/quality.js';
import { cardGrowth } from '../vegetation/tree.js';
import { TREE_STUDIES } from '../vegetation/plants/treeStudies.js';
import { createPerfRun } from './shared/perf.js';
import { createMetrics } from './shared/metrics.js';
import { INTERIOR_THEME, OUTSIDE_THEME, CLAY_LOOK } from './themes/index.js';
import { PLAN } from './world/plan.js';
import { floraMode } from '../vegetation/stylised.js';
import { applyOutsideLook } from './style/outside.js';
import { createInkTrim } from './style/inkTrim.js';
import { WINDOW_EYE } from './world/site.js';
import { litLook, loadLook } from './settings/look.js';
import { applyWind } from './wind/index.js';
import { createLeafBits } from './effects/leafBits.js';
import { createSnowfall } from './effects/snowfall.js';
import { createSunEffects } from './effects/index.js';
import { debugOptions, sceneOptions } from '../../utils/urlOptions.js';
import { createLights } from './stage/lights.js';
import { createShadows } from './stage/shadows.js';
import { createResolution, movementOf } from './stage/resolution.js';
import { createCameraRig } from './stage/camera.js';
import { createTimeOfDay } from './settings/timeOfDay.js';
import { NO_INK_LAYER, MIRROR_LAYER, INK_COVER_LAYER } from './shared/layers.js';
import { SHOTS } from './stage/shots.js';
import { createFrameCounter } from './stage/frameRate.js';
import { cardDone } from './stage/cardDone.js';
import { createSteady } from './stage/steady.js';
import { checkCard, startLower } from './settings/device.js';
import { settleScene, warmAndFree } from './stage/loadSteps.js';
import { warmShaders } from './stage/warmShaders.js';
import { askFirst, startShaders } from './stage/shadersFirst.js';
import { createOpening, opensAtWindow } from './stage/windowFirst.js';
import { takeReady, dropReady } from '../readyMade.js';
import { createViewCull } from './stage/viewCull.js';
import { createPost } from './post/post.js';
import { createFabricFloat } from './house/fabricFloat.js';
export { SHOTS, FABRIC_VIEWS } from './stage/shots.js';
export { PLAN } from './world/plan.js';
export { furnitureOverlaps } from './house/furniture.js';

const THEME = INTERIOR_THEME;
// m round each box of the garden and the house's outside in the view's culling (stage/viewCull.js):
// their leaf cards are about 0.2 m and sway little (house/garden/garden.js), so less than the far
// trees' 2 m. Only ever keeps more drawn.
const NEAR_CULL_MARGIN = 0.5;
// The outer leaves pulled into each clump (tree.js createTree `tight`, 1 the most), so none float
// off the crown (the user, 2026-12-16). Was the Leaf tightness slider, 100 on every preset.
const LEAF_TIGHT = 1;
// ms the first picture waits for what is still on its way (the bridge's model, the clouds' textures).
const PATIENCE = 30000;
// The opening's clouds are laid over the sky in full by a third of the way, still thin: none pops in.
const GATHERED = 3;

/** `onWarm`: called once the shaders are built; the first frame waits for the promise it returns. */
export function createScene(
  canvas,
  { onWarm, onReady, onShot, onResolution, onFrameRate, quality, lookSwitches } = {},
) {
  // The graphics settings (quality.js): the resolution, AO, shadows, anti-aliasing and texture
  // detail. setQuality changes them while the page runs.
  const Q = normalise(quality);
  // Graphics: a grass detail or density change rewrites every blade (riverside/fur.js).
  function applyGrass(q) {
    const drawn = landscape.setGrass?.({ detail: q.grassDetail, density: q.grassDensity / 100 });
    if (inspecting && drawn) console.info('[grass]', JSON.stringify(drawn));
  }
  // Graphics: the Kuching trees (quality.js keptTrees, bushDetail, treeFurthest;
  // riverside/index.js setTrees), baked again only when a group's detail changed. With no ink on the view outside
  // (Outlines Light), the trees past the ink's fade are left out of the edge buffer: their lines
  // were 0 there anyway.
  let treeKey = null;
  const setInkSkip = (q) =>
    post.outline.setSkip(OUTLINES[q.outlines]?.farInk === 0 ? (landscape.farInkMeshes?.() ?? []) : []);
  const INK_FAR = 34; // m from the window: the ink's lines fade out by 26 m (toon.js fade), with room for the eye moving round the room
  // The ink on the plants, by the Outlines setting.
  function applyInk(q) {
    setInkSkip(q);
    // With no ink on the view outside (Light), every part past INK_FAR m, where the lines have faded
    // out, is left out (style/inkTrim.js).
    inkTrim.set({ farCut: OUTLINES[q.outlines]?.farInk === 0 ? INK_FAR : Infinity });
  }
  function applyTrees(q) {
    applyInk(q);
    if (landscape.setHidden?.(true)) shadows.redraw(); // the bridge parts no one sees from the house, always left out (riverside/bridgeSeen.js; the user, 2026-12-18: "remove hidden trees indefinitely")
    const key = [q.treeFurthest, q.keptTrees, q.bushDetail].join();
    if (key === treeKey) return;
    treeKey = key;
    // The bands of the window view (riverside/treeView.js): the one tree in front (hero) at the stair trees'
    // detail; the best group at the bushes' (50 on Lightest), down to the furthest's (worst), the two
    // between evenly (the user, 2026-12-16: "that one tree ... keep at 70 but everything else ... keep at 50").
    const hero = treeDetailOf(q.keptTrees),
      best = Math.min(hero, treeDetailOf(q.bushDetail)),
      worst = Math.min(best, treeDetailOf(q.treeFurthest));
    const zones = { hero, best, second: best - (best - worst) / 3, third: best - (2 * (best - worst)) / 3, worst };
    const drawn = landscape.setTrees?.({ zones });
    if (!drawn) return;
    shadows.redraw(); // the trees' shadows from their new shapes
    if (inspecting) console.info('[trees]', JSON.stringify(drawn));
  }
  const startedAt = performance.now();
  const params = sceneOptions();
  const { inspecting, view: debug } = debugOptions(params);
  const clay = CLAY_LOOK !== null; // the clay theme: the look switched off (themes/clay.js)
  const off = new Set((params.get('off') ?? '').split(',').filter(Boolean));
  const seed = Number(params.get('seed') ?? 0) || 0;
  const num = (k) => (params.has(k) ? Number(params.get(k)) || 0 : null);
  const clockParam = num('t');
  // ?stage=farbank,trees,... shows only those objects of the view outside (riverside/index.js
  // OBJECTS), without the room, from the window shot's eye; yaw, pitch, fov and eye then apply to
  // it, and its exposure. ?exposure=n sets the exposure outright (settings/exposure.js).
  const stage =
    params
      .get('stage')
      ?.split(',')
      .filter((n) => OBJECTS.includes(n)) ?? null;
  // The stylised plants (vegetation/stylised.js) are on by default; ?flora=off leaves them out.
  const flora = floraMode(params);
  // Everything with a dispose() that destroy() must free, in the order made: destroy() frees it
  // in reverse, so the renderer goes last.
  const owned = [];
  const own = (x) => (x && owned.push(x), x);
  // No MSAA on the screen under post-processing: the scene is drawn into the composer's own
  // (single-sample) buffers and only the last full-screen pass reaches the screen, so screen MSAA
  // would smooth nothing and still cost its memory and resolve. ?debug=nopost draws straight to
  // the screen and keeps it.
  const renderer = own(new THREE.WebGLRenderer({ canvas, antialias: debug === 'nopost' }));
  checkCard(renderer.getContext());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // when each light's shadows are drawn: stage/shadows.js
  // Tone mapping belongs to the finish pass. The renderer's own setting only matters for
  // ?debug=nopost (drawn straight to the screen); it gets the same exposure.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.info.autoReset = false; // count draw calls over all passes of a frame
  // The resolution (stage/resolution.js): the setting's pixels, stepped down while frames come
  // slowly. Choose the pixel ratio early, then size the passes before the first frame and when
  // the canvas's CSS size or its graphics settings change.
  const resolution = own(
    createResolution({
      canvas,
      renderer,
      quality: Q,
      params,
      onSize(w, h, ratio) {
        if (ratio !== renderer.getPixelRatio()) {
          renderer.setPixelRatio(ratio);
          post.setPixelRatio(ratio);
        }
        metrics.values.pixelRatio = ratio;
        renderer.setSize(w, h, false);
        post.setSize(w, h);
        camera.aspect = w / h;
        // Keep R1's vertical view on wide screens; on narrow ones keep its horizontal view instead.
        if (!rig.moving()) {
          camera.fov = rig.fovOf(rig.shot);
          camera.updateProjectionMatrix();
        }
        meterDue = !!meter; // a new framing shows a different share of window and wall
        const buffer = renderer.getDrawingBufferSize(new THREE.Vector2());
        onResolution?.({ width: buffer.x, height: buffer.y, cssWidth: w, cssHeight: h, pixelRatio: +ratio.toFixed(3) });
      },
    }),
  );
  // Every shader started now, while the rest is built (stage/shadersFirst.js).
  const shaderList = takeReady('shaders');
  if (shaderList) askFirst(renderer);
  const shaders = shaderList && startShaders(renderer.getContext(), shaderList);
  const metrics = createMetrics({ renderer, params, inspecting });

  const scene = new THREE.Scene();
  const L = THEME.light;
  const AIR = OUTSIDE_THEME.air;
  const LIGHT = L.level; // one level for everything that gives off light (themes/interior.js)
  scene.background = new THREE.Color(AIR.daylight).multiplyScalar(LIGHT);
  // Daylight haze, for the outside only (the room's materials have fog off). One colour is shared
  // by this fog, the sky's horizon and the river's reflection of the sky.
  scene.fog = new THREE.Fog(AIR.daylight, AIR.haze.near, AIR.haze.far);
  scene.fog.color.multiplyScalar(LIGHT * AIR.skyKey); // as bright as the sky's horizon, which it must match
  const C = PLAN.camera;
  const camera = new THREE.PerspectiveCamera(C.fov, C.aspect, 0.2, 1600); // at 0.05 the big ground plane outside drew over the near floor on tall screens

  // The lights (stage/lights.js).
  const shadowSize = () => SHADOWS[Q.shadows]; // quality.js
  const { sun, sky, side } = createLights(scene, { L, level: LIGHT, size: shadowSize(), off, clay });
  // The Look panel's switches and sliders (look.js). Passed in by the page; read here only when it gave none.
  const looks = litLook(lookSwitches ?? loadLook());
  // The time of day (timeOfDay.js): the sun's and the sky's colours, from the Look panel's slider.
  // Set before anything that reads the sun's colour is made. Not in the clay theme (grey lights).
  // What follows the sun listens for it (timeOfDay.js onSun).
  const time = clay ? null : createTimeOfDay({ sun, sky, side, move: params.get('sunpath') !== 'fixed' });
  let hour = looks.hour;
  time?.set(hour);
  if (clay) scene.background = new THREE.Color(CLAY_LOOK.colour).multiplyScalar(LIGHT);

  const gradientMap = own(toonGradient(THEME.shading.bands, { smooth: THEME.shading.smooth }));
  // The window view first, then the seat (stage/windowFirst.js).
  const windowFirst = opensAtWindow(params) && !clay && !off.has('outside');

  // The house (house/index.js): the room, its fabrics, the shell and the garden.
  const house = own(
    createHouse({
      renderer,
      scene,
      theme: THEME,
      params,
      debug,
      clay,
      off,
      seed,
      stage,
      flora,
      TX: TEXTURES[Q.textures],
      gradientMap,
      light: LIGHT,
      sky,
      // The wind stirs the fabrics where they hang free (wind/cloth.js). They are draped in
      // Workers, so this comes after the scene is made and the wind is set up below.
      onFabricsMade(meshes) {
        for (const m of meshes ?? []) effects.addFabric(m); // lit by the sun patches too (sunBounce.js)
        const most = wind?.addCloth(meshes);
        if (most) console.info('[cloth]', JSON.stringify(most)); // m each moves at most
        for (const m of meshes ?? []) shadows.add(m); // after the wind: their shadows stir with them
        console.info('[shadows] with the fabrics', JSON.stringify(shadows.stats));
      },
      onFabricsPlaced(stats) {
        if (!stats) return;
        metrics.values.fabrics = stats;
        shadows.redraw(); // with the fabrics in the room
        post.ao?.refresh(); // and the AO: worked out before they came, it painted the chairs behind on them
        if (perf) Object.assign(perfLoad, { fabricsMs: stats.readyMs });
        if (inspecting) console.info('fabrics', JSON.stringify(stats));
        if (SHOTS[rig.shot].fabric) fabrics.showFull(SHOTS[rig.shot].fabric);
        float.retry(); // a fabric's view chosen before they were settled
      },
      onFabricsFull: () => (metrics.values.fabricsFull = true),
      warmFabrics: (group) =>
        warmShaders(renderer, group, camera, {
          target: post.composer.readBuffer,
          overrides: post.outline.overrides,
          lit: scene,
        }),
    }),
  );
  const fabrics = house.fabrics;
  shaders?.drawAhead();
  scene.add(house.group);
  // A fabric's view lifts its cloth off the furniture and hangs it from a pole on the left of the screen (house/fabricFloat.js).
  // A fabric's view: where its cloth hangs is laid out from its shot (stage/shots.js).
  const frameOf = (name) => {
    const { eye, at, hang } = SHOTS[`fabric-${name}`];
    // the lens the camera really uses: wider on tall screens (stage/camera.js fovOf), or the cloth
    // came out too small on a phone. Called only once the view is shown, after the rig is made below.
    return { eye: new THREE.Vector3(...eye), at: new THREE.Vector3(...at), fov: rig.fovOf(`fabric-${name}`), hang };
  };
  const float = own(
    createFabricFloat({ scene, canvas, fabrics, wood: house.group.getObjectByName('wood')?.material, frameOf }),
  );
  const room = house.group.getObjectByName('room');
  // Outside: the Sarawak River at Kuching (riverside/index.js). ?off=outside hides it (the windows
  // then show plain daylight). ?debug=flat and ?debug=silhouette also apply to it.
  const outsideAt = performance.now();
  // The lower details' leaf rules (tree.js LOW_CARDS: bigger cards than the full tree's, spread evenly
  // and pulled into their clumps, made for the lowest details), on when the back group goes to the
  // river's copy (50) or lower: Lightest and Low. Between 50 and 100 they would draw more leaves, not
  // fewer (Medium: 2.32 M triangles with them, 2.07 M without; 2026-12-18), so Medium keeps the older
  // cards. The plants outside the groups (the pedadas) then get leaf cards as coarse as the back
  // group's (the square: their clumps are bigger too).
  const LOW_LEAVES_FROM = 50; // the back group's detail (quality.js treeFurthest) at or under which they apply
  const lowTrees = Q.treeFurthest <= LOW_LEAVES_FROM;
  const landscape = own(
    createRiverside({
      leafTight: LEAF_TIGHT,
      low: lowTrees,
      leafGrow: lowTrees ? cardGrowth(treeDetailOf(Q.treeFurthest)) ** 2 : 1,
      keepMirror: Q.reflection === 'kept',
      gradientMap,
      seed,
      fog: scene.fog,
      haze: AIR.daylight,
      light: LIGHT,
      key: AIR.key,
      sun: sun.userData.toSun,
      mode: clay ? 'clay' : debug === 'flat' || debug === 'silhouette' ? debug : undefined,
      stage,
      flora,
      layout: params.get('layout'),
      grass: params.get('grass'),
    }),
  );
  const outsideMs = performance.now() - outsideAt;
  shaders?.drawAhead();
  if (clay) scene.fog = null; // no haze
  landscape.group.visible = !off.has('outside');
  if (params.has('wind')) landscape.setWind(num('wind')); // ?wind=0..1: the wind on the river (riverside setWind); the plants' wind (?gust=) sets it instead when there is one
  landscape.setWaterView(
    {
      'water-normal': 1,
      'water-fresnel': 2,
      'water-filter': 3,
      'water-reflection': 4,
      'water-body': 5,
      'water-crest': 6,
      'water-lost': 7,
      'water-foam': 8,
      'water-wind': 9,
    }[debug] ?? 0,
  );
  // The outside's look (style/outside.js): the scene's sun on its plants, the mix, the painted
  // shadows and bounce, the in-between tones.
  const outside = own(applyOutsideLook({ renderer, landscape, house, sun, look: looks, params, clay, debug }));
  // The wind (wind/): the river's breeze in the outside's plants, the room's plants, curtains and
  // valances (and its fabrics, once draped: onFabricsMade). Not in clay or debug (the debug views
  // compare still frames).
  const wind =
    clay || debug
      ? null
      : own(
          applyWind({
            roots: [landscape.group, house.outsidePlants],
            room: house.roomPlants,
            indoors: PLAN.room, // the room's walls: in them the wind weakens away from the back windows
            curtains: room?.getObjectByName('sheer'),
            valances: room?.getObjectByName('valance'),
            river: landscape.windUniforms,
            setRiver: (s) => landscape.setWind(s), // the slider sets the river's wind too
            on: looks.wind,
            control: {
              sine: looks.sine,
              strength: looks.windStrength,
              lean: looks.lean,
              pickup: looks.pickup,
              period: looks.pushEvery,
              lull: looks.lull,
              vary: looks.vary,
              varyGap: looks.varyGap,
              curtains: looks.curtains,
            },
          }),
        );
  if (wind) console.info('[wind]', JSON.stringify(wind.stats));
  // The shadows (stage/shadows.js): what casts, from its maker's label, and when each light's
  // are drawn. After the wind, so a moving part's shadow moves with it.
  const shadows = own(createShadows(renderer, { sun, sky, side }));
  shadows.add(house.group);
  shadows.setWind(!!wind && looks.wind);
  shadows.setMoving(Q.movingShadows === 'on'); // Graphics: Moving shadows (quality.js)
  landscape.setReflection?.({
    trees: Q.reflectTrees / 100,
    grass: Q.reflectGrass / 100,
    detail: Q.reflectDetail / 100,
  }); // Graphics: the reflection's sliders (quality.js SLIDERS)
  applyGrass(Q);
  console.info('[shadows]', JSON.stringify(shadows.stats));
  // ?windcensus: every moving part, a few seconds in (after the fabrics and the first compiles).
  let destroyed = false;
  if (wind && params.has('windcensus'))
    setTimeout(
      () => !destroyed && console.info('[windcensus]', JSON.stringify(wind.census())),
      1000 * (Number(params.get('windcensus')) || 6),
    ); // ?windcensus=s
  // A few leaf bits off the plants in a strong push, and petals off the pink tree (leafBits.js). ?bits=off for captures.
  const leafBits =
    wind && params.get('bits') !== 'off'
      ? createLeafBits({
          wind,
          plants: house.outsidePlants,
          tree:
            flora && (!stage || stage.includes('waterfront'))
              ? { ...LEFT_PINK, tones: TREE_STUDIES.tabebuiaNear.foliage.tones.slice(1) }
              : null,
          amount: looks.wind ? looks.leafBits : 0,
        })
      : null;
  if (leafBits) {
    own(leafBits);
    scene.add(leafBits.group);
    console.info('[leaf bits]', JSON.stringify(leafBits.stats));
  }
  // The falling snow (snowfall.js): nothing until the Look panel's Snow is on.
  const snowfall =
    clay || debug || stage
      ? null
      : own(createSnowfall({ wind, weak: lowTrees, on: looks.snow, amount: looks.snowfall }));
  if (snowfall) scene.add(snowfall.group);
  house.setSnow(looks.snow);
  // The river's mirror is lit like the view itself; so is the ink's cover (toon.js): it only takes how much
  // things hide, but without the lights three makes each of them a second shader.
  scene.traverse((o) => o.isLight && [MIRROR_LAYER, INK_COVER_LAYER].forEach((layer) => o.layers.enable(layer)));
  landscape.group.userData.noAO = true; // the view outside is too far for AO, and it moves
  scene.add(landscape.group);
  // What is outside the room, drawn only where the camera sees it: the far bank's plants, the
  // garden and the house's outside; the room's walls hide most of them from inside
  // (stage/viewCull.js). ?cull=off draws them all, to compare.
  scene.updateMatrixWorld();
  const cullRoots = [
    landscape.flora,
    house.outsidePlants && [house.outsidePlants, NEAR_CULL_MARGIN],
    house.outsideShell && [house.outsideShell, NEAR_CULL_MARGIN],
  ].filter(Boolean);
  const viewCull = cullRoots.length && params.get('cull') !== 'off' ? own(createViewCull({ roots: cullRoots })) : null;
  if (flora === 'stylised')
    console.info('[flora] stylised', JSON.stringify({ outside: landscape.floraStats, room: house.stats.plants }));
  if (house.stats.garden) console.info('[garden]', JSON.stringify(house.stats.garden));
  if (inspecting) {
    console.info('outside', JSON.stringify(landscape.stats));
    for (const [name, r] of Object.entries(landscape.reports)) {
      if (r.contract)
        console.info(`contract ${r.contract.name}: ${r.contract.checks.map((c) => `${c.id} = ${c.value}`).join('; ')}`);
      if (r.stats) console.info(`built ${name}`, JSON.stringify(r.stats));
    }
  }
  camera.layers.enable(NO_INK_LAYER);

  shaders?.drawAhead();
  // Post-processing (post/post.js).
  const post = own(
    createPost(renderer, scene, camera, {
      theme: THEME,
      outsideGrade: looks.mix ? OUTSIDE_THEME.grade : null,
      quality: Q,
      params,
      off,
      debug,
      clay,
      stage,
      seed,
      sun,
      sky: landscape.group.getObjectByName('sky'),
    }),
  );
  // The outlines' distance rule (style/inkTrim.js), measured from the window.
  const inkTrim = own(createInkTrim([scene], WINDOW_EYE));
  post.outline.setTrim(inkTrim);
  // The settings applied, the plants joined, the trims scored: the order is stage/loadSteps.js's.
  settleScene({
    live: LIVE_DEBUG,
    applySettings: () => applyTrees(Q), // after the post: it sets the ink pass's skipped trees
    landscape,
    house,
    viewCull,
    skipInk: () => setInkSkip(Q),
    inkTrim,
    wind,
    outline: post.outline,
  });
  shaders?.drawAhead();
  // The sun's effects (effects/index.js): dust in the beams, the curtains' glow, the floor's
  // bounce, the sun's disc and the clouds' shade.
  const effects = own(
    createSunEffects({
      renderer,
      scene,
      post,
      sun,
      shadows,
      time,
      wind,
      room,
      roomPlants: house.roomPlants,
      sunDisc: landscape.sunDisc,
      look: looks,
      clay,
      debug,
      off,
    }),
  );
  const opening = windowFirst
    ? own(
        createOpening({
          renderer,
          canvas,
          parts() {
            const { sky: dome, land, plants } = landscape.openingParts();
            return [Q.clouds === 'baked' ? dome : [], land, [...plants, house.outsidePlants].filter(Boolean)];
          },
          // live clouds grow with the Clouds slider; a baked sky fades in whole
          gather: (share) =>
            Q.clouds === 'live' && post.takram?.setCover(current.clouds * share, Math.min(1, share * GATHERED)),
          changed: () => landscape.redrawMirror(),
          gust: () => inspecting && console.info('[opening] wind', Math.round(performance.now())),
          move(name) {
            rig.setShot(name);
            if (inspecting) console.info('[opening] moves', Math.round(performance.now()));
          },
        }),
      )
    : null;
  // The wind's own clock: it waits at the start of a push while the opening stands still.
  let windWaits = 0;
  const windItem = wind && {
    update(t, dt) {
      if (opening?.still) {
        if (!windWaits) wind.gust();
        windWaits += dt;
      }
      wind.update(t - windWaits, dt);
    },
  };
  const items = [
    house,
    landscape,
    ...(wind ? [windItem] : []),
    ...(leafBits ? [leafBits] : []),
    ...(snowfall ? [snowfall] : []),
    ...effects.items,
  ]; // each update(t, dt)
  const meter = debug === 'meter' ? own(createMeter(renderer)) : null; // a check only: post/meter.js
  let meterDue = !!meter;
  let current = looks; // the Look panel as last set

  // The camera (stage/camera.js): the shots and the moves between them.
  const rig = createCameraRig({
    camera,
    params,
    stage,
    first: stage || opening ? 'window' : SHOTS[params.get('view')] ? params.get('view') : 'seat',
    onShot(name) {
      if (SHOTS[name].fabric) fabrics.showFull(SHOTS[name].fabric);
      float.show(SHOTS[name].fabric ?? null);
      aimExposure(); // eases there during the move
      if (meter && resolution.width) checkMeter(name);
      onShot?.(name);
    },
  });
  float.show(SHOTS[rig.shot].fabric ?? null); // ?view=fabric-<name>: lifted once the fabrics are settled
  // The exposure (settings/exposure.js): fixed by hand, with the shot's stops and the Brightness
  // slider's on top. The one in use eases to a new target.
  const exposure = createExposure({ fixed: num('exposure'), ev: SHOTS[rig.shot].ev, stops: looks.brightness ?? 0 });
  function aimExposure() {
    exposure.aim(SHOTS[rig.shot].ev, current.brightness ?? 0);
    metrics.values.exposure = exposure.target;
  }
  metrics.values.exposure = exposure.value;
  /** ?debug=meter: logs what a meter reads from a shot's own framing (post/meter.js); it sets nothing. */
  const meterCam = new THREE.PerspectiveCamera();
  function checkMeter(name) {
    meterCam.copy(camera);
    meterCam.fov = rig.fovOf(name);
    meterCam.updateProjectionMatrix();
    rig.pose(name, meterCam, false);
    meterCam.updateMatrixWorld();
    meter.log(scene, meterCam, name, exposure.target);
  }

  /** The camera at a shot at once (the opening, behind the loading screen). */
  function lookFrom(name) {
    rig.pose(name, camera);
    camera.fov = rig.fovOf(name);
    camera.updateProjectionMatrix();
  }

  const moved = movementOf(camera);

  const timer = new THREE.Timer();
  let frame = 0;
  const frames = own(createFrameCounter(onFrameRate)); // the settings panel's counter (stage/frameRate.js)
  let readyCalled = false;
  let complete = false; // the first picture has everything it needs
  const done = cardDone(renderer.getContext());
  // At least a steady 30 frames a second (stage/steady.js); a timed run draws every frame.
  const steady =
    params.has('perf') || clockParam !== null
      ? null
      : createSteady({ watching: () => readyCalled && !opening?.running, onDips: startLower });
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (steady && !steady.draws(now)) return;
    timer.update(now);
    renderer.info.reset();
    const t0 = perf || metrics.frame ? performance.now() : 0;
    perf?.begin();
    const dt = Math.min(timer.getDelta(), 0.1);
    for (const item of items) item.update(clockParam ?? timer.getElapsed(), dt); // the scene's items (house/, riverside/)
    const hidden = !!opening?.hidden; // the opening fades the view in: nothing else moves
    if (!hidden) shadows.update(); // the lights whose shadows move this frame (only their moving parts drawn)
    if (complete && opening?.view) lookFrom(opening.view);
    else if (!hidden) rig.step(dt);
    if (meterDue && resolution.width) {
      meterDue = false;
      checkMeter(rig.shot);
    }
    exposure.step(dt, params.has('look'));
    post.setExposure(exposure.value);
    camera.updateMatrixWorld();
    viewCull?.update(camera);
    float.update(dt); // rides with the camera
    if (float.moving()) post.ao?.refresh(); // in flight while the view may hold still (the AO is worked out only when it moves)
    effects.setView(resolution.height * renderer.getPixelRatio(), camera.fov);
    resolution.pace(now, moved(), readyCalled, steady?.held);
    frames.count(now);
    post.setView();
    perf?.section('mirror');
    landscape.renderMirror(renderer, scene, camera);
    perf?.section(debug === 'nopost' ? 'scene' : 'ink-prep');
    if (debug === 'nopost') renderer.render(scene, camera);
    else post.render(dt);
    opening?.frame(dt * 1000);
    perf?.end(now, performance.now() - t0);
    if (perf && perfLoad.firstFrameMs == null)
      Object.assign(perfLoad, {
        firstFrameMs: +(performance.now() - t0).toFixed(1),
        firstFrameAtMs: Math.round(performance.now()),
      });
    // Ready once a frame has been drawn with the fabrics, the bridge's model and the clouds in place (the
    // opening: from the seat and the window), and the graphics card is through with it (or after PATIENCE
    // without them).
    const late = performance.now() - startedAt > PATIENCE;
    const prepared = complete && !readyCalled && (opening?.prepare() ?? true);
    complete ||= late || (!fabrics.pending && !landscape.pending && (post.takram?.shown() ?? true));
    if (prepared && (done() || late)) {
      readyCalled = true;
      if (perf) perfLoad.readyAtMs = Math.round(performance.now());
      if (inspecting)
        console.info(
          'triangles',
          renderer.info.render.triangles,
          'calls',
          renderer.info.render.calls,
          'programs',
          renderer.info.programs.length,
        );
      fabrics.roomShown();
      shaders?.dropUnused();
      dropReady();
      if (inspecting) console.info('[shaders] started first', JSON.stringify(shaders?.stats ?? null));
      onReady?.();
      opening?.begin();
    }
    if (readyCalled) {
      metrics.frame?.({
        cpuMs: performance.now() - t0,
        frameMs: timer.getDelta() * 1000,
        camera,
        clouds:
          post.takram && (() => ({ cover: +post.takram.cover().toFixed(3), shade: +(time?.shade() ?? 1).toFixed(3) })), // post/takramClouds.js
        targets() {
          const px = renderer.getPixelRatio(),
            S = shadowSize();
          return `composer 2 x ${Math.round(resolution.width * px)}x${Math.round(resolution.height * px)} half-float; ${post.outline.lines ? 'ink 1 x same + depth' : 'ink lines off'}; shadows sun ${S.sun}, sky ${S.sky}, side ${S.side}${meter ? '; meter 64x36 half-float + 64x36 bytes' : ''}`;
        },
      });
    }
  }
  // ?perf: the timed run from the seat to the window (perf.js). It starts from the seat whatever
  // ?view says, so every run covers the same path.
  const perfLoad = { buildMs: +(performance.now() - startedAt).toFixed(1), outsideMs: +outsideMs.toFixed(1) };
  const perf = params.has('perf')
    ? own(
        createPerfRun(renderer, {
          hold: Number(params.get('perf')) || 3,
          go: () => rig.setShot('window'),
          moving: () => rig.moving(),
          load: perfLoad,
        }),
      )
    : null;
  if (perf) {
    rig.setShot('seat', true);
    // Time each composer pass on its own (scene, ao, ink, pigment, finish, aa).
    for (const pass of post.composer.passes) perf.wrap(pass, post.passName(pass));
  }
  // Inspection handle for profiling scripts (?perf or ?debug only): stop the loop, draw one frame.
  if (perf || inspecting) {
    window.__interior = {
      renderer,
      scene,
      camera,
      composer: post.composer,
      outline: post.outline,
      landscape,
      setShot: rig.setShot,
      takram: post.takram,
      shadows,
      get aoComputes() {
        return post.ao?.computes ?? null;
      }, // frames the AO was worked out (ao.js)
      stop: () => cancelAnimationFrame(frame),
      viewCull,
      draw() {
        shadows.update();
        camera.updateMatrixWorld();
        viewCull?.update(camera);
        post.setView();
        landscape.renderMirror(renderer, scene, camera);
        post.render(0);
      },
    };
  }
  // The shaders built, then the plants' vertex data freed (stage/loadSteps.js); then the first frame.
  warmAndFree({
    live: LIVE_DEBUG,
    landscape,
    renderer,
    scene,
    camera,
    target: debug === 'nopost' ? null : post.composer.readBuffer,
    overrides: post.outline.overrides,
    isDestroyed: () => destroyed,
    onWarm(ms) {
      perfLoad.compileMs = ms;
      if (inspecting) console.info('[shaders] built in', ms, 'ms', renderer.info.programs.length, 'programs');
    },
  }).then(async (drawable) => {
    if (!drawable) return;
    await onWarm?.();
    if (destroyed) return;
    resolution.resize();
    outside.repaint();
    if (outside.stats()) console.info('[blend]', JSON.stringify(outside.stats()));
    frame = requestAnimationFrame(tick);
  });

  return {
    setShot: (name, immediate) => void (opening?.go(name) || rig.setShot(name, immediate)),
    getShot: () => rig.shot,
    /** The page's room for a fabric view's floating cloth: a DOMRect-like box in CSS pixels (house/fabricFloat.js). */
    setFloatBox: (rect) => float.setBox(rect),
    /** The Look panel's switches (look.js LOOK): the shadows, bounce, tones and snow change at once; the mix needs a reload. */
    setLook: (panel) => {
      const next = litLook(panel);
      current = next;
      if (time && next.hour !== hour) {
        hour = next.hour;
        time.set(hour); // what follows the sun listens for it (timeOfDay.js onSun)
        meterDue = !!meter; // checked again
      }
      aimExposure(); // the Brightness slider: eases there
      outside.set(next);
      wind?.set(next.wind);
      shadows.setWind(!!wind && next.wind);
      wind?.setControl({
        sine: next.sine,
        strength: next.windStrength,
        lean: next.lean,
        pickup: next.pickup,
        period: next.pushEvery,
        lull: next.lull,
        vary: next.vary,
        varyGap: next.varyGap,
        curtains: next.curtains,
      });
      leafBits?.setAmount(next.wind ? next.leafBits : 0);
      snowfall?.set({ on: next.snow, amount: next.snowfall });
      house.setSnow(next.snow);
      effects.setLook(next);
    },
    /**
     * Changes the graphics settings while the page runs (quality.js). Returns whether the page must
     * reload for them: the texture detail is made at load.
     */
    setQuality(next) {
      // Every change shows at once (the user, 2026-12-18: "get rid of the save and reload.. just
      // ensure every setting has immediate effect if possible"). The `live` settings (quality.js
      // isLive) change here; any other is built in at load, so the panel reloads the page for it.
      const n = normalise(next);
      const changed = Object.keys(n).filter((k) => n[k] !== Q[k]);
      if (!changed.length) return { reload: false };
      if (changed.some((k) => !isLive(k))) return { reload: true };
      // Baked clouds are made at load (post/takramClouds.js), with the times of day they offer.
      if (changed.includes('clouds') && (Q.clouds === 'baked' || n.clouds === 'baked')) return { reload: true };
      // The low-detail leaf rules are picked at load from the Back group (LOW_LEAVES_FROM).
      if (changed.includes('treeFurthest') && (lowTrees || n.treeFurthest <= LOW_LEAVES_FROM)) return { reload: true };
      Object.assign(Q, n); // post.js and stage/resolution.js read Q as they go
      if (changed.includes('resolution') || changed.includes('aa')) resolution.resize(true); // the pixel ratio, and SMAA on or off for it
      if (changed.includes('shadows')) {
        const S = shadowSize();
        for (const [light, size] of [
          [sun, S.sun],
          [sky, S.sky],
          [side, S.side],
        ]) {
          if (!light?.shadow || light.shadow.mapSize.x === size) continue;
          light.shadow.mapSize.setScalar(size);
          light.shadow.map?.dispose(); // three makes it again at the new size
          light.shadow.map = null;
        }
        shadows.redraw();
      }
      if (changed.includes('movingShadows')) shadows.setMoving(Q.movingShadows === 'on');
      if (['outlines', 'ao', 'sunRays', 'glowSteps', 'clouds'].some((k) => changed.includes(k))) post.applyQuality();
      if (changed.includes('sunRays')) effects.refresh(); // the dust in the beams
      if (changed.includes('reflection')) landscape.setMirrorKept?.(Q.reflection === 'kept');
      if (changed.includes('grassDetail') || changed.includes('grassDensity')) applyGrass(Q);
      // With LIVE_DEBUG: the trees, the ink on them and the reflection (quality.js debugLive).
      if (changed.some((k) => /^(outlines|keptTrees|bushDetail|treeFurthest)$/.test(k))) applyTrees(Q);
      if (['reflectTrees', 'reflectGrass', 'reflectDetail'].some((k) => changed.includes(k))) {
        landscape.setReflection?.({
          trees: Q.reflectTrees / 100,
          grass: Q.reflectGrass / 100,
          detail: Q.reflectDetail / 100,
        });
      }
      return { reload: false };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(frame);
      if (window.__interior?.scene === scene) delete window.__interior;
      for (const root of scene.children) {
        // Riverside disposes its own meshes, including its bridge and vegetation.
        if (root !== landscape.group) root.traverse((o) => o.geometry?.dispose());
      }
      for (const x of owned.reverse()) x.dispose();
    },
  };
}
