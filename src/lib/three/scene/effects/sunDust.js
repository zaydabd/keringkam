// Dust in the sun rays (the user, 2026-12-05: the beams "should also catch the shadows and
// particles from the wind"): specks of dust float in the room's air by the back windows and show
// only where they cross a beam (the sun's shadow map, post/sunRays.js sunLit), as tiny warm glints.
// The wind stirs them: they drift the way the wind blows, faster in a push, and swirl a little more.
// As in Cortiz's God Rays (DustMotes): many specks everywhere in the air, lit only in the light.
// Every number is a design choice.

import * as THREE from 'three';
import { PLAN } from '../world/plan.js';
import { NO_INK_LAYER, coverInk } from '../shared/layers.js';
import { SUN_LIT_GLSL, sunShadowUniforms, SUN_RAYS } from '../post/sunRays.js';
import { sunTint, onSun } from '../settings/timeOfDay.js';

export const SUN_DUST = {
  count: 1500,
  depth: 3.2, // m into the room from the window wall that the specks fill (the beams' reach)
  size: [0.005, 0.011], // m across
  float: 0.025, // m/s each one wanders in still air
  wind: 0.22, // m/s they drift at a full push (the room's air, behind the walls)
  swirl: [0.02, 0.06], // m/s of swirl, calm .. a full push
  glow: 9, // their light, times the beams' near white at the same slider (specks in the sun glint white)
  edge: 0.25, // m: they fade out this near the edges of their box (they wrap round)
};
const D = SUN_DUST;

/**
 * The dust: `sun` the room's sun, `wind` applyWind's result (or null: still air), `amount` the
 * Sun rays slider (0..1). Returns { group, update(t, dt), setAmount(a), setView(heightPx, fov), dispose() }.
 */
export function createSunDust({ sun, wind = null, amount = 0.5 }) {
  const R = PLAN.room;
  const min = new THREE.Vector3(R.x0 + 0.05, 0.05, R.z0 + 0.05);
  const size = new THREE.Vector3(R.x1 - R.x0 - 0.1, R.top - 0.1, D.depth);
  const shadow = sunShadowUniforms(sun);
  const n = D.count;
  const start = new Float32Array(n * 3);
  const seed = new Float32Array(n * 4); // xyz: wander phases, w: size
  for (let i = 0; i < n; i++) {
    start[i * 3] = Math.random() * size.x;
    start[i * 3 + 1] = Math.random() * size.y;
    start[i * 3 + 2] = Math.random() * size.z;
    seed.set(
      [
        Math.random() * 6.3,
        Math.random() * 6.3,
        Math.random() * 6.3,
        THREE.MathUtils.lerp(D.size[0], D.size[1], Math.random() ** 2),
      ],
      i * 4,
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(start, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const colour = new THREE.Color();
  const uniforms = {
    ...shadow.uniforms,
    boxMin: { value: min },
    boxSize: { value: size },
    drift: { value: new THREE.Vector3() }, // m the air has carried them so far (wraps)
    time: { value: 0 },
    swirl: { value: D.swirl[0] },
    edge: { value: D.edge },
    colour: { value: colour },
    pxPerMetre: { value: 800 }, // drawing-buffer pixels a metre at 1 m (setView)
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      precision highp sampler2DShadow;
      attribute vec4 seed;
      uniform vec3 boxMin;
      uniform vec3 boxSize;
      uniform vec3 drift;
      uniform float time;
      uniform float swirl;
      uniform float edge;
      uniform float pxPerMetre;
      varying float vLight;
      ${SUN_LIT_GLSL}
      void main() {
        // Each speck wanders on its own slow loops, and the air carries them all (drift); they
        // wrap round inside the box by the windows.
        vec3 wander = vec3(sin(time * 0.31 + seed.x), sin(time * 0.23 + seed.y) * 0.6, sin(time * 0.27 + seed.z)) * ${D.float.toFixed(3)} * 8.0;
        wander += vec3(sin(time * 1.3 + seed.y * 3.0), cos(time * 1.1 + seed.z * 2.0), sin(time * 1.7 + seed.x * 2.0)) * swirl;
        vec3 local = mod(position + drift + wander, boxSize);
        vec3 p = boxMin + local;
        vec3 toEdge = min(local, boxSize - local);
        float fade = smoothstep(0.0, edge, min(min(toEdge.x, toEdge.y), toEdge.z));
        vLight = sunLit(p) * fade;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = vLight > 0.0 ? max(1.0, seed.w * pxPerMetre / -mv.z) : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 colour;
      varying float vLight;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float a = smoothstep(0.5, 0.15, length(c)) * vLight;
        if (a < 0.01) discard;
        gl_FragColor = vec4(colour * a, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'sun dust';
  points.frustumCulled = false;
  points.layers.set(NO_INK_LAYER);
  coverInk(points); // its light lies over the ink too (toon.js)
  points.userData.noAO = true;
  const way = new THREE.Vector3();

  function setAmount(a) {
    amount = THREE.MathUtils.clamp(a, 0, 1);
    colour
      .set(SUN_RAYS.white)
      .multiply(sunTint(sun))
      .multiplyScalar(sun.intensity * SUN_RAYS.strength * D.glow * amount * 2);
    points.visible = amount > 0;
  }
  setAmount(amount);
  const stopListening = onSun(sun, () => setAmount(amount)); // the sun's colour and strength (the hour, a cloud)
  return {
    group: points,
    setAmount,
    /** The view's height in drawing-buffer pixels and its vertical field of view (degrees). */
    setView(heightPx, fov) {
      uniforms.pxPerMetre.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    },
    update(t, dt) {
      shadow.update();
      uniforms.time.value = t;
      if (!dt || !wind) return;
      const w = THREE.MathUtils.clamp(wind.strengthAt(wind.window.x, wind.window.z), 0, 1);
      const v = wind.way();
      way.set(v.x, 0, v.y).normalize();
      uniforms.drift.value.addScaledVector(way, D.wind * w * Math.min(dt, 0.1));
      uniforms.swirl.value = THREE.MathUtils.lerp(D.swirl[0], D.swirl[1], w);
    },
    dispose() {
      stopListening();
      geometry.dispose();
      material.dispose();
    },
  };
}
