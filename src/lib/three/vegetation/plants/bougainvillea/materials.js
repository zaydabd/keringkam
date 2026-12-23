// Cel materials for the bougainvillea: one shader draws leaf and bract cards, near and far
// (one draw call per level), choosing the green or the magenta 3-tone ramp per card (`kind`).
// The ramp is CEL_RAMP_GLSL from celFoliage.js; the bract ramp is the same steps on a second
// set of tones. Card normals follow tree.js: per corner from the clump centre, blended with
// the crown normal. All colours are design choices (guess); magenta is the sourced common colour.

import * as THREE from 'three';
import { CEL_RAMP_GLSL, toneUniforms } from '../../celFoliage.js';

import { labelWind } from '../../../windLabel.js';
const BRACT_RAMP_GLSL = /* glsl */ `
  uniform vec3 bract0;
  uniform vec3 bract1;
  uniform vec3 bract2;
  vec3 bractRamp(float shade) {
    float w = 0.04;
    vec3 col = mix(bract0, bract1, smoothstep(0.22 - w, 0.22 + w, shade));
    return mix(col, bract2, smoothstep(0.6 - w, 0.6 + w, shade));
  }`;

function uniforms(leafTones, bractTones) {
  const [b0, b1, b2] = bractTones.map((c) => new THREE.Color(c));
  return { ...toneUniforms(leafTones), bract0: { value: b0 }, bract1: { value: b1 }, bract2: { value: b2 } };
}

const FLOWER = 'vec3(0.96, 0.94, 0.82)';

// Unit shapes in cell coordinates (-0.5..0.5). Each returns a tone (0..1) or -1 outside.
function leafAt(u, v) {
  // Broadly ovate, widest below the middle, short point (VT: "broadly ovate to nearly round").
  const t = (v + 0.44) / 0.88;
  if (t <= 0 || t >= 1) return -1;
  const width = 0.34 * Math.sin(Math.PI * t ** 0.75) ** 0.9 * (1 - 0.35 * t ** 3);
  const d = Math.abs(u);
  if (d >= width) return -1;
  const vein = d < 0.012 && t < 0.9 ? 0.82 : 1;
  return (0.88 + 0.12 * (1 - d / Math.max(width, 1e-3))) * vein;
}

/** Three papery bracts at 120° with pale flowers in the middle (VT: 3 bracts, small white flowers). */
function bractAt(u, v) {
  const r = Math.hypot(u, v);
  if (r < 0.06) return { tone: 1, flower: true };
  const ang = Math.atan2(v, u);
  let tone = -1;
  for (let k = 0; k < 3; k++) {
    const a = ang - (Math.PI / 2 + (k * 2 * Math.PI) / 3);
    const s = (r * Math.cos(a)) / 0.46;
    const lv = r * Math.sin(a);
    if (s <= 0 || s >= 1) continue;
    const half = 0.2 * Math.sin(Math.PI * s ** 0.8) ** 0.8;
    if (Math.abs(lv) < half) tone = Math.max(tone, (0.8 + 0.2 * s) * (Math.abs(lv) < 0.01 ? 0.85 : 1));
  }
  return { tone, flower: false };
}

