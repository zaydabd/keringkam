// Sun patches that light the room around them (the user, round 2 of the god rays: "it should
// affect the things around it", "check guides on how light should reflect"). The patches of sun on
// the floor throw warm light back up: onto the undersides of the chairs and table, the lower walls,
// the curtains' hems, the ceiling. The idea of reflective shadow maps (Dachsbacher and Stamminger
// 2005: what the sun lights is itself a light), cut down to the one surface that matters here, the
// floor, which never moves:
//   1. a map of the floor seen from above, 1 where the sun reaches it (the sun's own shadow map,
//      post/sunRays.js SUN_LIT_GLSL), drawn each frame (a 256 x 256 quad; cheap), with mipmaps;
//   2. each point in the room reads that map below it, blurred over about its height (a mip level):
//      from height h a surface facing down sees the floor out to about h around it, so a small
//      patch lights what is close above it and fades into the room's average further up, with no
//      falloff to tune. Shifted the way the surface faces, so a wall lights from the patch in
//      front of it; times how much it faces down (up-facing tops get none from the floor).
// Added to each material's own light (emissive), in the floor's warm colour times the surface's.
// The Look panel's "Bounce" slider sets it (0: none). Every number is a design choice.

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { chainCompile } from '../shared/shaderPatch.js';
import { SUN_LIT_GLSL, sunShadowUniforms } from '../post/sunRays.js';
import { PLAN } from '../world/plan.js';
import { onSun } from '../settings/timeOfDay.js';

export const SUN_BOUNCE = {
  size: 256, // the floor map, texels a side
  strength: 0.8, // the light thrown back, times the sun's (at the slider's middle)
  colour: '#e9a466', // the floor's warm wood: what the bounced light is dyed
  reach: 1.2, // the blur's radius, times the height above the floor
  shift: 0.8, // how far the read moves the way the surface faces, times the height
  low: 0.04, // m: the least height read (the floor's own boards get none: they face up)
};

const MAP = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    precision highp sampler2DShadow;
    uniform vec4 room; // x0, z0, width, depth
    varying vec2 vUv;
    ${SUN_LIT_GLSL}
    void main() {
      gl_FragColor = vec4(vec3(sunLit(vec3(room.x + vUv.x * room.z, 0.02, room.y + vUv.y * room.w))), 1.0);
    }`,
};

/**
 * Bounce light from the sun patches on the floor of PLAN.room, lit by the directional light `sun`.
 * add(root) patches the lit materials under `root` (again safe: each once). Returns { add,
 * setAmount(a) (0..1, 0.5 the designed look), update() (draws the floor map; call before the
 * frame), stats, dispose() }.
 */
export function createSunBounce({ renderer, sun, amount = 0.5 }) {
  const B = SUN_BOUNCE;
  const R = PLAN.room;
  const room = new THREE.Vector4(R.x0, R.z0, R.x1 - R.x0, R.z1 - R.z0);
  const shadow = sunShadowUniforms(sun);
  const target = new THREE.WebGLRenderTarget(B.size, B.size, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  target.texture.name = 'sun patches';
  const material = new THREE.ShaderMaterial({
    ...MAP,
    uniforms: { ...shadow.uniforms, room: { value: room } },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(material);
  const texel = Math.max(room.z, room.w) / B.size; // m, the larger side
  const uniforms = {
    bounceMap: { value: target.texture },
    bounceRoom: { value: new THREE.Vector4(R.x0, R.z0, 1 / room.z, 1 / room.w) },
    bounceTop: { value: R.top },
    bounceColour: { value: new THREE.Color() },
    bounceShape: { value: new THREE.Vector4(B.reach / texel, B.shift, B.low, 0) },
  };
  const seen = new WeakSet();
  const stats = { materials: 0 };

  const patch = (m) => {
    if (
      seen.has(m) ||
      !(m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial)
    )
      return;
    seen.add(m);
    stats.materials++;
    chainCompile(m, 'sun-bounce', (shader) => {
      if (!shader.fragmentShader.includes('#include <emissivemap_fragment>')) return;
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBounceAt;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
  {
    vec4 at = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      at = instanceMatrix * at;
    #endif
    vBounceAt = (modelMatrix * at).xyz;
  }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vBounceAt;
uniform sampler2D bounceMap;
uniform vec4 bounceRoom; // x0, z0, 1 / width, 1 / depth
uniform float bounceTop;
uniform vec3 bounceColour;
uniform vec4 bounceShape; // reach in texels a metre of height, shift, least height`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  {
    vec2 at = (vBounceAt.xz - bounceRoom.xy) * bounceRoom.zw;
    if (vBounceAt.y > -0.02 && vBounceAt.y < bounceTop + 0.05 && at.x >= 0.0 && at.x <= 1.0 && at.y >= 0.0 && at.y <= 1.0) {
      vec3 n = inverseTransformDirection(normal, viewMatrix);
      float h = max(vBounceAt.y, bounceShape.z);
      vec2 uv = clamp((vBounceAt.xz + n.xz * h * bounceShape.y - bounceRoom.xy) * bounceRoom.zw, 0.0, 1.0);
      float lit = textureLod(bounceMap, uv, log2(h * bounceShape.x)).r;
      float down = clamp(0.5 - 0.5 * n.y, 0.0, 1.0); // 1 facing the floor, 0.5 a wall, 0 a top
      totalEmissiveRadiance += diffuseColor.rgb * bounceColour * lit * down;
    }
  }`,
        );
    });
  };

  function add(root) {
    root?.traverse((o) => {
      if (o.isMesh) for (const m of [o.material].flat()) if (m) patch(m);
    });
  }
  const apply = () =>
    uniforms.bounceColour.value
      .set(B.colour)
      .multiply(sun.color)
      .multiplyScalar(sun.intensity * B.strength * amount * 2);
  function setAmount(a) {
    amount = THREE.MathUtils.clamp(a, 0, 1);
    apply();
  }
  setAmount(amount);
  const stopListening = onSun(sun, apply); // the sun's colour and strength (the hour, a cloud)
  return {
    add,
    setAmount,
    update() {
      if (!shadow.update()) return;
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      quad.render(renderer);
      renderer.setRenderTarget(previous);
    },
    stats,
    dispose() {
      stopListening();
      target.dispose();
      material.dispose();
      quad.dispose();
    },
  };
}
