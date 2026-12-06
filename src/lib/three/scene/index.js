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
//   meter.js, the one tone map, sRGB, grade) -> anti-aliasing (SMAA).
// Inspection, all as URL parameters before the #:
//   debug = nopost | flat | silhouette | paint-pigment | paint-edge | paint-bleed | gloss | meter | fabric-mask
//           | water-normal | water-fresnel | water-filter | water-reflection | water-body
//           | water-crest | water-lost
//   off   = ink, pigment, grade, aa, outside, ao, contact, gloss (comma-separated: switches those off),
//           the lights: sun, sky, side, bounce, and skyshadow (the sky light casts no shadow)
//   cam   = design (default) | near | far      look = x,y (fixes the pointer sway, -1..1)
//   view  = seat (default) | window | fabric-<name> (start in that camera shot; SHOTS below)
//   seed  = n (moves the pigment field and the painted textures)
//   t     = seconds (stops the clock of the view outside, so two captures match pixel for pixel)
//   eye = x,y,z   yaw = deg   pitch = deg   fov = deg   (a free camera, for close-ups)
//   perf  (or perf=n: n seconds per shot) a timed run from the seat to the window (perf.js)
//   dpr   = n (draws at this pixel ratio and never steps it down; default: the device's, up to 3)
//   plantsun = old (the plants outside keep their own light, not the scene's sun)
// Keys: with Walk on (the button beside Graphics; setWalk), W/S or up/down move forward/back and
//   A/D or left/right slide sideways; Shift: faster. Dragging on the view (mouse or touch) turns it
//   all the way round, at any time. Choosing a view from the menu goes back to that
//   view. No collision: it can pass through walls.
//   theme = original (default) | detailed | clay: the theme (themes/index.js). clay is the clay render, the
//           scene without its look (themes/clay.js); theme=off still means clay. The theme
//           picker in Interior.svelte sets it.

import * as THREE from 'three';
import './stableShadows.js'; // soft shadow edges dithered on the world, not the screen
import { toonGradient } from './toon.js';
import { createRiverside, OBJECTS } from './riverside/index.js';
import { createHouse } from './house/index.js';
import { createMeter, REFERENCE_EXPOSURE } from './post/meter.js';
import { RESOLUTIONS, MAX_PIXEL_RATIO, MIN_PIXEL_RATIO, PACE, SHADOWS, TEXTURES, normalise } from './quality.js';
import { createPerfRun } from './perf.js';
import { INTERIOR_THEME, OUTSIDE_THEME, CLAY_LOOK } from './themes/index.js';
import { PLAN } from './world/plan.js';
import { V } from '../../utils/three.js';
import { floraMode } from '../vegetation/stylised.js';
import { setFoliageSun } from '../vegetation/celFoliage.js';
import { applyMix } from './mix.js';
import { applyBlend } from './blend.js';
import { loadLook } from './look.js';
import { applyTones } from './tones.js';
import { applyWind } from './wind.js';
import { createLeafBits } from './leafBits.js';
import { applyCurtainGlow } from './curtainGlow.js';
import { createSunBounce } from './sunBounce.js';
import { createSunDust } from './sunDust.js';
import { sceneOptions } from '../../utils/urlOptions.js';
import { createLights } from './stage/lights.js';
import { createTimeOfDay } from './timeOfDay.js';
import { createCloudDrift } from './cloudDrift.js';
import { NO_INK_LAYER, MIRROR_LAYER } from './layers.js';
import { SHOTS, SHOT_MOVE_SECONDS } from './stage/shots.js';
import { createControls } from './stage/controls.js';
import { createFrameCounter } from './stage/frameRate.js';
import { createPost } from './post/post.js';
export { SHOTS, FABRIC_VIEWS } from './stage/shots.js';
export { PLAN } from './world/plan.js';
export { furnitureOverlaps } from './house/furniture.js';

const THEME = INTERIOR_THEME;
const WALK_MARGIN = 0.3; // m: how close walking gets to a wall

