// The finish: the last pass over the whole picture before anti-aliasing, and the only owner of exposure,
// tone mapping and output conversion:
//   linear HDR + sun beams + glow -> x exposure -> Neutral tone map -> sRGB encode -> screen.
// The beams (sunRays.js) and the glow (bloom.js) are added here, in linear light, not in passes of their
// own: each full-screen pass costs a weak graphics card its own read and write of every pixel.
// There is no colour grade (the user, 2026-12-03: "i dont want a blanket grade on the entire screen").

import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { fullScreenMaterial } from './fullScreen.js';

/**
 * The finish pass. `beams` and `glow`: what it adds, each { glsl, uniforms } (sunRays.js `beams`, bloom.js
 * `glow`). `fabricMask`: show the fabrics' mark in white instead (debug=fabric-mask).
 */
export function createFinish({ beams, glow, fabricMask = false }) {
  const material = fullScreenMaterial(
    /* glsl */ `
    #include <tonemapping_pars_fragment>
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    ${beams.glsl}
    ${glow.glsl}
    void main() {
      vec4 scene = texture2D(tDiffuse, vUv);
      vec3 c = NeutralToneMapping(scene.rgb + sunBeams(vUv) + glow(vUv)); // multiplies by toneMappingExposure
      gl_FragColor = sRGBTransferOETF(vec4(clamp(c, 0.0, 1.0), 1.0));
      ${fabricMask ? 'gl_FragColor.rgb = vec3(1.0 - scene.a);' : ''} // the fabrics' material writes alpha 0
    }`,
    {
      tDiffuse: { value: null },
      toneMappingExposure: { value: 1 }, // the scene's exposure (settings/exposure.js); read by NeutralToneMapping
      ...beams.uniforms,
      ...glow.uniforms,
    },
    { toneMapped: false }, // the shader tone-maps itself: three.js must not add its own copy
  );
  return new ShaderPass(material);
}
