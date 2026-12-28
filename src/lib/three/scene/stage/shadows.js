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
// Those frames draw only the moving parts: the still ones (the room, the shell) are drawn once into
// a kept copy of the light's depth (stillCache), which one full-screen draw puts back each frame
// (the user, 2026-12-16: "draws need to go under 150"; the still shadows' ~20 draws, every frame).
// Only depth is kept: the colour picture three makes with each is taken off (colourRemover).

import * as THREE from 'three';
import { shadowLabelOf } from '../../shadowLabel.js';
import { windLabelOf } from '../../windLabel.js';
import { SUN_SHADOW_LAYER, FURNITURE_LAYER, SIDE_LAYER } from '../shared/layers.js';
import { onSun } from '../settings/timeOfDay.js';
import { FULL_SCREEN_VERTEX } from '../post/fullScreen.js';

/**
 * Returns a function that takes the colour picture off a render target drawn for its depth alone, and frees it: 4 bytes
 * a texel, as much as the depth. three always makes one, so it goes once the target has been drawn into, and again
 * whenever three makes the target anew (another size).
 */
function colourRemover(renderer) {
  const without = new WeakMap(); // target -> the frame buffer its colour was taken off
  return (target) => {
    const { properties } = renderer; // what three made on the graphics card for each of its objects
    const buffer = properties.get(target).__webglFramebuffer;
    if (!buffer || without.get(target) === buffer) return;
    without.set(target, buffer);
    const was = [renderer.getRenderTarget(), renderer.getActiveCubeFace(), renderer.getActiveMipmapLevel()];
    renderer.setRenderTarget(target);
    const gl = renderer.getContext();
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    gl.drawBuffers([gl.NONE]);
    gl.deleteTexture(properties.get(target.texture).__webglTexture);
    renderer.setRenderTarget(...was);
  };
}

/** The layer each light's shadow camera sees: the casters labelled for it are put on it. */
const LAYER = { sun: SUN_SHADOW_LAYER, sky: FURNITURE_LAYER, side: SIDE_LAYER };

// Writes the kept depth of the still casters back: a full-screen triangle pair at the kept depth, in
// the shadow camera's whole view (each light draws one viewport). The depth test keeps the nearer
// of it and the moving parts drawn with it, in any order.
const STILL_FRAGMENT = /* glsl */ `
  uniform highp sampler2D still;
  varying vec2 vUv;
  void main() { gl_FragDepth = texture2D(still, vUv).r; }`;

/**
 * A light's kept still shadows: `target` (the depth of the still casters alone, the size and type of
 * the light's own map) and `quad` (the mesh that writes it back, cast only for that light).
 */
