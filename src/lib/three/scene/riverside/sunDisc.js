// The sun itself, now that it sinks into the window view early and late (timeOfDay.js): a white
// disc (the real one is half a degree; drawn larger, as painters do) in a soft glow, over the sky
// dome and under takram's clouds (post/takramClouds.js: a cloud in front hides it), seen in the
// river's mirror too. Every number is a design choice.

import * as THREE from 'three';
import { NO_INK_LAYER, MIRROR_LAYER } from '../shared/layers.js';

// distance: m; disc, glow: degrees (radius); core, halo: its brightness and the glow's, times the sky's.
export const SUN_DISC = { distance: 1200, disc: 1.3, glow: 10, core: 40, halo: 3 };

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
    varying vec2 vUv;
    void main() {
      float r = length(vUv);
      if (r > 1.0) discard;
      float d = 1.0 - smoothstep(shape.x * 0.8, shape.x, r);
      float g = exp(-r * r * 9.0) * (1.0 - r * r) + 0.35 * exp(-r * 24.0);
      gl_FragColor = vec4(colour * (d * shape.y + g * shape.z), 1.0);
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
    uniforms: { colour: { value: colour }, shape: { value: new THREE.Vector3(S.disc / S.glow, S.core, S.halo) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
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
