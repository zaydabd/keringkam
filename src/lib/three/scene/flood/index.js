// The river comes in: the flood, switched on by the button beside Walk (components/Interior.svelte)
// through the scene's setFlood. Everything it needs is made the first time it is switched on, so a
// visit without it costs nothing. ?flood=on starts with the water rising; ?flood=2.28 holds it at
// that height (m over the floor), and ?flood=0.2,1.3 in the room and outside, for shots.

import * as THREE from 'three';
import { sunTint } from '../settings/timeOfDay.js';
import { INTERIOR_THEME } from '../themes/index.js';
import { FLOOD, levelAt, wayTo } from './settings.js';
import { createWaves } from './waves.js';
import { createPour } from './pour.js';
import { findLeaks } from './leaks.js';
import { WaterPass } from './waterPass.js';
import { createPieces } from './pieces.js';
import { createFish } from './fish.js';
import { createMotes } from './motes.js';

const ROOM_TONE = new THREE.Color(INTERIOR_THEME.materials.wall); // what the water mirrors of the room, where the picture has nothing

/**
 * `post`: post/post.js (addWater); `house`: its room, fabrics and painted shadows; `day`: the
 * daylight's colour (linear); `held`: the heights the water is held at (settings.js heldAt), or null. Returns
 * { set(on), on, level, outside, wet, update(t, dt), dispose() }: `level` is the water's height in the
 * room now (m), `outside` the river's, `wet` 0 .. 1 how far the room is full, which slows the wind.
 */
export function createFlood({ renderer, scene, camera, post, house, sun, wind, day, gradientMap, held = null }) {
  let made = null;
  let on = false;
  let p = 0; // how far along its way in (settings.js FLOOD.way)
  let lead = 0; // 0 .. 1: how much of its lead the river has (none on the way out)
  let river = -Infinity;
  const size = new THREE.Vector2();
  const tint = new THREE.Color();
  const eye = new THREE.Vector4(0, 0, 0, 0.95); // the fish go round the viewer too

  function make() {
    const waves = createWaves();
    const leaks = findLeaks();
    const pass = new WaterPass({
      camera,
      sun,
      waves,
      counts: { pours: leaks.pours.length, wells: leaks.wells.length },
      after: (r) => motes.draw(r, camera, r.getDrawingBufferSize(size).y),
    });
    const pour = (pass.pour = createPour(pass.uniforms, leaks));
    const motes = createMotes(pass.uniforms);
    pass.uniforms.roomTone.value.copy(ROOM_TONE).multiplyScalar(0.55);
    const pieces = createPieces(house.group.getObjectByName('room'), house.fabrics.mesh);
    const fish = createFish({ gradientMap });
    pass.show(false);
    post.addWater(pass);
    return { waves, pass, pour, motes, pieces, fish };
  }
  // Makes it all, and has the graphics card compile it in the background: the picture would stand
  // still for over a second if that were left to the first frame.
  async function prepare() {
    made = make();
    const quads = new THREE.Scene();
    const plane = new THREE.PlaneGeometry(2, 2).deleteAttribute('normal'); // as three.js draws a full screen
    for (const m of [...made.pass.materials, ...made.waves.materials]) quads.add(new THREE.Mesh(plane, m));
    const was = renderer.getRenderTarget();
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); // compiled for a buffer, not the screen
    renderer.setRenderTarget(target);
    const all = [quads, ...made.waves.scenes, made.pour.scene, made.motes.scene].map((s) =>
      renderer.compileAsync(s, camera),
    );
    all.push(renderer.compileAsync(made.fish.group, camera, scene));
    renderer.setRenderTarget(was);
    await Promise.all(all);
    plane.dispose();
    target.dispose();
  }
  let ready = null; // prepare()'s promise
  function show(next) {
    made.pass.show(next);
    made.pieces.show(next);
    lead = next ? 1 : 0;
    if (next) scene.add(made.fish.group);
    else made.fish.group.removeFromParent();
    if (!next) {
      wind?.setFlood(-100, 0);
      house.setContactShadows?.(1);
      if (house.floorMirror) house.floorMirror.uniforms.floorShine.value = 1;
    }
    post.ao?.refresh(); // worked out with the furniture where it now is
  }
  const flood = {
    get on() {
      return on;
    },
    get level() {
      return made?.pass.enabled ? levelAt(p) : -Infinity;
    },
    get outside() {
      return made?.pass.enabled ? river : -Infinity;
    },
    wet: 0,
    set(next) {
      on = !!next;
      if (!on) return;
      ready ??= prepare();
      ready.then(() => on && made && !made.pass.enabled && show(true));
    },
    update(t, dt) {
      if (!made?.pass.enabled) return;
      if (held && on) p = wayTo(held.room);
      else p = THREE.MathUtils.clamp(p + (on ? dt / FLOOD.rise : -dt / FLOOD.drain), 0, 1);
      if (!on && p === 0) {
        flood.wet = 0;
        return show(false);
      }
      const [ways, S] = [levelAt(p, FLOOD.river), THREE.MathUtils.smoothstep];
      const level = held && on ? held.room : Math.min(levelAt(p), ways);
      lead = THREE.MathUtils.clamp(lead + (on ? dt : -dt) / FLOOD.settle, 0, 1);
      river = held && on ? held.river : THREE.MathUtils.lerp(level, ways, lead);
      const U = made.pass.uniforms;
      const F = FLOOD.front;
      U.level.value = level;
      U.outside.value = river;
      U.stir.value = river > 0 ? S(river - Math.max(level, 0), 0.01, 0.4) : 0;
      U.sideFront.value = FLOOD.sideFront.reach * S(p, FLOOD.sideFront.from, FLOOD.sideFront.to);
      made.pour.wells.forEach(([x, z], k, all) => {
        const from = FLOOD.wells.from + (FLOOD.wells.each * k) / (all.length - 1);
        U.wells.value[k].set(x, z, FLOOD.wells.reach * S(p, from, from + FLOOD.wells.takes) ** 0.6);
      });
      made.pour.landings(level, river, (k, x, z, hx, hz, strength) => {
        U.lands.value[k].set(x, z, hx, hz);
        U.landed.value[k] = strength;
      });
      U.time.value = t;
      U.front.value = THREE.MathUtils.lerp(-0.4, F.reach, THREE.MathUtils.smoothstep(p, F.from, F.to));
      U.appear.value = THREE.MathUtils.smoothstep(p, 0, 0.06);
      sunTint(sun, tint);
      U.day.value.copy(day).multiply(tint);
      U.sunColour.value.copy(sun.color).multiplyScalar(sun.intensity * 0.45);
      flood.wet = THREE.MathUtils.smoothstep(level, 0.1, 1.4);
      wind?.setFlood(level, t, river);
      house.setContactShadows?.(1 - THREE.MathUtils.smoothstep(level, 0.05, 0.4));
      if (house.floorMirror)
        house.floorMirror.uniforms.floorShine.value = 1 - THREE.MathUtils.smoothstep(level, 0.1, 0.5);
      made.waves.update(renderer, t);
      made.pieces.update(t, level);
      const at = camera.matrixWorld.elements;
      eye.set(at[12], at[13], at[14], eye.w);
      made.fish.update(t, level, river, [...made.pieces.places, eye]);
    },
    dispose() {
      if (!made) return;
      for (const x of [made.fish, made.pieces, made.motes, made.pour, made.pass, made.waves]) x.dispose();
      made = null;
    },
  };
  return flood;
}
