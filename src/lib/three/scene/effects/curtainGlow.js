// Curtains that glow with the sun behind them (the user, round 2 of the god rays: "it should affect
// the things around it... such as the curtains", "check guides on how light should reflect").
// Thin cloth lets light through: where the sun reaches the window side of a curtain or valance, the
// room side shines in the cloth's own colour. Strongest when you look toward the sun through it,
// the way of Barré-Brisebois and Bouchard's fast translucency (GDC 2011, as in Alan Zucconi's "Fast
// Subsurface Scattering"): pow(V . -(L + N d), power), plus an even share for the light that just
// soaks through. Light that comes through dyed cloth is dyed twice over (it crosses the dye, not
// just bounces off it), so the glow takes the cloth's colour squared: the patches burn in their own
// colours, like stained glass, and the cream ground goes warm white. "The sun reaches it" is the sun's own shadow map (post/sunRays.js SUN_LIT_GLSL),
// tested on the billowing cloth when shadows move, or at rest for a fixed shadow map.
// Sample a few centimetres toward the sun so the cloth does not shade
// itself. So the glow sits only where the beams hit: by the window openings, and not in the shade
// of the wall or of a fold in front. Added to the material's own light (emissive), past its toon
// steps. The Look panel's "Curtain glow" slider sets it (0: none). Every number is a design choice.

import * as THREE from 'three';
import { chainCompile } from '../shared/shaderPatch.js';
import { SUN_LIT_GLSL, sunShadowUniforms } from '../post/sunRays.js';
import { onSun } from '../settings/timeOfDay.js';

export const CURTAIN_GLOW = {
  strength: 1.1, // the light let through, times the sun's (at the slider's middle)
  soak: 0.3, // the share that comes through whichever way you look
  power: 3, // how tightly the bright part follows the line to the sun
  bend: 0.25, // how much the cloth's facing bends that line (the d above)
  lift: 0.05, // m toward the sun the shadow is tested from
  dye: 1.5, // the cloth's colour squared, times this (the cream ground comes out about its own brightness)
};

/**
 * Patches the materials `materials` (the sheer curtains' and the valances') to glow where the
 * directional light `sun` shines on their far side. Returns { setAmount(a) (0..1, 0.5 the designed
 * look), update() (hands the shader the sun's shadow map once it exists), stats }.
 */
export function applyCurtainGlow({ materials, sun, shadows, amount = 0.5 }) {
  const shadow = sunShadowUniforms(sun);
  const G = CURTAIN_GLOW;
  const toSun = sun.userData.toSun ?? sun.position.clone().sub(sun.target.position).normalize(); // follows the sun (timeOfDay.js)
  const uniforms = {
    ...shadow.uniforms,
    glowMoving: { value: shadows.moving },
    glowSun: { value: toSun },
    glowColour: { value: new THREE.Color() },
    glowShape: { value: new THREE.Vector4(G.soak, G.power, G.bend, G.lift) },
    glowDye: { value: G.dye },
  };
  const list = materials.filter(Boolean);
  for (const m of list) {
    chainCompile(m, 'curtain-glow', (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGlowRest;\nvarying vec3 vGlowAt;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
  {
    vec4 rest = vec4(position, 1.0);
    vec4 now = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      rest = instanceMatrix * rest;
      now = instanceMatrix * now;
    #endif
    vGlowRest = (modelMatrix * rest).xyz;
    vGlowAt = (modelMatrix * now).xyz;
  }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vGlowRest;
varying vec3 vGlowAt;
uniform bool glowMoving;
uniform vec3 glowSun;
uniform vec3 glowColour;
uniform vec4 glowShape; // soak, power, bend, lift
uniform float glowDye;
${SUN_LIT_GLSL}`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  {
    vec3 at = glowMoving ? vGlowAt : vGlowRest;
    float lit = sunLit(at + glowSun * glowShape.w);
    if (lit > 0.0) {
      vec3 n = inverseTransformDirection(normal, viewMatrix); // faces the eye (two-sided cloth)
      vec3 v = normalize(cameraPosition - vGlowAt);
      float through = pow(clamp(dot(v, -normalize(glowSun + n * glowShape.z)), 0.0, 1.0), glowShape.y);
      totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * glowDye * glowColour * lit * (glowShape.x + (1.0 - glowShape.x) * through);
    }
  }`,
        );
    });
  }
  const apply = () => uniforms.glowColour.value.copy(sun.color).multiplyScalar(sun.intensity * G.strength * amount * 2);
  function setAmount(a) {
    amount = THREE.MathUtils.clamp(a, 0, 1);
    apply();
  }
  setAmount(amount);
  const stopListening = onSun(sun, apply); // the sun's colour and strength (the hour, a cloud)
  return {
    setAmount,
    update() {
      uniforms.glowMoving.value = shadows.moving;
      shadow.update();
    },
    stats: { materials: list.length },
    dispose: stopListening,
  };
}
