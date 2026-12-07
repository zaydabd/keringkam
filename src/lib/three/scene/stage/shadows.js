// The shadows: the one place that says what casts, for which light, and when each light's
// shadows are drawn (the user, 2026-12-07: shadows "should kind of be dynamic", and the items
// should say their own shadow, like the wind).
//
// What casts is said by the makers (shadowLabel.js labelShadow). Each labelled mesh casts for its
// lights, which see only their own layer, so a light's shadows come out the same whatever render
// draws them first (the river's mirror used to draw the sun's with the outside's layers only,
// and the room lost its walls' shadows). A part's shadow takes its own shape and its move:
//   - a cut-out texture (the lattice): a hole where its alpha is under a half;
//   - a part with its own shader (a plant's leaf cards, built in the vertex shader): its shadow is
//     drawn with that same shader, its colour thrown away, so the cards and their holes match;
//   - a part that moves in the wind (its wind label, windLabel.js): its shadow moves with it.
// When: every light at the start, when casters are added (the fabrics) and when the shadow
// quality changes; the sun's when it moves (the time of day: it listens, onSun); and, while the
// wind blows and Moving shadows is on, every frame for each light that lights something moving.

import * as THREE from 'three';
import { shadowLabelOf } from '../../shadowLabel.js';
import { windLabelOf } from '../../windLabel.js';
import { SUN_SHADOW_LAYER, FURNITURE_LAYER, SIDE_LAYER } from '../shared/layers.js';
import { onSun } from '../settings/timeOfDay.js';

/** The layer each light's shadow camera sees: the casters labelled for it are put on it. */
const LAYER = { sun: SUN_SHADOW_LAYER, sky: FURNITURE_LAYER, side: SIDE_LAYER };

/** Whether a material moves in the wind (its label says so; 'still' does not). */
const moves = (m) => {
  const kind = windLabelOf(m)?.kind;
  return !!kind && kind !== 'still';
};

// A fragment shader made into a depth-only one: its own main() still runs (so its discards still
// cut holes), but only depth counts.
function depthOnly(fragmentShader) {
  const renamed = fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/, 'void shadowSurface()');
  return `${renamed}\nvoid main() { shadowSurface(); }`;
}

const CUTOUT_GLSL = /* glsl */ `
uniform sampler2D shadowCut;
varying vec2 vShadowUv;`;

/** A cut-out on a built-in depth material: a hole where the texture's alpha is under a half. */
function addCutout(shader, texture) {
  shader.uniforms.shadowCut = { value: texture };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vShadowUv;`)
    .replace('#include <uv_vertex>', `#include <uv_vertex>\n  vShadowUv = uv;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${CUTOUT_GLSL}`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n  if ( texture2D( shadowCut, vShadowUv ).a < 0.5 ) discard;`);
}

/**
 * The material a mesh's shadow is drawn with, or null when three's own is right (a still part of
 * a built-in material with no cut-out). It follows `m` as `m` is patched later (the wind):
 * its shader is made from `m`'s when it compiles.
 */
function depthTwin(m, cutout) {
  if (m.isShaderMaterial) {
    const t = new THREE.ShaderMaterial({
      vertexShader: m.vertexShader,
      fragmentShader: m.fragmentShader,
      uniforms: m.uniforms, // shared: what moves it (the wind's clock) is the same object
      defines: { ...m.defines },
      side: m.side,
      glslVersion: m.glslVersion,
      // What changes the shader's own lines (its prefix) as on the part: a plant's cards read
      // their vertex colours (`color`), and its own lights or fog if it takes them.
      vertexColors: m.vertexColors,
      lights: m.lights,
      fog: m.fog,
      clipping: m.clipping,
    });
    t.extensions = { ...m.extensions };
    t.onBeforeCompile = (shader, renderer) => {
      m.onBeforeCompile.call(m, shader, renderer);
      shader.fragmentShader = depthOnly(shader.fragmentShader);
    };
    t.customProgramCacheKey = () => `${m.customProgramCacheKey()}|shadow`;
    Object.defineProperty(t, 'defaultAttributeValues', { get: () => m.defaultAttributeValues });
    t.name = `${m.name || m.type} (shadow)`;
    return t;
  }
  if (!moves(m) && !cutout) return null;
  const t = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  t.onBeforeCompile = (shader) => {
    m.userData.windPatch?.(shader); // the wind's move, as on the part itself (scene/wind/movers.js)
    if (cutout) addCutout(shader, cutout);
  };
  t.customProgramCacheKey = () => `shadow|${m.userData.windKey ?? ''}|${cutout ? 'cut' : ''}`;
  Object.defineProperty(t, 'defaultAttributeValues', { get: () => m.defaultAttributeValues });
  return t;
}

