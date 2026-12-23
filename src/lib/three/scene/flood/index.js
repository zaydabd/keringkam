// The river comes in: the flood, switched on by the button beside Walk (components/Interior.svelte)
// through the scene's setFlood. Everything it needs is made the first time it is switched on, so a
// visit without it costs nothing. ?flood=on starts with the water rising; ?flood=2.28 holds it at
// that height (m over the floor), for shots.

import * as THREE from 'three';
import { sunTint } from '../settings/timeOfDay.js';
import { INTERIOR_THEME } from '../themes/index.js';
import { FLOOD, levelAt, wayTo } from './settings.js';
import { createWaves } from './waves.js';
import { WaterPass } from './waterPass.js';
import { createPieces } from './pieces.js';
import { createFish } from './fish.js';
import { createMotes } from './motes.js';

const ROOM_TONE = new THREE.Color(INTERIOR_THEME.materials.wall); // what the water mirrors of the room, where the picture has nothing

/**
 * `post`: post/post.js (addWater); `house`: its room, fabrics and painted shadows; `day`: the
 * daylight's colour (linear); `held`: a height the water is held at, or null. Returns { set(on), on,
 * level, wet, update(t, dt), dispose() }: `level` is the water's height now (m), `wet` 0 .. 1 how
 * far the room is full, which slows the wind.
 */
export function createFlood({ renderer, scene, camera, post, house, sun, wind, day, gradientMap, held = null }) {
  let made = null;
  let on = false;
  let p = 0; // how far along its way in (settings.js FLOOD.way)
  const size = new THREE.Vector2();
  const tint = new THREE.Color();
  const eye = new THREE.Vector4(0, 0, 0, 0.95); // the fish go round the viewer too

  function make() {
    const waves = createWaves();
    const pass = new WaterPass({
      camera,
      sun,
      waves,
      after: (r) => motes.draw(r, camera, r.getDrawingBufferSize(size).y),
    });
    const motes = createMotes(pass.uniforms);
    pass.uniforms.roomTone.value.copy(ROOM_TONE).multiplyScalar(0.55);
    const pieces = createPieces(house.group.getObjectByName('room'), house.fabrics.mesh);
    const fish = createFish({ gradientMap });
    post.addWater(pass);
    return { waves, pass, motes, pieces, fish };
  }
  function show(next) {
    if (next) made ??= make();
    else if (!made) return;
    made.pass.show(next);
    made.pieces.show(next);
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
    wet: 0,
    set(next) {
      on = !!next;
      if (on && !made?.pass.enabled) show(true);
    },
    update(t, dt) {
      if (!made?.pass.enabled) return;
      const was = p;
      if (held !== null && on) p = wayTo(held);
      else p = THREE.MathUtils.clamp(p + (on ? dt / FLOOD.rise : -dt / FLOOD.drain), 0, 1);
      if (!on && p === 0) {
        flood.wet = 0;
        return show(false);
      }
      const level = levelAt(p);
      const U = made.pass.uniforms;
      const F = FLOOD.front;
      U.level.value = level;
      U.time.value = t;
      U.front.value = THREE.MathUtils.lerp(-0.4, F.reach, THREE.MathUtils.smoothstep(p, F.from, F.to));
      U.appear.value = THREE.MathUtils.smoothstep(p, 0, 0.06);
      U.rising.value = held !== null ? 0 : p > was ? 1 : 0;
      sunTint(sun, tint);
      U.day.value.copy(day).multiply(tint);
      U.sunColour.value.copy(sun.color).multiplyScalar(sun.intensity * 0.45);
      flood.wet = THREE.MathUtils.smoothstep(level, 0.1, 1.4);
      wind?.setFlood(level, t);
      house.setContactShadows?.(1 - THREE.MathUtils.smoothstep(level, 0.05, 0.4));
      if (house.floorMirror)
        house.floorMirror.uniforms.floorShine.value = 1 - THREE.MathUtils.smoothstep(level, 0.1, 0.5);
      made.waves.update(renderer, t);
      made.pieces.update(t, level);
      const at = camera.matrixWorld.elements;
      eye.set(at[12], at[13], at[14], eye.w);
      made.fish.update(t, level, [...made.pieces.places, eye]);
    },
    dispose() {
      if (!made) return;
      for (const x of [made.fish, made.pieces, made.motes, made.pass, made.waves]) x.dispose();
      made = null;
    },
  };
  return flood;
}