/** A fixed spray of small shapes in a disc, for the far cards (layout is a design choice). */
function spray(count, scale, seed) {
  let a = seed;
  const rnd = () => ((a = (a * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: count }, () => {
    const r = 0.36 * Math.sqrt(rnd());
    const t = rnd() * Math.PI * 2;
    return { x: r * Math.cos(t), y: r * Math.sin(t), rot: rnd() * Math.PI * 2, s: scale * (0.8 + 0.4 * rnd()) };
  });
}

/**
 * Atlas of four cells side by side (original procedural shapes, no downloaded texture):
 *   0 one leaf, 1 one bract cluster   (near cards);
 *   2 a spray of leaves, 3 a spray of bract clusters   (far cards: one card stands for many).
 * Odd cells use the magenta ramp. R = tone, G = flower flag, A = cut-out.
 */
export const CELLS = 4;
export function createAtlas(size = 128) {
  if (!painted.has(size)) painted.set(size, paintAtlas(size));
  const tex = new THREE.DataTexture(painted.get(size), size * CELLS, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// The atlas's pixels by size, painted once: every bush and the ink ask for the same ones (0.5 s of the load).
const painted = new Map();

function paintAtlas(size) {
  const W = size * CELLS;
  const data = new Uint8Array(W * size * 4);
  const put = (x, y, tone, flower) => {
    const i = (y * W + x) * 4;
    const on = tone >= 0;
    data[i] = on ? Math.min(255, 255 * tone) : 0;
    data[i + 1] = flower ? 255 : 0;
    data[i + 3] = on ? 255 : 0;
  };
  const leaves = spray(14, 0.3, 11);
  const bracts = spray(9, 0.34, 23);
  const inSpray = (els, u, v, shape) => {
    let best = { tone: -1, flower: false };
    for (const e of els) {
      const c = Math.cos(e.rot);
      const s = Math.sin(e.rot);
      const du = (u - e.x) / e.s;
      const dv = (v - e.y) / e.s;
      const res = shape(du * c + dv * s, -du * s + dv * c);
      const r = typeof res === 'number' ? { tone: res, flower: false } : res;
      if (r.tone >= 0) best = r; // later elements draw on top
    }
    return best;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size - 0.5;
      const v = (y + 0.5) / size - 0.5;
      put(x, y, leafAt(u, v), false);
      const b = bractAt(u, v);
      put(x + size, y, b.tone, b.flower);
      const ls = inSpray(leaves, u, v, leafAt);
      put(x + size * 2, y, ls.tone, false);
      const bs = inSpray(bracts, u, v, bractAt);
      put(x + size * 3, y, bs.tone, bs.flower);
    }
  }
  return data;
}

/**
 * Camera-facing leaf and bract cards (near level). `crown` is how much of a card's shading normal
 * is its mesh normal (the clump's, or for a trimmed bush the bush's own surface) against the
 * round of its clump: 0.25 for a free shrub; a trimmed hedge uses more, so its light, mid and dark
 * bands fall over the whole hedge, not over each small clump.
 */
export function createCardMaterial(map, leafTones, bractTones, { crown = 0.25, wrap = 0.3 } = {}) {
  const shared = {
    map: { value: map },
    crown: { value: crown },
    wrap: { value: wrap },
    ...uniforms(leafTones, bractTones),
  };
  const make = (edge) =>
    labelWind(
      new THREE.ShaderMaterial({
        uniforms: shared, // one set for both passes: a change to the tones or the sun reaches both
        defines: edge ? { EDGE: '' } : {},
        vertexShader: /* glsl */ `
      attribute vec2 corner;
      attribute vec3 centre;
      attribute vec3 color;
      attribute float ao;
      attribute float kind;
      uniform float crown;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vTint;
      varying float vAo;
      varying float vKind;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        // The card's depth is its distance from the eye, not its depth along the view. Cards face
        // the screen, so two that overlap at nearly the same distance swapped front and back as the
        // view turned: a flower popped out in front of a leaf, or vanished behind it (the user:
        // "the flowers appear and dissapear"). The distance does not change when the view turns.
        float range = length(mv.xyz);
        mv.xy += corner;
        gl_Position = projectionMatrix * mv;
        vec4 atRange = projectionMatrix * vec4(0.0, 0.0, -range, 1.0);
        gl_Position.z = atRange.z / atRange.w * gl_Position.w;
        vec3 c = (modelViewMatrix * vec4(centre, 1.0)).xyz;
        vNormal = normalize(normalize(mv.xyz - c) * (1.0 - crown) + normalize(normalMatrix * normal) * crown);
        vUv = vec2((uv.x + kind) / ${CELLS}.0, uv.y);
        vTint = color;
        vAo = ao;
        vKind = kind;
      }`,
        fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 sunDir;
      uniform float wrap;
      ${CEL_RAMP_GLSL}
      ${BRACT_RAMP_GLSL}
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vTint;
      varying float vAo;
      varying float vKind;
      void main() {
        vec4 tex = texture2D(map, vUv);
        // Soft cut-out edges (the user: "the leaves should not flicker at all"). A hard cut at
        // alpha 0.5 made each edge pixel all leaf or all gap, so small leaves twinkled as the view
        // moved. The alpha is sharpened by its own change across the screen, so every edge is about
        // one screen pixel soft at any size: an edge pixel shows its share of leaf. The solid pass
        // draws the inside (and writes depth); the EDGE pass blends that soft rim on top.
        vec2 texel = vUv * vec2(textureSize(map, 0));
        float level = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
        float a = clamp((tex.a - 0.5) / max(fwidth(tex.a), 1e-4) + 0.5, 0.0, 1.0);
        #ifdef EDGE
          if (a < 0.004 || a >= 0.996) discard;
        #else
          if (a < 0.996) discard;
          a = 1.0;
        #endif
        vec3 L = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz);
        // Wrapped light: leaves and bracts turned from the sun still get some, so a backlit bush
        // keeps its greens and magentas instead of going black (design choice). wrap 0 is the
        // trees' plain N.L, for hard light, mid and dark bands.
        float shade = clamp((dot(normalize(vNormal), L) + wrap) / (1.0 + wrap), 0.0, 1.0) * vAo;
        vec3 col = (mod(vKind + 0.5, 2.0) > 1.0 ? bractRamp(shade) : celRamp(shade)) * vTint * tex.r;
        // The small white flowers: a soft edge too, and blended into the bract round them once a
        // flower gets as small as a few pixels (mip levels 0.5 to 2 of the 128 px cell; at 3 it
        // is one pixel), where it could only blink. Up close they stay as they were.
        float flower = clamp((tex.g - 0.5) / max(fwidth(tex.g), 1e-4) + 0.5, 0.0, 1.0) * (1.0 - smoothstep(0.5, 2.0, level));
        col = mix(col, ${FLOWER} * (0.6 + 0.4 * shade), flower);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
        side: THREE.DoubleSide,
        // The edge pass blends and writes no depth: it lies over the cards behind (drawn by the solid
        // pass just before) and under the cards in front (hidden by their depth).
        transparent: edge,
        depthWrite: !edge,
      }),
      'shrubLeaf',
    );
  const solid = make(false);
  const edgeMaterial = make(true);
  solid.userData.edge = edgeMaterial; // so a later patch of the solid pass (wind/) reaches the edges too
  // The edge pass runs straight after a mesh's solid pass, for every mesh drawn with this material
  // (the stylised plants copy meshes, so the hook is set from the material, on first draw). Not in
  // renders that swap every material (scene.overrideMaterial: the ink's masks, the AO's normals).
  function drawEdges(renderer, scene, camera, geometry) {
    if (this.material === solid && !scene.overrideMaterial)
      renderer.renderBufferDirect(camera, scene, geometry, edgeMaterial, this, null);
  }
  solid.onBeforeRender = (renderer, scene, camera, geometry, object) => {
    if (object.onAfterRender !== drawEdges) object.onAfterRender = drawEdges;
  };
  const dispose = solid.dispose.bind(solid);
  solid.dispose = () => (dispose(), edgeMaterial.dispose());
  return solid;
}
