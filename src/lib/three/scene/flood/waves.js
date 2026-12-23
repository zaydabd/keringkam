// The flood's small waves, worked out once a frame into a tile that repeats (every FLOOD.tile m):
// their height and slope, and the light they throw below them. The light is traced, not painted: a
// fine net of rays goes in through the waves, each bent by the slope where it enters, and where the
// net bunches up on the bed the light is as much brighter as its squares have shrunk. Red, green and
// blue bend a little differently, which gives the bright lines their coloured edges.

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { mulberry32 } from '../../../utils/rng.js';
import { FLOOD } from './settings.js';

const COUNT = 22;
const SLOPE = 0.045; // each wave's steepness; together about 0.15
const DEPTH = 1.25; // m under the waves that the light is caught at
const NET = 176; // rays a side
const EDGE = 0.18; // of the tile: rays from beyond its edges that land inside

/** Returns { waves (texture: height, slope x, slope z), caustics (texture: rgb), update(renderer, t), dispose() }. */
export function createWaves() {
  const L = FLOOD.tile;
  const rand = mulberry32(41);
  const waves = [];
  while (waves.length < COUNT) {
    // Whole waves across the tile, so it repeats; most of them a few to the tile.
    const a = rand() * Math.PI * 2,
      n = 1.2 + 7.5 * rand() ** 1.5;
    const [x, z] = [Math.round(Math.cos(a) * n), Math.round(Math.sin(a) * n)];
    if (!x && !z) continue;
    const kx = (2 * Math.PI * x) / L,
      kz = (2 * Math.PI * z) / L;
    const k = Math.hypot(kx, kz);
    waves.push(new THREE.Vector4(kx, kz, SLOPE / k, Math.sqrt(9.81 * k) * 0.42)); // slowed: water in a dream
  }
  const make = (size) =>
    new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
  const heights = make(256);
  const caustics = make(512);
  const time = { value: 0 };
  const waveMaterial = new THREE.ShaderMaterial({
    uniforms: { waves: { value: waves }, time },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec4 waves[${COUNT}];
      uniform float time;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * ${L.toFixed(3)};
        vec3 sum = vec3(0.0);
        for (int i = 0; i < ${COUNT}; i++) {
          vec4 w = waves[i];
          float a = dot(w.xy, p) - w.w * time + float(i) * 2.4;
          sum += vec3(w.z * sin(a), w.xy * w.z * cos(a));
        }
        gl_FragColor = vec4(sum, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(waveMaterial);

  const net = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1 + 2 * EDGE, 1 + 2 * EDGE, NET, NET);
  net.index = plane.index;
  net.setAttribute('position', plane.attributes.position);
  net.instanceCount = 3; // red, green, blue
  const lightMaterial = new THREE.ShaderMaterial({
    uniforms: { tile: { value: heights.texture } },
    vertexShader: /* glsl */ `
      uniform sampler2D tile;
      varying vec2 vFrom;
      varying vec2 vTo;
      flat varying vec3 vOf;
      void main() {
        vec2 at = position.xy + 0.5;
        vec2 slope = textureLod(tile, at, 0.0).yz;
        float c = float(gl_InstanceID);
        vOf = vec3(equal(ivec3(gl_InstanceID), ivec3(0, 1, 2)));
        vFrom = at;
        vTo = at + slope * ${((0.25 * DEPTH) / L).toFixed(5)} * (0.9 + 0.1 * c);
        gl_Position = vec4(vTo * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vFrom;
      varying vec2 vTo;
      flat varying vec3 vOf;
      float area(vec2 a, vec2 b) { return abs(a.x * b.y - a.y * b.x); }
      void main() {
        float now = max(area(dFdx(vTo), dFdy(vTo)), 1e-9);
        gl_FragColor = vec4(vOf * min(area(dFdx(vFrom), dFdy(vFrom)) / now, 9.0), 1.0);
      }`,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(net, lightMaterial);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const eye = new THREE.Camera();
  const black = new THREE.Color(0, 0, 0);
  const was = new THREE.Color();
  return {
    scenes: [scene],
    materials: [waveMaterial],
    waves: heights.texture,
    caustics: caustics.texture,
    update(renderer, t) {
      time.value = t;
      const target = renderer.getRenderTarget();
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(was);
      renderer.setRenderTarget(heights);
      quad.render(renderer);
      renderer.setClearColor(black, 0);
      renderer.setRenderTarget(caustics);
      renderer.clear();
      renderer.render(scene, eye);
      renderer.setClearColor(was, alpha);
      renderer.setRenderTarget(target);
    },
    dispose() {
      heights.dispose();
      caustics.dispose();
      waveMaterial.dispose();
      lightMaterial.dispose();
      quad.dispose();
      plane.dispose();
      net.dispose();
    },
  };
}