export function createScene(canvas, { onReady, onShot, onResolution, onFrameRate, quality, lookSwitches } = {}) {
  // The graphics settings (quality.js): the resolution, AO, shadows, anti-aliasing and texture
  // detail. setQuality changes them while the page runs.
  const Q = normalise(quality);
  const startedAt = performance.now();
  const params = sceneOptions();
  const debug = params.get('debug');
  const clay = CLAY_LOOK !== null; // the clay theme: the look switched off (themes/clay.js)
  const off = new Set((params.get('off') ?? '').split(',').filter(Boolean));
  const seed = Number(params.get('seed') ?? 0) || 0;
  const fixedLook = params.get('look')?.split(',').map(Number);
  // Camera bookmarks for validation: the design view, 1.4 m nearer, and 0.9 m further back.
  const camOffset = { near: -1.4, far: 0.9 }[params.get('cam')] ?? 0;
  // Free inspection camera: eye=x,y,z (metres), yaw and pitch (degrees, added to the design view;
  // positive yaw turns right, positive pitch looks up), fov (vertical degrees, e.g. 20 for a close-up).
  const num = (k) => (params.has(k) ? Number(params.get(k)) || 0 : null);
  const eyeParam = params.get('eye')?.split(',').map(Number);
  const yawParam = THREE.MathUtils.degToRad(num('yaw') ?? 0);
  const pitchParam = THREE.MathUtils.degToRad(num('pitch') ?? 0);
  const fovParam = num('fov');
  const dprParam = num('dpr');
  const clockParam = num('t');
  // ?stage=farbank,trees,... shows only those objects of the view outside (riverside/index.js
  // OBJECTS), without the room, from the window shot's eye; yaw, pitch, fov and eye then apply to
  // it. ?exposure=n sets the exposure instead of metering (the stage uses the window shot's, REFERENCE_EXPOSURE).
  const stage = params.get('stage')?.split(',').filter((n) => OBJECTS.includes(n)) ?? null;
  const exposureParam = num('exposure') ?? (stage ? REFERENCE_EXPOSURE : null);
  // The stylised plants (vegetation/stylised.js) are on by default; ?flora=off leaves them out.
  const flora = floraMode(params);
  // No MSAA on the screen under post-processing: the scene is drawn into the composer's own
  // (single-sample) buffers and only the last full-screen pass reaches the screen, so screen MSAA
  // would smooth nothing and still cost its memory and resolve. ?debug=nopost draws straight to
  // the screen and keeps it.
  // Everything with a dispose() that destroy() must free, in the order made: destroy() frees it
  // in reverse, so the renderer goes last.
  const owned = [];
  const own = (x) => (x && owned.push(x), x);
  const renderer = own(new THREE.WebGLRenderer({ canvas, antialias: debug === 'nopost' }));
  // The resolution (quality.js RESOLUTIONS): the device's own pixels up to the setting's pixel
  // count, like a game's render resolution. A 1080p screen is drawn at its own pixels at the
  // 1080p setting; a 2x laptop or a 4K monitor at about 1920 x 1080 pixels, stretched to fill it
  // (the user's choice, 2026-11-18): MDN's "rendering to a smaller back buffer, and upscaling the
  // result" (WebGL best practices). Pixels go with the ratio squared, so the ratio is
  // sqrt(budget / CSS pixels). ?maxpx=n sets the budget
  // (0: none), ?dpr=n fixes the ratio. If the device cannot keep up while the view moves,
  // paceResolution steps the device ratio down (PACE), never back up.
  let deviceRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
  const budget = () => (params.has('maxpx') ? num('maxpx') : RESOLUTIONS[Q.resolution].pixels);
  const ratioFor = (w, h) => {
    const max = budget();
    if (dprParam) return dprParam;
    return !max || !w || !h ? deviceRatio : Math.max(MIN_PIXEL_RATIO, Math.min(deviceRatio, Math.sqrt(max / (w * h))));
  };
  renderer.setPixelRatio(ratioFor(canvas.clientWidth, canvas.clientHeight));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // the sun and the room don't move: draw the shadows once
  renderer.shadowMap.needsUpdate = true;
  // Tone mapping belongs to the finish pass. The renderer's own setting only matters for
  // ?debug=nopost (drawn straight to the screen); it gets the same metered exposure.
  renderer.toneMapping = THREE.NeutralToneMapping;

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
  const looks = lookSwitches ?? loadLook();
  // The time of day (timeOfDay.js): the sun's and the sky's colours, from the Look panel's slider.
  // Set before anything that reads the sun's colour is made. Not in the clay theme (grey lights).
  const time = clay ? null : createTimeOfDay({ sun, sky, side, move: params.get('sunpath') !== 'fixed' });
  let hour = looks.hour;
  time?.set(hour);
  if (clay) scene.background = new THREE.Color(CLAY_LOOK.colour).multiplyScalar(LIGHT);

  const gradientMap = own(toonGradient(THEME.shading.bands, { smooth: THEME.shading.smooth }));
  // The house (house/index.js): the room, its fabrics, the shell and the garden.
  const house = own(createHouse({
    renderer, scene, camera, theme: THEME, params, debug, clay, off, seed, stage, flora, TX: TEXTURES[Q.textures], gradientMap, light: LIGHT, sky,
    // The wind stirs the fabrics where they hang free (wind.js addCloth). They are draped in
    // Workers, so this comes after the scene is made and the wind is set up below.
    onFabricsMade(meshes) {
      for (const m of meshes ?? []) bounce?.add(m); // lit by the sun patches too (sunBounce.js)
      const most = wind?.addCloth(meshes);
      if (most) console.info('[cloth]', JSON.stringify(most)); // m each moves at most
    },
    onFabricsPlaced(stats) {
      if (!stats) return;
      // They change what the camera sees: metered again. The page does not wait for that reading:
      // it comes back behind the frames already queued (a few ms on a GPU, but up to a minute in
      // software GL), and the exposure adapts to it as on a change of view.
      metered = false;
      metrics.fabrics = stats;
      if (perf) Object.assign(perfLoad, { fabricsMs: stats.readyMs });
      if (debug) console.info('fabrics', JSON.stringify(stats));
      if (SHOTS[shot].fabric) fabrics.showFull(SHOTS[shot].fabric);
    },
    onFabricsFull: () => (metrics.fabricsFull = true),
  }));
  const fabrics = house.fabrics;
  scene.add(house.group);
  // Outside: the Sarawak River at Kuching (riverside/index.js). ?off=outside hides it (the windows
  // then show plain daylight). ?debug=flat and ?debug=silhouette also apply to it.
  const outsideAt = performance.now();
  const landscape = own(createRiverside({ gradientMap, seed, fog: scene.fog, haze: AIR.daylight, light: LIGHT, key: AIR.key, sun: sun.userData.toSun, mode: clay ? 'clay' : debug === 'flat' || debug === 'silhouette' ? debug : undefined, stage, flora, layout: params.get('layout'), grass: params.get('grass') }));
  const outsideMs = performance.now() - outsideAt;
  if (clay) scene.fog = null; // no haze
  landscape.group.visible = !off.has('outside');
  if (params.has('wind')) landscape.setWind(num('wind')); // ?wind=0..1: the wind on the river (riverside setWind)
  landscape.setWaterView({ 'water-normal': 1, 'water-fresnel': 2, 'water-filter': 3, 'water-reflection': 4, 'water-body': 5, 'water-crest': 6, 'water-lost': 7, 'water-foam': 8, 'water-wind': 9 }[debug] ?? 0);
  // The plants outside (the riverside's and the garden's) share the scene's sun; ?plantsun=old
  // keeps their own light (FOLIAGE_SUN, behind the viewer), to compare. The room's plants keep it.
  const toSun = sun.userData.toSun; // follows the sun through the day (timeOfDay.js)
  if (params.get('plantsun') !== 'old') {
    for (const root of [landscape.group, house.outsidePlants]) if (root) setFoliageSun(root, toSun);
  }
  // The mix (mix.js): one light and one palette over the outside; off in the Look panel or ?mix=off.
  if (!clay && !debug && looks.mix) console.info('[mix]', JSON.stringify(applyMix({ roots: [landscape.group, house.outsidePlants], ground: house.outsideGround })));
  // The blend (blend.js): painted shadows under things outside, and the outside's own bounce light.
  // Both switch at once (setLook); not in the clay theme or the debug views.
  const blend = clay || debug ? null : own(applyBlend({
    casters: [...landscape.casters, ...house.outsideCasters],
    ground: {
      toonUp: [...landscape.ground.toonUp, ...house.outsideShadowed],
      toon: landscape.ground.toon,
      cel: landscape.ground.cel,
    },
    roots: [landscape.group, house.outsidePlants],
    materials: house.outsideMaterials,
    lawn: house.outsideGround?.color,
    toSun: sun.userData.design, // painted once, for the sun as designed
    look: looks,
  }));
  if (blend) console.info('[blend]', JSON.stringify(blend.stats));
  // The in-between tones (tones.js): lighter tops on the outside's crowns. Not in clay or debug.
  const tones = clay || debug ? null : own(applyTones({ roots: [landscape.group, house.outsidePlants], on: looks.tones }));
  if (tones) console.info('[tones]', JSON.stringify(tones.stats));
  // The wind (wind.js): the river's breeze in the outside's plants, the room's plants, curtains and
  // valances (and its fabrics, once draped: onFabricsMade). Not in clay or debug (the debug views
  // compare still frames).
  const roomMesh = (name) => house.group.getObjectByName('room')?.getObjectByName(name);
  const wind = clay || debug ? null : own(applyWind({
    roots: [landscape.group, house.outsidePlants],
    room: house.roomPlants,
    curtains: roomMesh('sheer'),
    valances: roomMesh('valance'),
    river: landscape.windUniforms,
    setRiver: (s) => landscape.setWind(s), // the slider sets the river's wind too
    on: looks.wind,
    control: { sine: looks.sine, strength: looks.windStrength, lean: looks.lean, pickup: looks.pickup, curtains: looks.curtains },
  }));
  if (wind) console.info('[wind]', JSON.stringify(wind.stats));
  // A few leaf bits off the plants in a strong push (leafBits.js). ?bits=off for captures.
  const leafBits = wind && params.get('bits') !== 'off' ? createLeafBits({ wind, plants: house.outsidePlants, amount: looks.wind ? looks.leafBits : 0 }) : null;
  if (leafBits) {
    own(leafBits);
    scene.add(leafBits.group);
    console.info('[leaf bits]', JSON.stringify(leafBits.stats));
  }
  scene.traverse((o) => o.isLight && o.layers.enable(MIRROR_LAYER)); // the river's mirror is lit like the view itself
  landscape.group.userData.noAO = true; // the view outside is too far for AO, and it moves
  scene.add(landscape.group);
  const items = [house, landscape, ...(wind ? [wind] : []), ...(leafBits ? [leafBits] : [])]; // each update(t, dt)
  if (flora === 'stylised') console.info('[flora] stylised', JSON.stringify({ outside: landscape.floraStats, room: house.stats.plants }));
  if (house.stats.garden) console.info('[garden]', JSON.stringify(house.stats.garden));
  if (debug) {
    console.info('outside', JSON.stringify(landscape.stats));
    for (const [name, r] of Object.entries(landscape.reports)) {
      if (r.contract) console.info(`contract ${r.contract.name}: ${r.contract.checks.map((c) => `${c.id} = ${c.value}`).join('; ')}`);
      if (r.stats) console.info(`built ${name}`, JSON.stringify(r.stats));
    }
  }
  camera.layers.enable(NO_INK_LAYER);

  // Post-processing (post/post.js).
  const post = own(createPost(renderer, scene, camera, { theme: THEME, outsideGrade: looks.mix ? OUTSIDE_THEME.grade : null, quality: Q, params, off, debug, clay, stage, seed, inkMask: house.inkMask, sun, sky: landscape.group.getObjectByName('sky'), clouds: landscape.clouds }));
  wind?.patchOverrides(post.outline.overrides); // the ink's lines move with what they outline
  // Dust that glints where it crosses a beam, stirred by the wind (sunDust.js); with the rays.
  const dust = post.rays ? own(createSunDust({ sun, wind, amount: looks.rays })) : null;
  if (post.rays) {
    post.rays.setAmount(looks.rays); // the Look panel's Sun rays slider
    items.push(post.rays); // the rays' streaks slide slowly (post/sunRays.js)
    scene.add(dust.group);
    items.push(dust);
  }
  // The curtains and valances glow where the sun shines on their far side (curtainGlow.js). Not in
  // clay or debug, or with ?off=glow.
  post.bloom?.setAmount(looks.bloom); // the Look panel's Glow slider (post/bloom.js)
  post.far?.setStyle(looks.farStyle); // the Look panel's Far rays style
  post.far?.setAmount(looks.farRays); // the Look panel's Far rays slider (post/farRays.js)
  const glow = clay || debug || off.has('glow') ? null : applyCurtainGlow({ materials: [roomMesh('sheer')?.material, roomMesh('valance')?.material], sun, amount: looks.curtainGlow });
  if (glow) items.push(glow);
  // The sun patches on the floor light the room around them (sunBounce.js): the room, its plants,
  // and its fabrics once draped (onFabricsMade). Not in clay or debug, or with ?off=sunbounce.
  const bounce = clay || debug || off.has('sunbounce') ? null : own(createSunBounce({ renderer, sun, amount: looks.sunBounce }));
  if (bounce) {
    bounce.add(house.group.getObjectByName('room'));
    bounce.add(house.roomPlants);
    items.push(bounce);
  }
  // The sky (the Look panel's Far rays style): 'clouds', the sky as layers (riverside/cloudLayers.js:
  // the dome keeps only its far, low clouds; the big ones are cards; the god rays come through the
  // gaps between them, post/cloudRays.js), or the painted dome with its clouds ('soft', 'heavenly':
  // post/farRays.js). The clouds drift with the wind and a cloud over the sun dims it (the Look
  // panel's Cloud shade): the cards' own drift, or the dome's map turning (cloudDrift.js, which
  // also turns the layers' far scraps). Not in clay or debug. The sun's light passed on follows
  // through each one's setAmount (sunLit below).
  let current = looks; // the Look panel as last set
  const skyDome = landscape.group.getObjectByName('sky');
  const sunWay = sun.userData.toSun;
  const layers = landscape.clouds && skyDome?.material?.map ? landscape.clouds : null;
  let layered = false;
  const setSky = (style) => {
    layered = !!layers && style === 'clouds';
    if (!layers) return;
    skyDome.material.map = layered ? landscape.skyMaps.clear : landscape.skyMaps.full;
    layers.group.visible = layered;
    post.takram?.setOn(layered);
    // takram's own sky in A: the painted dome and the sun's disc off
    if (post.takram?.mode === 'a') {
      skyDome.visible = !layered;
      const disc = layers.group.getObjectByName('sun');
      if (disc) disc.layers.disable(NO_INK_LAYER);
    }
  };
  // Takram's clouds (?takram, post/takramClouds.js): the cards only in the river's mirror.
  if (post.takram && layers) for (const c of layers.cards) c.mesh.layers.disable(NO_INK_LAYER);
  setSky(looks.farStyle);
  layers?.setCover(looks.clouds);
post.takram?.setCover(looks.clouds);
  const drift = time && skyDome?.material?.map && !debug && !off.has('clouds') ? createCloudDrift({ sky: skyDome, wind, camera, toSun: sunWay }) : null;
  const sunLit = (l) => {
    post.rays?.setAmount(l.rays);
    dust?.setAmount(l.rays);
    glow?.setAmount(l.curtainGlow);
    bounce?.setAmount(l.sunBounce);
    post.far?.setAmount(layered ? 0 : l.farRays);
    post.cloudRays?.setAmount(layered ? l.farRays : 0);
    post.cloudRays?.setShade(layered ? l.cloudShade : 0); // the clouds' shadows on the far land
  };
  if (layers) {
    const moving = !debug && !off.has('clouds');
    items.push({
      update(t, dt) {
        layers.update(t, moving ? dt : 0, { wind, camera, toSun: sunWay });
        layers.setSunColour?.(sun.color); // its disc
        landscape.skyMaps.clear.offset.x = landscape.skyMaps.full.offset.x; // the far scraps turn with the dome's
        if (layered) post.cloudRays?.update(); // the rays follow the clouds showing
      },
    });
  }
  if (drift) {
    items.push(drift);
    items.push({
      update() {
        const s = 1 - current.cloudShade * (layered ? (post.takram ? 0 : layers.cover()) : drift.cover()); // takram's: not yet read
        if (Math.abs(s - time.shade()) < 0.003) return;
        time.setShade(s);
        sunLit(current);
      },
    });
  }
  sunLit(looks);
  post.far?.setSpacing(looks.raySpacing); // the Look panel's Ray spacing
  post.cloudRays?.setSpacing(looks.raySpacing);
  post.cloudRays?.setHour(looks.hour); // fainter at noon
  const meter = own(createMeter(renderer));
  let metered = false;
  let meterToken = 0;
  let destroyed = false;
  const metrics = { frames: 0, cpuMs: 0, frameMs: 0 };
  renderer.info.autoReset = false; // count draw calls over all passes of a frame

  let width = 0;
  let height = 0;
  let shot = stage ? 'window' : SHOTS[params.get('view')] ? params.get('view') : 'seat';
  const move = { t: 1, from: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: C.fov } };
  let exposure = null; // the exposure in use; it follows exposureTarget
  let exposureTarget = 1;
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w;
    height = h;
    const ratio = ratioFor(w, h);
    if (ratio !== renderer.getPixelRatio()) {
      renderer.setPixelRatio(ratio);
      post.setPixelRatio(ratio);
    }
    metrics.pixelRatio = ratio;
    renderer.setSize(w, h, false);
    post.setSize(w, h);
    camera.aspect = w / h;
    // Keep R1's vertical view on wide screens; on narrow ones keep its horizontal view instead.
    if (move.t >= 1) {
      camera.fov = shotFov(shot);
      camera.updateProjectionMatrix();
    }
    metered = false; // a new framing shows a different share of window and wall
    const buffer = renderer.getDrawingBufferSize(new THREE.Vector2());
    onResolution?.({ width: buffer.x, height: buffer.y, cssWidth: w, cssHeight: h, pixelRatio: +ratio.toFixed(3) });
  }
  /** The lens of a shot for the current screen shape (vertical degrees). */
  function shotFov(name) {
    if (name === 'seat') {
      // Wide screens keep R1's vertical view; narrow ones keep its horizontal view instead.
      const hTan = Math.tan(THREE.MathUtils.degToRad(C.fov / 2)) * C.aspect;
      return fovParam || (camera.aspect >= C.aspect ? C.fov : Math.min(80, THREE.MathUtils.radToDeg(2 * Math.atan(hTan / camera.aspect))));
    }
    if (stage && fovParam) return fovParam;
    return camera.aspect >= 1 ? SHOTS[name].fov : Math.min(80, SHOTS[name].fov + 14); // a little wider on tall screens
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  // Steps the resolution down while frames come too slowly. Measured only on frames where the
  // view moved (the AO is worked out again then: the dearest frames), after the first frame is
  // ready: PACE.frames such frames with a median interval over PACE.slowMs (24 ms: under about 40
  // a second) step the device ratio down once, then it measures again. ?dpr=n fixes the ratio; a
  // timed ?perf run keeps it too. It never goes below 2: a 3x phone may step to 2, a 2x laptop
  // keeps 2 (at 1.5 the picture lost a quarter of its sharpness, measured; the user asked not to
  // lower the resolution). The resolution setting still caps the pixels drawn (ratioFor).
  const pace = { steps: dprParam || params.has('perf') ? [] : PACE.steps.filter((r) => r < deviceRatio), last: 0, samples: [], seen: new THREE.Matrix4() };
  function paceResolution(now) {
    const moved = !pace.seen.equals(camera.matrixWorld);
    pace.seen.copy(camera.matrixWorld);
    const interval = now - pace.last;
    pace.last = now;
    if (!readyCalled || !pace.steps.length || !moved || interval > PACE.hiddenMs) return; // a hidden tab, not a pace
    pace.samples.push(interval);
    if (pace.samples.length < PACE.frames) return;
    const median = pace.samples.sort((a, b) => a - b)[PACE.frames >> 1];
    pace.samples = [];
    if (median <= PACE.slowMs) return;
    deviceRatio = pace.steps.shift();
    width = 0; // resize() sizes every pass again at the new ratio
    resize();
    console.info(`interior: frames took ${median.toFixed(1)} ms while moving; drawing at pixel ratio ${metrics.pixelRatio}`);
  }

  // The pointer's sway, walking with the keys and dragging to look (stage/controls.js).
  const controls = own(createControls(canvas, camera, { fixedLook }));
  const { pointer, walk, turn } = controls;
  const look = new THREE.Vector2();

  const eye = V(...C.eye);
  eye.z += camOffset;
  const eyeGiven = eyeParam?.length === 3 && eyeParam.every(Number.isFinite);
  if (eyeGiven) eye.set(...eyeParam);
  if (fixedLook) pointer.set(fixedLook[0] || 0, fixedLook[1] || 0);
  const target = new THREE.Vector3();
  // Where a shot puts the camera, with the pointer's turn added inside that shot's limits.
  const poseCam = new THREE.PerspectiveCamera();
  function poseOf(name, into) {
    const sh = SHOTS[name];
    const seat = name === 'seat';
    const free = seat || !!stage; // the inspection camera's parameters apply
    const at = seat || (stage && eyeGiven) ? eye : V(...sh.eye);
    // A shot aims either by its pitch (and faces -z) or at a point (`at`).
    const aim = sh.at ? [Math.atan2(sh.at[0] - at.x, at.z - sh.at[2]), Math.atan2(sh.at[1] - at.y, Math.hypot(sh.at[0] - at.x, sh.at[2] - at.z))] : [0, THREE.MathUtils.degToRad(seat ? C.pitch : sh.pitch)];
    const yaw = aim[0] + (free ? yawParam : 0) - look.x * sh.look[0] + turn.x;
    const pitch = THREE.MathUtils.clamp(aim[1] + (free ? pitchParam : 0) - look.y * sh.look[1] + turn.y, -1.4, 1.4);
    // Walking stays inside the room (PLAN.room, WALK_MARGIN from the walls), when the shot's eye is
    // inside it; the stage and an eye placed outside (?eye=) walk freely.
    const R = PLAN.room;
    if (!stage && at.x > R.x0 && at.x < R.x1 && at.z > R.z0 && at.z < R.z1) {
      walk.x = THREE.MathUtils.clamp(at.x + walk.x, R.x0 + WALK_MARGIN, R.x1 - WALK_MARGIN) - at.x;
      walk.z = THREE.MathUtils.clamp(at.z + walk.z, R.z0 + WALK_MARGIN, R.z1 - WALK_MARGIN) - at.z;
    }
    into.position.copy(at).add(walk);
    target.set(into.position.x + Math.sin(yaw) * Math.cos(pitch), into.position.y + Math.sin(pitch), into.position.z - Math.cos(yaw) * Math.cos(pitch));
    into.lookAt(target);
  }
  /** Meters the scene from a shot's frame and sets the exposure to move towards. */
  function meterFor(name) {
    poseCam.aspect = camera.aspect;
    poseCam.fov = shotFov(name);
    poseCam.near = camera.near;
    poseCam.far = camera.far;
    poseCam.layers.mask = camera.layers.mask;
    poseCam.updateProjectionMatrix();
    poseOf(name, poseCam);
    poseCam.updateMatrixWorld();
    const token = ++meterToken; // only the latest reading counts
    // The sun's light passed on (the curtains' glow, the patches' bounce, the clouds' lit edges) is left out of the
    // reading, so it brightens the room instead of the exposure taking it back (the user, round 2
    // of the god rays: "it should make things really white/bright").
    // A passing cloud too: the exposure is set for the clear sun, so the cloud's shade shows.
    const shade = time?.shade() ?? 1;
    time?.setShade(1);
    glow?.hold(true);
    bounce?.hold(true);
    post.far?.hold(true);
    post.cloudRays?.hold(true);
    const reading = meter.measure(scene, poseCam); // draws now, reads back later
    glow?.hold(false);
    bounce?.hold(false);
    post.far?.hold(false);
    post.cloudRays?.hold(false);
    time?.setShade(shade);
    reading
      .then((average) => {
        if (token !== meterToken || destroyed) return;
        exposureTarget = exposureParam ?? meter.exposureFor(average, L.exposureEV + SHOTS[name].ev);
        if (exposure === null) exposure = exposureTarget; // the first reading: no fade in
        metrics.luminance = average;
        metrics.exposure = exposureTarget;
        if (debug) console.info('meter: average luminance', average.toFixed(4), 'exposure', exposureTarget.toFixed(3), 'shot', name);
      })
      .catch(() => {}); // the scene was destroyed while the read was in flight
  }
  /** Moves to another shot: one eased interpolation of position, direction and lens. */
  function setShot(name, immediate = false) {
    if (!SHOTS[name] || (name === shot && move.t >= 1)) return;
    move.from.position.copy(camera.position);
    move.from.quaternion.copy(camera.quaternion);
    move.from.fov = camera.fov;
    shot = name;
    controls.reset(); // a view from the menu starts where that view stands, facing its way
    move.t = immediate ? 1 : 0;
    if (SHOTS[name].fabric) fabrics.showFull(SHOTS[name].fabric);
    if (width) meterFor(name); // start adapting now, so the light changes during the move, not after it
    onShot?.(name);
  }
  const timer = new THREE.Timer();
  let frame = 0;
  const frames = own(createFrameCounter(onFrameRate)); // the settings panel's counter (stage/frameRate.js)
  let readyCalled = false;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    resize();
    timer.update(now);
    renderer.info.reset();
    const t0 = performance.now();
    perf?.begin();
    const dt = Math.min(timer.getDelta(), 0.1);
    for (const item of items) item.update(clockParam ?? timer.getElapsed(), dt); // the scene's items (house/, riverside/)
    if (fixedLook) look.copy(pointer);
    else {
      look.lerp(pointer, 1 - Math.exp(-dt * 2)); // smooths the input, not the camera
      // The smoothing only ever approaches the pointer: the view kept turning by fractions of a
      // pixel for about 17 s after each move (and the AO was worked out again every frame). Within
      // a twentieth of a pixel it takes the last step, and the view holds still.
      const f = (height || 1) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); // CSS px a radian
      const [lx, ly] = SHOTS[shot].look;
      if (Math.abs(pointer.x - look.x) * lx * f < 0.05 && Math.abs(pointer.y - look.y) * ly * f < 0.05) look.copy(pointer);
    }
    controls.step(dt);
    poseOf(shot, poseCam);
    if (move.t < 1) {
      // A move between shots is one interpolation and nothing else: no second smoother on top.
      move.t = Math.min(1, move.t + dt / SHOT_MOVE_SECONDS);
      const e = 1 - (1 - move.t) ** 1.8;
      camera.position.lerpVectors(move.from.position, poseCam.position, e);
      camera.quaternion.slerpQuaternions(move.from.quaternion, poseCam.quaternion, e);
      camera.fov = THREE.MathUtils.lerp(move.from.fov, shotFov(shot), e);
      camera.updateProjectionMatrix();
    } else {
      camera.position.copy(poseCam.position);
      camera.quaternion.copy(poseCam.quaternion);
    }
    if (!metered && width) {
      metered = true;
      meterFor(shot); // the reading arrives a frame or two later; the veil stays up until then
    }
    if (exposure !== null && exposure !== exposureTarget) {
      // Eye adaptation: quicker towards a brighter view than towards a darker one (the skill's rates).
      const rate = exposureTarget > exposure ? 3.2 : 1.1;
      exposure += (exposureTarget - exposure) * (1 - Math.exp(-dt * rate));
      if (Math.abs(exposure - exposureTarget) < 0.002 || fixedLook) exposure = exposureTarget;
    }
    if (exposure !== null) post.setExposure(exposure);
    camera.updateMatrixWorld();
    dust?.setView(height * renderer.getPixelRatio(), camera.fov);
    paceResolution(now);
    frames.count(now);
    post.setView();
    perf?.section('mirror');
    landscape.renderMirror(renderer, scene, camera);
    perf?.section(debug === 'nopost' ? 'scene' : 'ink-prep');
    if (debug === 'nopost') renderer.render(scene, camera);
    else post.render(dt);
    perf?.end(now, performance.now() - t0);
    if (perf && perfLoad.firstFrameMs == null) Object.assign(perfLoad, { firstFrameMs: +(performance.now() - t0).toFixed(1), firstFrameAtMs: Math.round(performance.now()) });
    if (!readyCalled && exposure !== null && ((!fabrics.pending && !landscape.pending) || performance.now() - startedAt > 12000)) {
      // Ready once a frame has been drawn at the metered exposure, with the fabrics and the
      // bridge's model in place (or after 12 s without them).
      readyCalled = true;
      if (perf) perfLoad.readyAtMs = Math.round(performance.now());
      if (debug) console.info('triangles', renderer.info.render.triangles, 'calls', renderer.info.render.calls);
      onReady?.();
    }
    // Inspection metrics, from the first ready frame: after 15 warm-up frames, average 30 frames. cpuMs is the time spent in
    // this function (it does not include the GPU's own work); frameMs is the time between frames.
    if (readyCalled && (debug || params.has('cam') || params.has('off') || params.has('seed') || params.has('theme') || fixedLook || params.has('shot'))) {
      window.__interiorMetrics = metrics; // inspection scripts wait on .frames and .done
      metrics.frames++;
      metrics.eye = camera.position.toArray().map((v) => +v.toFixed(3));
      if (drift) metrics.clouds = { layered, cover: +(layered ? layers.cover() : drift.cover()).toFixed(3), shade: +time.shade().toFixed(3), turn: +skyDome.material.map.offset.x.toFixed(4), showing: layers ? +layers.amount().toFixed(3) : null }; // cloudLayers.js, cloudDrift.js
      if (metrics.frames > 15 && metrics.frames <= 45) {
        metrics.cpuMs += (performance.now() - t0) / 30;
        metrics.frameMs += (timer.getDelta() * 1000) / 30;
      }
      if (metrics.frames === 46) {
        const px = renderer.getPixelRatio();
        metrics.triangles = renderer.info.render.triangles;
        metrics.calls = renderer.info.render.calls;
        metrics.textures = renderer.info.memory.textures;
        metrics.geometries = renderer.info.memory.geometries;
        const S = shadowSize();
        metrics.targets = `composer 2 x ${Math.round(width * px)}x${Math.round(height * px)} half-float; ${post.outline.lines ? 'ink 1 x same + depth' : 'ink lines off'}; shadows sun ${S.sun}, sky ${S.sky}, side ${S.side}; meter 64x36 half-float + 64x36 bytes`;
        metrics.done = true;
        console.info('metrics', JSON.stringify(metrics));
      }
    }
  }
  // ?perf: the timed run from the seat to the window (perf.js). It starts from the seat whatever
  // ?view says, so every run covers the same path.
  const perfLoad = { buildMs: +(performance.now() - startedAt).toFixed(1), outsideMs: +outsideMs.toFixed(1) };
  const perf = params.has('perf') ? own(createPerfRun(renderer, { hold: Number(params.get('perf')) || 3, go: () => setShot('window'), moving: () => move.t < 1, load: perfLoad })) : null;
  if (perf) {
    setShot('seat', true);
    // Time each composer pass on its own (scene, ao, ink, pigment, finish, aa).
    for (const pass of post.composer.passes) perf.wrap(pass, post.passName(pass));
  }
  // Inspection handle for profiling scripts (?perf or ?debug only): stop the loop, draw one frame.
  if (perf || debug) {
    window.__interior = {
      renderer, scene, camera, composer: post.composer, outline: post.outline, landscape, setShot,
      get aoComputes() { return post.ao?.computes ?? null; }, // frames the AO was worked out (ao.js)
      stop: () => cancelAnimationFrame(frame),
      draw() {
        camera.updateMatrixWorld();
        post.setView();
        landscape.renderMirror(renderer, scene, camera);
        post.render(0);
      },
    };
  }
  frame = requestAnimationFrame(tick);

  return {
    setShot,
    getShot: () => shot,
    /** Turns walking with WASD and the arrow keys on or off; off stops any held key. */
    setWalk: (on) => controls.setWalk(on),
    /** The Look panel's switches (look.js LOOK): the shadows, bounce and tones change at once; the mix needs a reload. */
    setLook: (next) => {
      current = next;
      if (time && next.hour !== hour) {
        hour = next.hour;
        time.set(hour); // the colours below follow it through their setAmount
        post.cloudRays?.setHour(hour);
        metered = false; // metered again
      }
      post.far?.setStyle(next.farStyle);
      post.far?.setSpacing(next.raySpacing);
      post.cloudRays?.setSpacing(next.raySpacing);
      setSky(next.farStyle);
      layers?.setCover(next.clouds);
      post.takram?.setCover(next.clouds);
      blend?.set(next);
      tones?.set(next.tones);
      wind?.set(next.wind);
      wind?.setControl({ sine: next.sine, strength: next.windStrength, lean: next.lean, pickup: next.pickup, curtains: next.curtains });
      leafBits?.setAmount(next.wind ? next.leafBits : 0);
      sunLit(next);
      post.bloom?.setAmount(next.bloom);
    },
    /**
     * Changes the graphics settings while the page runs (quality.js). Returns whether the page must
     * reload for them: the texture detail is made at load.
     */
    setQuality(next) {
      const n = normalise(next);
      const reload = n.textures !== Q.textures;
      const shadowsChanged = n.shadows !== Q.shadows;
      Object.assign(Q, n);
      post.applyQuality();
      if (shadowsChanged) {
        const S = shadowSize();
        sun.shadow.mapSize.setScalar(S.sun);
        sky.shadow.mapSize.setScalar(S.sky);
        side.shadow.mapSize.setScalar(S.side);
        renderer.shadowMap.needsUpdate = true; // three.js resizes each map on its next draw (WebGLShadowMap)
      }
      width = 0; // resize() sizes every pass again: resolution, AO buffer, anti-aliasing
      resize();
      return { reload };
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      scene.traverse((o) => o.geometry?.dispose());
      for (const x of owned.reverse()) x.dispose();
    },
  };
}
