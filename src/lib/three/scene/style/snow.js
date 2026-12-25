// The snow that has settled outside (the user, 2026-12-25: "lets add snow overhaul"), the Look panel's
// Snow switch: everything outside turned up to the sky goes white, its sides and undersides keep their
// own colour. No models of its own: like the in-between tones (tones.js) it is a patch on the outside's
// materials, once, after the scene is made. The switch is one uniform, so it changes at once and needs
// no other shaders. The river, the sky and the hanging flags take none; in the room it lies only at the
// open windows (house/windowSnow.js).
//
//   plants   the leaf cards, bark and grass blades (cel ShaderMaterials with a view-space `vNormal`):
//            snow in two flat tones, lit and shaded, stepped where the plant's own ramp steps
//   solids   the ground, walls, stairs, bridge, roofs (three's lit materials): their colour becomes
//            snow before they are lit, so the light and the painted shadows fall on it as before
//
// The falling snow is effects/snowfall.js. Every number is a design choice, tuned in the window view.

import * as THREE from 'three';
import { chainCompile } from '../shared/shaderPatch.js';
import { OUTSIDE } from '../settings/exposure.js';

export const SNOW = {
  // plants: the snow in the sun and in the shade (a clear blue shade, or white crowns lose their shape)
  light: '#eef3fb',
  shade: '#b4c6e6',
  lit: [0.3, 0.42], // the plant's shade (0..1) over which the snow goes from the second to the first
  solid: [1.22, 1.27, 1.36], // solids (linear): times the outside's key, as their own paint is
  // how far up a face looks (normal·up) before snow lies on it: from none .. to full
  leaf: [0, 0.3], // the trees' crowns
  card: [0.52, 0.6], // the flower bush under the window and the vines: close by, so caps on some leaves, not a sheet
  each: 0.3, // how much one close leaf differs from the next in that
  bark: [0.35, 0.55],
  grass: [0.3, 0.5],
  face: [0.3, 0.46],
  bract: 0.2, // the flowers' faces must look up this much more: their pink shows through
  ragged: 0.22, // how uneven the snow's edge is on solids, and
  patch: 0.7, // m: the size of its unevenness
};

const f = (v) => v.toFixed(3);
const range = ([from, to]) => `${f(from)}, ${f(to)}`;
/** Never snowed on: hanging cloth, moving water and what has no surface. */
const BARE = /^(water|sky|sun disc|flag|bridge-flags|bridge-cables|bridge-splashes|bush core)$/;

const UP = /* glsl */ `
uniform float snowOn;
float snowUp(vec3 n) { return dot(normalize(n), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); }`;

/** A plant's cel material. */
function snowPlant(m, uniforms) {
  const fs = m.fragmentShader;
  if (!/varying vec3 vNormal;/.test(fs) || !fs.includes('#include <colorspace_fragment>')) return false;
  const lit = /float shade = /.test(fs) ? 'shade' : /float band = /.test(fs) ? '(band - 0.5) * 2.0' : null;
  if (!lit) return false;
  const close = fs.includes('bractRamp') || m.vertexShader.includes('instanceAo');
  const kind = fs.includes('cellAlong') ? 'bark' : close ? 'card' : fs.includes('sampler2D map') ? 'leaf' : 'grass';
  // each close leaf its own: from the tint its maker gave it; the flowers less
  const tint = fs.includes('vTint') ? 'vTint' : 'vPaint';
  let own = close ? ` + ${f(SNOW.each)} * sin(dot(${tint}, vec3(97.0, 61.0, 83.0)))` : '';
  if (fs.includes('bractRamp')) own += ` - ${f(SNOW.bract)} * step(1.0, mod(vKind + 0.5, 2.0))`;
  const marks = fs.includes('tex.r') ? ' * mix(1.0, tex.r, 0.6)' : ''; // the leaf's brush marks show in its snow
  chainCompile(m, 'snow', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${UP}\nuniform vec3 snowLight, snowShade;\nvoid main() {`)
      .replace(
        '#include <colorspace_fragment>',
        /* glsl */ `gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(snowShade, snowLight, smoothstep(${range(SNOW.lit)}, ${lit}))${marks},
          snowOn * smoothstep(${range(SNOW[kind])}, snowUp(vNormal)${own}));
        #include <colorspace_fragment>`,
      );
  });
  return true;
}

/** One of three's lit materials. */
function snowSolid(m, uniforms) {
  if (!(m.isMeshToonMaterial || m.isMeshStandardMaterial)) return false;
  chainCompile(m, 'snow', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnowP;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
  {
    vec4 snowP = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
    snowP = instanceMatrix * snowP;
    #endif
    vSnowP = (modelMatrix * snowP).xyz;
  }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
${UP}
uniform vec3 snowSolid;
varying vec3 vSnowP;
float snowRag(vec3 p) { // soft lumps, about -1..1
  p *= 6.283 / ${f(SNOW.patch)};
  return (sin(p.x + 1.7 * sin(p.z * 0.61)) + sin(p.z * 1.13 + 1.3 * sin(p.x * 0.47 + p.y)) + sin(p.y * 0.9 + p.x * 0.37)) / 3.0;
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
  diffuseColor.rgb = mix(diffuseColor.rgb, snowSolid,
    snowOn * smoothstep(${range(SNOW.face)}, snowUp(normal) + ${f(SNOW.ragged)} * snowRag(vSnowP) * (1.0 - smoothstep(0.8, 0.95, snowUp(normal)))));`,
      );
  });
  return true;
}

/**
 * Snow on what stands outside: `roots` the outside's groups, `materials` more of its solids (the ground
 * round the house). Returns { stats, set(on) }: set switches it at once.
 */
export function applySnow({ roots, materials = [], on }) {
  const uniforms = {
    snowOn: { value: on ? 1 : 0 },
    snowLight: { value: new THREE.Color(SNOW.light) },
    snowShade: { value: new THREE.Color(SNOW.shade) },
    snowSolid: { value: new THREE.Color(...SNOW.solid).multiplyScalar(OUTSIDE) },
  };
  const stats = { plants: 0, solids: 0 };
  const seen = new Set();
  const cover = (m) => {
    if (!m || seen.has(m)) return;
    seen.add(m);
    if (!m.isShaderMaterial) stats.solids += snowSolid(m, uniforms) ? 1 : 0;
    else if (snowPlant(m, uniforms)) {
      stats.plants++;
      if (m.userData.edge) cover(m.userData.edge); // the leaf cards' soft rims
    }
  };
  materials.forEach(cover);
  for (const root of roots)
    root?.traverse((o) => {
      if (o.isMesh && !BARE.test(o.name)) [o.material].flat().forEach(cover);
    });
  return {
    stats,
    set: (v) => (uniforms.snowOn.value = v ? 1 : 0),
  };
}
