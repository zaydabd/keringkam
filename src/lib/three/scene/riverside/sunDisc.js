// The sun itself, now that it sinks into the window view early and late (timeOfDay.js): a white
// disc (the real one is half a degree; drawn larger, as painters do) in a soft glow, over the sky
// dome and under takram's clouds (post/takramClouds.js: a cloud in front hides it), seen in the
// river's mirror too. Every number is a design choice.

import * as THREE from 'three';
import { NO_INK_LAYER, MIRROR_LAYER } from '../shared/layers.js';

// distance: m; disc, glow: degrees (radius); core, halo: its brightness and the glow's, times the sky's.
// warm: the glow's tint, as a low sun's; low: the sun's height (sine) it is full under and gone
// above; cover: how much of the sky behind the glow it takes the place of (added light alone went
// white on the pale sky).
export const SUN_DISC = {
  distance: 1200,
  disc: 1.3,
  glow: 12,
  core: 40,
  halo: 1.5,
  warm: [1, 0.66, 0.3],
  low: [0.4, 0.68],
  cover: 0.6,
};

const SHADER = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv * 2.0 - 1.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 colour;
    uniform vec3 shape; // disc radius (of the glow's), core, halo
    uniform vec3 warm;
    uniform float cover;
    varying vec2 vUv;
    void main() {
      float r = length(vUv);
      if (r > 1.0) discard;
      float d = 1.0 - smoothstep(shape.x * 0.8, shape.x, r);
      float g = exp(-r * r * 6.0) * (1.0 - r * r) + 0.35 * exp(-r * 24.0);
      float past = max(r / shape.x - 1.0, 0.0); // a warm rim round the disc under a low sun, in the disc's radii
      float rim = exp(-past * past * 3.0);
      gl_FragColor = vec4(colour * (d * shape.y + warm * g * shape.z), min(max(g, rim * 1.5) * cover, 1.0));
    }`,
};

/**
 * The sun's disc toward `toSun` (world, unit; followed in update), its colour the sun light's
 * times `sky` (the sky dome's colour: its brightness). Returns { group, update(light), dispose }.
 */
export function createSunDisc({ toSun, sky }) {
  const S = SUN_DISC;
  const group = new THREE.Group();
  group.name = 'sun';
  const geometry = new THREE.PlaneGeometry(1, 1);
  const colour = new THREE.Color(1, 1, 1);
  const material = new THREE.ShaderMaterial({
    ...SHADER,
    uniforms: {
      colour: { value: colour },
      shape: { value: new THREE.Vector3(S.disc / S.glow, S.core, S.halo) },
      warm: { value: new THREE.Vector3(1, 1, 1) },
      cover: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending, // glow + sky * (1 - alpha)
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    fog: false,
  });
  const disc = new THREE.Mesh(geometry, material);
  disc.name = 'sun disc';
  disc.scale.setScalar(2 * S.distance * Math.tan(THREE.MathUtils.degToRad(S.glow)));
  disc.renderOrder = -0.95; // after the sky dome (-1)
  disc.frustumCulled = false;
  disc.layers.set(NO_INK_LAYER);
  disc.layers.enable(MIRROR_LAYER);
  group.add(disc);
  const place = () => {
    disc.position.copy(toSun).multiplyScalar(S.distance);
    disc.lookAt(0, 0, 0);
    disc.visible = toSun.y > -0.02;
    const low = 1 - THREE.MathUtils.smoothstep(toSun.y, S.low[0], S.low[1]);
    material.uniforms.warm.value.set(1, 1, 1).lerp(new THREE.Vector3(...S.warm), low);
    material.uniforms.cover.value = S.cover * low;
  };
  place();
  return {
    group,
    /** Follows the sun's way and its light's colour (`light`, a THREE.Color). */
    update(light) {
      place();
      colour.copy(light).multiply(sky);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