/**
 * The shadows of `lights` ({ sun, sky, side }: stage/lights.js). Returns { add(root),
 * redraw(name?), setMoving(on), setWind(on), update(), refresh(), stats, dispose() }:
 * add(root) makes the labelled meshes under `root` cast (again safe: each once); redraw draws
 * one light's shadows on the next frame (all with no name); update() once a frame, before
 * drawing; refresh() after the wind has patched the parts (their shadows take the move).
 */
export function createShadows(renderer, lights) {
  renderer.shadowMap.autoUpdate = true; // each light's own needsUpdate says when (below)
  for (const [name, light] of Object.entries(lights)) {
    light.shadow.autoUpdate = false;
    light.shadow.camera.layers.set(LAYER[name]);
  }
  const twins = new Map(); // material (and cut-out) -> its shadow material
  const casters = new Set();
  const moving = { sun: 0, sky: 0, side: 0 }; // moving parts each light casts for
  const stats = { casters: 0, twins: 0, moving };
  let movingOn = true;
  let windOn = true;

  function redraw(name) {
    for (const [n, light] of Object.entries(lights)) if (!name || n === name) light.shadow.needsUpdate = true;
  }
  const stopListening = onSun(lights.sun, ({ moved }) => moved && redraw('sun')); // the time of day

  function add(root) {
    const unlabelled = [];
    root?.traverse((o) => {
      if (!o.isMesh || casters.has(o)) return;
      const label = shadowLabelOf(o);
      if (!label) {
        if (o.castShadow) unlabelled.push(o);
        o.castShadow = false;
        return;
      }
      casters.add(o);
      o.castShadow = label.lights.length > 0;
      for (const l of label.lights) o.layers.enable(LAYER[l]);
      const m = o.material;
      if (Array.isArray(m)) {
        console.warn(`[shadows] several materials: three's own depth for ${o.name}`);
        return;
      }
      const key = `${m.uuid}|${label.cutout?.uuid ?? ''}`;
      if (!twins.has(key)) twins.set(key, depthTwin(m, label.cutout));
      const twin = twins.get(key);
      if (twin) o.customDepthMaterial = twin;
      if (moves(m)) for (const l of label.lights) moving[l]++;
    });
    // Something that cast by hand, with no label: it casts no more (its maker should label it).
    for (const o of unlabelled) {
      let path = '';
      for (let p = o; p; p = p.parent) path = `${p.name || p.type}/${path}`;
      console.warn(`[shadows] castShadow set by hand, no label: ${path}`);
    }
    stats.casters = casters.size;
    stats.twins = [...twins.values()].filter(Boolean).length;
    redraw();
  }

  return {
    add,
    redraw,
    /** The Graphics panel's Moving shadows: off, a light's shadows are drawn only when asked. */
    setMoving(on) {
      movingOn = on;
      redraw();
    },
    /** The wind on or off (the Look panel): still parts need no redraw each frame. */
    setWind(on) {
      if (on === windOn) return;
      windOn = on;
      redraw();
    },
    update() {
      if (!movingOn || !windOn) return;
      for (const [name, light] of Object.entries(lights)) if (moving[name]) light.shadow.needsUpdate = true;
    },
    refresh() {
      for (const t of twins.values()) if (t) t.needsUpdate = true;
      redraw();
    },
    stats,
    dispose() {
      stopListening();
      for (const t of twins.values()) t?.dispose();
    },
  };
}
