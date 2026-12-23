// Specks in the water and bubbles going up through it, drawn over the finished water
// (waterPass.js `after`) so the murk behind does not swallow them. Each point works out its own
// place in the shader: specks fill a box round the eye and wrap in it; bubbles rise from where the
// furniture lifted off, the jar and the foot of the windows.

import * as THREE from 'three';
import { mulberry32 } from '../../../utils/rng.js';
import { PLAN } from '../world/plan.js';
import { FLOOD } from './settings.js';

const SPECKS = 420;
const BUBBLES = 190;
const BOX = 4.4; // m a side

/** `uniforms`: the water pass's (waterPass.js). Returns { draw(renderer, camera, height), dispose() }. */
export function createMotes(uniforms) {
  const rand = mulberry32(12);
  const n = SPECKS + BUBBLES;
  const seed = new Float32Array(n * 4),
    from = new Float32Array(n * 3);
  const vents = [
    ...PLAN.chairs.map((c) => [c.x, 0.1, c.z]),
    ...PLAN.tables.map((t) => [(t.x0 + t.x1) / 2, 0.1, (t.z0 + t.z1) / 2]),
    ...PLAN.backWindows.map((w) => [(w.x0 + w.x1) / 2, 0.05, PLAN.room.z0 + 0.2]),
    [-3.3, 0, -2],
  ];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = rand();
    const v = vents[Math.floor(rand() * vents.length)];
    from.set([v[0] + (rand() - 0.5) * 0.25, v[1], v[2] + (rand() - 0.5) * 0.25], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(from, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  g.setAttribute(
    'bubble',
    new THREE.BufferAttribute(
      new Float32Array(n).map((_, i) => (i < SPECKS ? 0 : 1)),
      1,
    ),
  );
  const own = { height: { value: 1 }, tDepth: uniforms.tDepth, level: uniforms.level, time: uniforms.time, day: uniforms.day, lens: uniforms.lens }; // prettier-ignore
  const material = new THREE.ShaderMaterial({
    uniforms: own,
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      attribute float bubble;
      uniform float level, time, height;
      varying float vBubble, vAlpha, vFar;
      varying vec4 vClip;
      void main() {
        vec3 p;
        float size;
        if (bubble > 0.5) {
          // A string of them from each place, wobbling, growing a little as they rise.
          float life = 3.2 + 2.0 * seed.y;
          float k = fract(time / life + seed.x);
          float turn = time * (3.0 + 2.0 * seed.z) + seed.w * 6.28;
          p = position + vec3(0.035 * sin(turn), k * ${(FLOOD.way.at(-1)[1] + 0.1).toFixed(2)}, 0.035 * cos(turn * 0.8)) * vec3(0.4 + k, 1.0, 0.4 + k);
          size = mix(0.004, 0.016, seed.y * seed.y) * (0.7 + 0.5 * k);
          vAlpha = smoothstep(0.0, 0.06, k) * step(p.y + size, level) * step(fract(seed.w * 7.0 + floor(time / life + seed.x) * 0.37), 0.6);
        } else {
          vec3 drift = vec3(0.05, 0.018, 0.03) * time + 0.05 * sin(time * 0.4 + seed.wxy * 6.28);
          vec3 at = seed.xyz * ${BOX.toFixed(1)} + drift;
          p = cameraPosition + mod(at - cameraPosition, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
          size = mix(0.0015, 0.004, seed.w);
          vAlpha = 0.6 * step(p.y, level - 0.01);
        }
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vClip = gl_Position;
        vFar = -mv.z;
        vBubble = bubble;
        vAlpha *= smoothstep(0.25, 0.7, vFar) * exp(-vFar * 0.16) * mix(smoothstep(${(BOX / 2).toFixed(1)}, ${(BOX / 2 - 0.7).toFixed(1)}, vFar), 1.0, bubble);
        gl_PointSize = max(size * projectionMatrix[1][1] * height / max(vFar, 0.1), 1.5);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDepth;
      uniform vec3 day;
      uniform vec2 lens;
      varying float vBubble, vAlpha, vFar;
      varying vec4 vClip;
      void main() {
        if (vAlpha <= 0.003) discard;
        float d = texture2D(tDepth, vClip.xy / vClip.w * 0.5 + 0.5).x;
        if (lens.x * lens.y / (lens.y - d * (lens.y - lens.x)) < vFar) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r = length(q);
        if (r > 1.0) discard;
        // A bubble: a bright rim, clear in the middle, a spot of window on its shoulder.
        float rim = smoothstep(0.55, 0.95, r) * smoothstep(1.0, 0.9, r);
        float spot = smoothstep(0.32, 0.1, length(q - vec2(-0.35, -0.4)));
        float a = mix(0.35 * (1.0 - r), 0.42 * rim + 0.8 * spot + 0.05, vBubble);
        gl_FragColor = vec4(day * vec3(0.5, 0.75, 0.7) * a * vAlpha, 0.0);
      }`,
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
  });
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(points);
  return {
    scene,
    draw(renderer, camera, height) {
      own.height.value = height;
      const [auto, mask] = [renderer.autoClear, camera.layers.mask];
      renderer.autoClear = false;
      camera.layers.enable(0);
      renderer.render(scene, camera);
      camera.layers.mask = mask;
      renderer.autoClear = auto;
    },
    dispose() {
      g.dispose();
      material.dispose();
    },
  };
}