function stillCache(light, layer) {
  const map = light.shadow.map;
  const target = new THREE.WebGLRenderTarget(map.width, map.height, { depthBuffer: true });
  target.depthTexture = new THREE.DepthTexture(map.width, map.height, map.depthTexture.type);
  target.depthTexture.format = map.depthTexture.format;
  target.depthTexture.minFilter = target.depthTexture.magFilter = THREE.NearestFilter;
  const material = new THREE.ShaderMaterial({
    uniforms: { still: { value: target.depthTexture } },
    vertexShader: FULL_SCREEN_VERTEX,
    fragmentShader: STILL_FRAGMENT,
    colorWrite: false,
    // a program of its own per light: two lights' quads sharing one kept the first's texture in the
    // shadow pass (measured: the sun's and the sky's together lost the room's shadows)
    defines: { STILL_LAYER: layer },
    // Both sides, fixed: the quad is its own depth material, and three's shadow step sets that
    // material's side from the mesh's (its shadowSide, else the side flipped). Left to flip, it went
    // Front, Back, Front... a frame each, and on the Back frames the quad was culled: the room's
    // still shadows were lost every other frame (the user, 2026-12-16: "the light is flickering").
    side: THREE.DoubleSide,
    shadowSide: THREE.DoubleSide,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.name = `${light.name || light.type} still shadows`;
  quad.customDepthMaterial = material;
  quad.castShadow = true;
  quad.frustumCulled = false;
  quad.visible = false; // only while the moving parts are drawn (update)
  quad.layers.set(layer);
  return {
    target,
    quad,
    fits: () =>
      light.shadow.map && light.shadow.map.width === target.width && light.shadow.map.height === target.height,
    dispose() {
      quad.removeFromParent();
      quad.geometry.dispose();
      material.dispose();
      target.depthTexture.dispose();
      target.dispose();
    },
  };
}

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
    .replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>\n  if ( texture2D( shadowCut, vShadowUv ).a < 0.5 ) discard;`,
    );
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
 * drawing; refresh() after the wind has patched the parts
 * (their shadows take the move).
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
  let keepStill = true; // setKeepStill
  const caches = {}; // light name -> its stillCache, made on its first moving frame
  const stale = new Set(); // the lights whose still casters are drawn again on their next moving frame

  function redraw(name) {
    for (const [n, light] of Object.entries(lights)) {
      if (name && n !== name) continue;
      light.shadow.needsUpdate = true;
      stale.add(n);
    }
  }
  // The meshes that cast for a light now (the plants are joined after add: vegetation/joinMeshes.js), moving or still.
  const castersOf = (scene, name) => {
    const still = [],
      moved = [];
    scene.traverse((o) => {
      if (!o.isMesh || !o.castShadow || !o.visible || !o.layers.isEnabled(LAYER[name]) || o === caches[name]?.quad)
        return;
      (!Array.isArray(o.material) && moves(o.material) ? moved : still).push(o);
    });
    return { still, moved };
  };
  // three's own shadow step (WebGLShadowMap.render), run from inside a render (it needs the render's
  // state): the lights planned by update() are drawn here first, the rest as three would.
  const shadowMap = renderer.shadowMap;
  const ownRender = shadowMap.render;
  const removeColour = colourRemover(renderer);
  const baseRender = (list, scene, camera) => {
    ownRender.call(shadowMap, list, scene, camera);
    for (const { shadow } of list) if (shadow?.map) removeColour(shadow.map);
  };
  const planned = new Set(); // the lights whose moving parts this frame draws (update)
  shadowMap.render = (list, scene, camera) => {
    if (planned.size && shadowMap.enabled && shadowMap.autoUpdate) {
      for (const name of planned) if (list.includes(lights[name])) drawMoving(scene, camera, name);
      planned.clear();
    }
    baseRender(list, scene, camera);
  };
  // Draws a light's shadow map now with the meshes `off` casting nothing meanwhile.
  const drawOnly = (scene, camera, name, off) => {
    for (const o of off) o.castShadow = false;
    lights[name].shadow.needsUpdate = true;
    baseRender([lights[name]], scene, camera);
    for (const o of off) o.castShadow = true;
  };
  // A moving frame: the still casters from the kept depth (drawn again into it first when they
  // changed), then the moving ones over it.
  function drawMoving(scene, camera, name) {
    const light = lights[name];
    if (!light.shadow.map) return void (light.shadow.needsUpdate = true); // its first: three makes the map
    if (!caches[name]?.fits()) {
      caches[name]?.dispose();
      caches[name] = stillCache(light, LAYER[name]);
      scene.add(caches[name].quad);
      stale.add(name);
    }
    const cache = caches[name];
    const { still, moved } = castersOf(scene, name);
    // The still casters as they stand (which, where): a part shown, hidden or moved by the view
    // (a shot hides walls) draws the kept depth again, as a redraw would;
    // and the light's own view of them (its shadow camera, set as three sets it).
    light.shadow.updateMatrices(light, camera);
    let key = still.length;
    for (const v of [
      ...light.shadow.camera.matrixWorldInverse.elements,
      ...light.shadow.camera.projectionMatrix.elements,
    ])
      key = (Math.imul(key, 31) + Math.round(v * 1e4)) | 0;
    for (const o of still) {
      const e = o.matrixWorld.elements;
      key = (Math.imul(key, 31) + o.id) | 0;
      key = (Math.imul(key, 31) + Math.round((e[12] + e[13] * 3 + e[14] * 7 + e[0] + e[5] + e[10]) * 1000)) | 0;
    }
    if (key !== cache.key) {
      cache.key = key;
      stale.add(name);
    }
    if (stale.has(name)) {
      stale.delete(name);
      // The still casters alone, drawn straight into the kept target (three draws a light's shadows
      // into its shadow.map): no copy between depth buffers, which the GL can clip or mask.
      const map = light.shadow.map;
      light.shadow.map = cache.target;
      drawOnly(scene, camera, name, moved);
      light.shadow.map = map;
    }
    cache.quad.visible = true;
    drawOnly(scene, camera, name, still);
    cache.quad.visible = false;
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
    get moving() {
      return movingOn && windOn;
    },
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
    /** The still casters' kept depth on (the default) or off (every caster drawn each moving frame, as before: to compare). */
    setKeepStill(on) {
      keepStill = !!on;
      redraw();
    },
    update() {
      if (!movingOn || !windOn) return;
      for (const [name, light] of Object.entries(lights)) {
        if (!moving[name]) continue;
        if (!keepStill || light.isPointLight || !light.castShadow) light.shadow.needsUpdate = true;
        else planned.add(name); // drawn in the frame's first render (shadowMap.render above)
      }
    },
    refresh() {
      for (const t of twins.values()) if (t) t.needsUpdate = true;
      redraw();
    },
    stats,
    dispose() {
      stopListening();
      shadowMap.render = ownRender;
      for (const c of Object.values(caches)) c.dispose();
      for (const t of twins.values()) t?.dispose();
    },
  };
}
