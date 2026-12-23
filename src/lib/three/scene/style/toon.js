// Hand-drawn look helpers: the ink outline post-process. (The toon shading bands, toonGradient,
// are in utils/three.js: the plants use them too.)
//
// Outlines: the outlined objects are drawn a second time into a small "edge buffer" that holds
// their view-space normal (rgb) and a per-part id (alpha, from the vertex colour each part gets).
// A Sobel filter over depth, normals and ids finds every edge: silhouettes, creases and the
// seams between planks. Lines are drawn in warm ink, wobble slightly like a hand-drawn line,
// and fade with distance. Objects on other layers (the painted landscape) get no outlines.
// After Omar Shehata, "How to render full outlines as a post process" (three.js forum, 2021)
// and Maxime Heckel, "Moebius-style post-processing and other stylized shaders" (2024).

import { SPIN_GLSL } from '../../vegetation/tree.js';
import * as THREE from 'three';
import { INK_LAYER, INK_COVER_LAYER, INK_COVERS } from '../shared/layers.js';

// A see-through material's blending in the cover buffer (createOutline render); returns what it
// changed, to put back. Additive ones (the dust) add their light to rgb and leave alpha; the others
// leave rgb and lay their alpha over alpha (how much of what is behind they hide).
const BLEND_KEYS = [
  'blending',
  'blendEquation',
  'blendEquationAlpha',
  'blendSrc',
  'blendDst',
  'blendSrcAlpha',
  'blendDstAlpha',
  'depthWrite',
];
function coverBlend(mat) {
  const kept = Object.fromEntries(BLEND_KEYS.map((k) => [k, mat[k]]));
  const light = mat.blending === THREE.AdditiveBlending;
  Object.assign(mat, {
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendEquationAlpha: THREE.AddEquation,
    blendSrc: light ? THREE.SrcAlphaFactor : THREE.ZeroFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: light ? THREE.ZeroFactor : THREE.OneFactor,
    blendDstAlpha: light ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
  });
  return kept;
}

// Every attribute the edge and mask shaders (and the wind's patch of them, wind/index.js
// patchOverrides) read, given to each mesh they draw that lacks it, as a real buffer of the "no
// value" (the user, 2026-12-21: wall seams and the ring's outline seen through the curtain, the
// lattice's pattern on the walls). A material's defaultAttributeValues are not enough: three sets
// them only when it first binds a geometry to a program, and the value of a missing attribute is the
// GL context's, which any other program changes after; so a still wall read another mesh's windCode
// and its lines swayed out over the curtain in front of it, and the lattice's mask read another
// mesh's corner and was drawn across the walls. 1-byte buffers: a few bytes a vertex.
const FILLS = {
  color: () => [3, Uint8Array, 0, true],
  windCode: () => [1, Uint8Array, 0, false],
  kind: () => [1, Uint8Array, 0, false],
  corner: () => [2, Int8Array, 0, false],
  spin: () => [2, Int8Array, [127, 0], true], // (1, 0): no turn
};
const filled = new WeakSet();
function fillAttributes(mesh) {
  const geometry = mesh.geometry;
  if (filled.has(geometry) || !geometry?.attributes?.position) return;
  const n = geometry.attributes.position.count;
  for (const [name, fill] of Object.entries(FILLS)) {
    if (geometry.attributes[name]) continue;
    if (name === 'windCode' && mesh.userData.windKind) continue; // a mover: the wind gives it its own
    const [size, Type, value, normalized] = fill();
    const array = new Type(n * size);
    if (Array.isArray(value)) for (let i = 0; i < n; i++) array.set(value, i * size);
    geometry.setAttribute(name, new THREE.BufferAttribute(array, size, normalized));
  }
  filled.add(geometry);
}

const EDGE_VERTEX = /* glsl */ `
  attribute vec3 color;
  varying vec3 vNormal;
  flat varying vec3 vColor; // flat: a part id must not pick up interpolation error on large triangles
  void main() {
    // Instanced meshes (the vines' leaves): three defines USE_INSTANCING and supplies instanceMatrix
    // even under scene.overrideMaterial; without this every instance was inked at the mesh origin,
    // stacked into a "web of thin lines" in the window shot.
    #ifdef USE_INSTANCING
      vec4 p = instanceMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    #else
      vec4 p = vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
    #endif
    vColor = color;
    gl_Position = projectionMatrix * modelViewMatrix * p;
  }
`;
const EDGE_FRAGMENT = /* glsl */ `
  varying vec3 vNormal;
  flat varying vec3 vColor;
  void main() {
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 c = floor(vColor * 255.0 + 0.5); // quantise: the colour is the same across a part, give or take rounding
    float id = fract(sin(dot(c, vec3(0.129898, 0.78233, 0.37719))) * 43758.5453);
    gl_FragColor = vec4(n * 0.5 + 0.5, 0.05 + id * 0.95);
  }
`;

// The noise the ink's hand, the paper grain and the wash are made of: value noise whose lattice
// values come from a texture of random bytes (four independent noises, one per channel). One
// filtered read gives the smoothed noise: the read lands at the cell plus its smoothstep-eased
// fraction, so the hardware's bilinear blend does the interpolation.
// The lattice repeats every NOISE_SIZE cells, so a pattern repeats only every 512 cells (4096 px
// for the hand's 8 px cells): never within a screen. The 256 px tiles the fields were drawn into
// before repeated every 256 px, and every line's wiggle with them: a bump every few centimetres.
const NOISE_SIZE = 512;
let noiseTexture = null;
/** The shared random-lattice texture (made once; deterministic). */
export function fieldNoiseTexture() {
  if (noiseTexture) return noiseTexture;
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  let s = 0x9e3779b9; // mulberry32, a fixed seed: the same paper on every load
  for (let i = 0; i < data.length; i++) {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    data[i] = ((t ^ (t >>> 14)) >>> 0) & 255;
  }
  noiseTexture = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat);
  noiseTexture.wrapS = noiseTexture.wrapT = THREE.RepeatWrapping;
  noiseTexture.minFilter = noiseTexture.magFilter = THREE.LinearFilter;
  noiseTexture.generateMipmaps = false;
  noiseTexture.needsUpdate = true;
  return noiseTexture;
}
/** GLSL: noise4(p) = four independent smooth value noises at p (1 cell = 1 unit), 0..1. Needs the
 * uniform tNoise = fieldNoiseTexture(). */
export const FIELD_NOISE = /* glsl */ `
  uniform sampler2D tNoise;
  vec4 noise4(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return textureLod(tNoise, (i + f + 0.5) / ${NOISE_SIZE}.0, 0.0);
  }
`;

/** GLSL: where a pixel reads a field that stays on the world when the camera turns: the pixel's
 * ray turned into the world (rotation = the camera's world rotation), as azimuth and elevation
 * times the focal length (in pixels). At the frame's centre one pixel is one field unit; towards
 * the edges the field is stretched a little (16% at the edge of a 47° view), the same on every
 * frame. The camera's position is not used: during a move between shots the field still slides
 * by the parallax. */
export const VIEW_FIELD = /* glsl */ `
  vec2 viewField(vec2 frag, vec2 resolution, mat3 rotation, float focal) {
    vec3 r = rotation * vec3((frag - 0.5 * resolution) / focal, -1.0);
    return focal * vec2(atan(r.x, -r.z), asin(clamp(r.y / length(r), -1.0, 1.0)));
  }
`;
/** Sets a pass's viewRotation and focal uniforms from the camera (focal: drawing-buffer pixels). */
export function setViewField(uniforms, camera, bufferHeight) {
  uniforms.viewRotation.value.setFromMatrix4(camera.matrixWorld);
  uniforms.focal.value = bufferHeight / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
}
const OUTLINE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tEdge: { value: null },
    tDepth: { value: null },
    tSceneDepth: { value: null },
    // The clouds laid over the scene (post.js shares takramClouds.js inkCover): they hide the lines
    // of what is behind them as much as they hide it. cloudFade 0: no clouds this frame.
    tClouds: { value: null },
    tCloudOut: { value: null },
    cloudFade: { value: 0 },
    // The cover buffer (createOutline render, layers.js INK_COVER_LAYER): rgb the additive light laid
    // over the lines (the sun's dust), alpha how much the see-through things in front hide them.
    tCover: { value: null },
    // The haze outside (scene.fog, linear): the lines of the view fade into it as the view does.
    fogColor: { value: new THREE.Color(0, 0, 0) },
    fogRange: { value: new THREE.Vector3(0, 1, 0) }, // near, far, on (0/1)
    // A line's colour: the mesh's own colour there times this (0 black .. 1 no line).
    inkShade: { value: 0.4 },
    tNoise: { value: null }, // the random lattice of the hand and grain noise (fieldNoiseTexture)
    pixelRatio: { value: 1 }, // the hand and the grain are sized in CSS pixels, the same at any ratio
    resolution: { value: new THREE.Vector2(1, 1) },
    cameraNear: { value: 0.05 },
    cameraFar: { value: 400 },
    ink: { value: new THREE.Color('#000000') }, // the caller's theme sets the ink colour
    strength: { value: 0.9 },
    split: { value: 0.7 }, // how far dark tones lean blue (0 = not at all)
    splitTint: { value: new THREE.Vector3(1, 1, 1) }, // the tone they lean towards, times their value (the caller's theme sets it)
    exposure: { value: 1 }, // the scene's exposure, if it is not 1: the tone thresholds below are in exposed values
    seams: { value: 0.5 }, // ink between touching parts (planks), relative to silhouettes
    thickness: { value: 1 },
    wobble: { value: 2.2 }, // px (CSS): how far the hand moves where a line is looked for
    lines: { value: 1 }, // 0: no lines at all (the split tone and the paper grain stay); setLines
    creases: { value: 1 }, // lines where the surface turns (from the normals), relative to silhouettes
    pressure: { value: 1 }, // how much the uneven pressure thins and breaks the lines (0 = even lines)
    fade: { value: new THREE.Vector2(7, 26) },
    farInk: { value: 0.7 }, // ink on the view outside, relative to the room's
    fabricKeep: { value: 0 }, // on the fabrics (alpha 0): how much of the scene colour is kept unpainted
    fabricInk: { value: 0 }, // and how much ink they still get
    farDepth: { value: new THREE.Vector2(0.02, 0.07) },
    // Where the hand field is read: each pixel's direction in the world (setView), so the wobble,
    // thickness and breaks stay on the room when the view turns instead of on the screen (no "boiling").
    viewRotation: { value: new THREE.Matrix3() },
    focal: { value: 1000 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tDiffuse, tEdge, tDepth, tSceneDepth, tClouds, tCloudOut, tCover;
    uniform float cloudFade, inkShade;
    uniform vec3 fogColor, fogRange;
    uniform vec2 resolution, fade, farDepth;
    uniform mat3 viewRotation;
    uniform float focal, pixelRatio;
    ${VIEW_FIELD}
    ${FIELD_NOISE}
    uniform float cameraNear, cameraFar, strength, thickness, split, seams, exposure, farInk, fabricKeep, fabricInk, wobble, lines, creases, pressure;
    uniform vec3 ink, splitTint;
    varying vec2 vUv;

    float depthAt(vec2 uv) {
      float d = texture2D(tDepth, uv).x;
      return d >= 1.0 ? cameraFar : perspectiveDepthToViewZ(d, cameraNear, cameraFar) * -1.0;
    }
    vec4 edgeAt(vec2 uv) { return texture2D(tEdge, uv); }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 photo = base.rgb; // the scene's colour before any ink: the fabrics keep most of it
      // Painted shadows: darker tones lean blue-violet (split toning) instead of going grey-brown.
      float lum = dot(base.rgb, vec3(0.299, 0.587, 0.114));
      float sh = 1.0 - smoothstep(0.03, 0.22, lum * exposure); // linear values: this is before the output pass
      vec3 cool = mix(base.rgb, vec3(lum) * splitTint, 0.45); // half-way to a blue-grey of the same value
      base.rgb = mix(base.rgb, cool, sh * split);
      // Hand wobble: nudge where we look for edges by a slow noise, so lines waver like ink.
      // The noise (wobble x, y on 8 px cells; thickness on 21 px; pressure on 3.6 px, all CSS px)
      // is read at the pixel's direction in the world (VIEW_FIELD), so it stays on the room as
      // the view turns, and never repeats within a screen (FIELD_NOISE).
      vec2 px = 1.0 / resolution;
      vec2 atBuffer = viewField(gl_FragCoord.xy, resolution, viewRotation, focal);
      vec2 q = atBuffer / pixelRatio / 8.0;
      vec4 hand = vec4(noise4(q).xy, noise4(q * 0.375 + 5.3).z, noise4(q * 2.25 + 11.7).w);
      vec2 wob = (hand.xy - 0.5) * wobble * pixelRatio * px;
      float t = thickness * (0.75 + 0.5 * hand.z);
      vec2 uv = vUv + wob;
      vec3 col = base.rgb;
      float edge = 0.0, seam = 0.0, dc = cameraFar;
      bool cm = false;
      if (lines > 0.0) {
      // A cut-out panel (the window lattice) is drawn into the edge buffer as "nothing" (alpha 0)
      // at its own depth. It counts as open air, and what lies beyond it makes no edge with it:
      // no ink from the view outside lands on the lattice.
      float dT = depthAt(uv);
      vec4 ec = edgeAt(uv);
      cm = ec.a == 0.0 && dT < cameraFar * 0.99;
      dc = cm ? cameraFar : dT;
      float depthEdge = 0.0, normalEdge = 0.0, idEdge = 0.0, nearest = dT, pairs = 1.0;
      for (int k = 0; k < 4; k++) {
        vec2 o = k == 0 ? vec2(1, 0) : k == 1 ? vec2(-1, 0) : k == 2 ? vec2(0, 1) : vec2(0, -1);
        vec2 s = uv + o * px * t;
        float sT = depthAt(s);
        vec4 e = edgeAt(s);
        bool sm = e.a == 0.0 && sT < cameraFar * 0.99;
        float d = sm ? cameraFar : sT;
        float pair = (cm && !sm && sT > dT + 0.3) || (sm && !cm && dT > sT + 0.3) ? 0.0 : 1.0;
        nearest = min(nearest, sT);
        pairs = min(pairs, pair);
        depthEdge += pair * abs(d - dc) / max(dc, 0.001);
        normalEdge += pair * distance(e.rgb, ec.rgb);
        idEdge += pair * step(0.002, abs(e.a - ec.a));
      }
      float creaseLine = smoothstep(0.35, 0.7, normalEdge) * creases;
      edge = max(smoothstep(0.06, 0.16, depthEdge), creaseLine);
      seam = min(idEdge, 1.0) * seams; // seams between parts (planks): lighter than silhouettes and creases
      edge = max(edge, seam * 0.5);
      // Thinner and fainter with distance (the room is within fade.x metres).
      edge *= 1.0 - smoothstep(fade.x, fade.y, min(dc, cm ? cameraFar : depthAt(uv + vec2(px.x * t, 0.0))));
      // The view outside (everything beyond fade.y metres). The test above compares depths, which
      // on ground seen at a low angle differ from pixel to pixel and would ink the whole plain.
      // Out here the test is the second difference of 1/depth instead: zero on any flat surface,
      // large at a silhouette, small at a crease. It is taken at whole pixels, with no wobble.
      vec2 size = vec2(textureSize(tDepth, 0));
      vec2 c0 = (floor(vUv * size) + 0.5) / size;
      float i0 = 1.0 / depthAt(c0);
      float lap = abs(1.0 / depthAt(c0 + vec2(1, 0) / size) + 1.0 / depthAt(c0 - vec2(1, 0) / size) - 2.0 * i0)
                + abs(1.0 / depthAt(c0 + vec2(0, 1) / size) + 1.0 / depthAt(c0 - vec2(0, 1) / size) - 2.0 * i0);
      float outside = smoothstep(fade.x, fade.y, nearest) * pairs * (cm ? 0.0 : 1.0);
      float farEdge = max(max(smoothstep(farDepth.x, farDepth.y, lap / i0), creaseLine), seam * 0.6);
      farEdge *= farInk * mix(1.0, 0.5, smoothstep(80.0, 800.0, nearest)); // fainter in the haze
      edge = max(edge, farEdge * outside);
      // The colour pass includes the actual swaying, alpha-tested leaves, even
      // when the outlines' distance rule skips them. Test the output pixel before wobble.
      // Allow for sloping surfaces and keep edges from the nearest ink sample.
      float front = -perspectiveDepthToViewZ(texture2D(tSceneDepth, vUv).x, cameraNear, cameraFar);
      float visibleInk = 1.0 - smoothstep(0.002, 0.01, (nearest - front) / max(front, 0.001));
      edge *= visibleInk;
      seam *= visibleInk;
      // What the clouds hide of the scene, they hide of its lines (takramClouds.js OVER: the scene
      // is kept by 1 - alpha there).
      float shows = 1.0; // how much of the object behind still shows
      if (cloudFade > 0.0) shows *= 1.0 - (texture2D(tClouds, vUv) * texture2D(tCloudOut, vUv).g).a * cloudFade;
      // The see-through things in front (the cover buffer) hide the lines as they hide the scene,
      // and the dust's light lies over the line as it lies over the scene.
      vec4 cover = texture2D(tCover, vUv);
      shows *= 1.0 - clamp(cover.a, 0.0, 1.0);
      // The haze outside (three's linear fog) hides the view's lines as it hides the view.
      shows *= 1.0 - fogRange.z * smoothstep(fogRange.x, fogRange.y, nearest) * smoothstep(fade.x, fade.y, nearest);
      edge *= 1.0 - pressure * 0.5 * (1.0 - hand.w); // uneven pressure: the line thins and breaks
      edge *= lines;
      // The line is a darker shade of the mesh it lies on, not a fixed ink (the user, 2026-12-21:
      // "it should always fade as much as the mesh"): the object's own light (base less the dust's
      // light laid over it) times inkShade, and only as much of that darkening as still shows
      // through what is in front. So a glowing curtain's lines go pale with it, hazed and clouded
      // ones go with the view, and dark wood keeps dark lines.
      vec3 own = max(base.rgb - cover.rgb, 0.0);
      vec3 line = base.rgb - own * (1.0 - inkShade) * shows;
      seam *= shows;
      col = mix(base.rgb, line, edge * strength);
      col *= 1.0 - lines * seam * 0.55 * (1.0 - smoothstep(fade.x, fade.y, dc)) * (cm ? 0.0 : 1.0); // seams darken whatever they cross, so they show on dark wood too
      }
      // Paper grain: fine tooth plus a faint larger mottling, like watercolour paper. It stays on
      // the room too, read at whole drawing-buffer pixels: a fine grain resampled between pixels
      // would blur and sharpen as the view turns, so it moves in whole-pixel steps instead.
      // Tooth 0.875 and 0.203 cells a CSS px, mottling 0.0117.
      vec2 g = (floor(atBuffer) + 0.5) / pixelRatio;
      float tooth = noise4(g * 0.875).x * 0.6 + noise4(g * 0.203125 + 3.1).y * 0.4;
      float mottle = noise4(g * 0.01171875 + 11.3).z;
      col *= 0.955 + 0.07 * tooth + 0.04 * (mottle - 0.5);
      // The fabrics (alpha 0 in the scene buffer): no split tone, crease lines or paper grain on
      // the photo; only fabricInk of the ink. Their outline is still drawn on what is beside them.
      col = mix(col, mix(photo, photo * inkShade, edge * strength * fabricInk), (1.0 - base.a) * fabricKeep);
      gl_FragColor = vec4(col, base.a);
    }
  `,
};

// A cut-out panel in the edge buffer: "nothing here" (alpha 0), but at the panel's own depth.
// Camera-facing cards (the bougainvillea's) carry `corner`, their offset in view space, and `kind`,
// their cell in an atlas of `cells` side by side; a mesh without them reads both as 0.
const MASK_VERTEX = /* glsl */ `
  uniform mat3 uvTransform;
  uniform float cells;
  ${SPIN_GLSL}
  attribute float kind;
  varying vec2 vUv;
  void main() {
    vUv = (uvTransform * vec3((uv.x + kind) / cells, uv.y, 1.0)).xy;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    mv.xy += corner;
    gl_Position = projectionMatrix * mv;
  }
`;
// `cover` raises the alpha per mip level, as the leaf cards' own material does (riverside/index.js
// keepCover), so the mask covers what the cards show.
const MASK_FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform float cover;
  varying vec2 vUv;
  void main() {
    vec2 t = vUv * vec2(textureSize(map, 0));
    float level = max(0.0, 0.5 * log2(max(dot(dFdx(t), dFdx(t)), dot(dFdy(t), dFdy(t)))));
    if (texture2D(map, vUv).a * (1.0 + cover * level) < 0.5) discard;
    gl_FragColor = vec4(0.0);
  }
`;

const WARM_AT_ONCE = 6; // meshes a frame (createOutline drawInParts)

/**
 * Creates the outline pass. Call render() each frame before the composer renders; it draws the
 * edge buffer for objects on `layer` (default 0). `mask` = { layer, map, cover, cells } or a list of them:
 * objects on that layer are cut out by `map` (alpha: the window lattice, leaf cards outside);
 * they hide the ink of what is behind them and get none. `cover` (default 0) raises their alpha
 * per mip level, to match a material that does (riverside/index.js keepCover).
 */
export function createOutline(
  renderer,
  scene,
  camera,
  { layer = INK_LAYER, ink = '#000000', lineWidth = 1.3, mask = null } = {},
) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  target.depthTexture = new THREE.DepthTexture(1, 1);
  target.texture.minFilter = target.texture.magFilter = THREE.NearestFilter;
  // The cover buffer: the see-through things (INK_COVER_LAYER) tested against the edge buffer's
  // depth (shared), so only what is in front of an outlined object counts.
  const coverTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  coverTarget.depthTexture = target.depthTexture;
  const resize = (w, h) => {
    if (w === target.width && h === target.height) return;
    target.setSize(w, h);
    coverTarget.setSize(w, h);
    // The depth too: the ink's own pass reads it with the lines off, and three.js then made it again
    // at its old size, which the buffers no longer matched (GL_INVALID_FRAMEBUFFER_OPERATION).
    Object.assign(target.depthTexture.image, { width: w, height: h });
    target.depthTexture.dispose();
  };
  const edgeMaterial = new THREE.ShaderMaterial({
    vertexShader: EDGE_VERTEX,
    fragmentShader: EDGE_FRAGMENT,
    side: THREE.DoubleSide,
  });
  const material = new THREE.ShaderMaterial({
    ...OUTLINE_SHADER,
    uniforms: THREE.UniformsUtils.clone(OUTLINE_SHADER.uniforms),
  });
  const masks = (Array.isArray(mask) ? mask : mask ? [mask] : []).map(
    ({ layer: maskLayer, map, cover = 0, cells = 1 }) => {
      map.updateMatrix();
      const material = new THREE.ShaderMaterial({
        uniforms: {
          map: { value: map },
          uvTransform: { value: map.matrix },
          cover: { value: cover },
          cells: { value: cells },
        },
        vertexShader: MASK_VERTEX,
        fragmentShader: MASK_FRAGMENT,
        side: THREE.DoubleSide,
      });
      // Only the cards have `corner` and `kind`. Without these defaults a mesh that lacks them (the
      // window lattice, the bridge's soft parts) read whatever value the GPU last held there, so its
      // mask was drawn shifted off it: the lattice's pattern showed as ghost lines on the walls.
      material.defaultAttributeValues = { ...material.defaultAttributeValues, corner: [0, 0], kind: [0], spin: [1, 0] }; // spin: the tree leaves' turn (vegetation/tree.js SPIN_GLSL)
      return { layer: maskLayer, material };
    },
  );
  material.uniforms.ink.value.set(ink);
  const clear = new THREE.Color();
  material.uniforms.tNoise.value = fieldNoiseTexture();

  const widthAt = (pixelRatio) => Math.max(0.75, pixelRatio * 0.7) * lineWidth;
  let lines = true;
  let skip = []; // setSkip
  let trim = null; // setTrim
  let size = [1, 1];
  let warming = null; // warm()'s promise, once asked
  let disposed = false;
  async function drawInParts(outline) {
    const bits = masks.reduce((all, m) => all | (1 << m.layer), 1 << layer);
    const meshes = [];
    scene.traverseVisible((o) => o.isMesh && o.layers.mask & bits && meshes.push(o));
    for (let i = 0; i < meshes.length && !lines && !disposed; i += WARM_AT_ONCE) {
      const now = new Set(meshes.slice(i, i + WARM_AT_ONCE));
      const others = meshes.filter((o) => !now.has(o)).map((o) => [o, o.layers.mask]);
      for (const [o] of others) o.layers.mask = 0;
      lines = true;
      outline.render();
      lines = false;
      for (const [o, was] of others) o.layers.mask = was;
      await new Promise(requestAnimationFrame);
    }
  }
  return {
    material,
    /** The materials it draws every object with (scene.overrideMaterial): the edges and the masks (the wind, scene/wind/, moves them). */
    overrides: [edgeMaterial, ...masks.map((m) => m.material)],
    /**
     * Meshes left out of the edge buffer (hidden while it is drawn): the far trees when the view
     * outside gets no ink (quality.js OUTLINES light, farInk 0), so they cost no second draw.
     */
    setSkip(meshes = []) {
      skip = meshes;
    },
    /**
     * The outlines' trim (style/inkTrim.js), or null: its twins stand in for their meshes
     * while the edges are drawn (not the masks after them, so what a mask hides stays hidden).
     */
    setTrim(t) {
      trim = t;
    },
    /** The lines on or off. Off: the edge buffer is not drawn (render() does nothing) and shrinks to 1x1. */
    setLines(on) {
      lines = !!on;
      material.uniforms.lines.value = lines ? 1 : 0;
      if (lines) resize(...size);
      else resize(1, 1);
    },
    get lines() {
      return lines;
    },
    /** The lines' width, times the drawing's own (a theme's ink.lineWidth). */
    setWidth(k) {
      lineWidth = k;
      material.uniforms.thickness.value = widthAt(material.uniforms.pixelRatio.value);
    },
    setSize(w, h, pixelRatio) {
      size = [Math.round(w * pixelRatio), Math.round(h * pixelRatio)];
      if (lines) resize(...size);
      material.uniforms.resolution.value.set(w * pixelRatio, h * pixelRatio);
      material.uniforms.thickness.value = widthAt(pixelRatio);
      material.uniforms.pixelRatio.value = pixelRatio;
    },
    /** Keeps the hand field on the world: call each frame after the camera moves. */
    setView() {
      setViewField(material.uniforms, camera, material.uniforms.resolution.value.y);
    },
    /**
     * Before the lines first come on (Outlines Off, then a style that reads the edge buffer): draws the
     * buffer once, a few meshes a frame, at one pixel. The graphics driver builds each of its shaders
     * as it is first drawn with, 0.4 s each: all in one frame they stopped the picture for 2 s
     * (measured 2026-12-23). Resolves when done.
     */
    warm() {
      return lines ? Promise.resolve() : (warming ??= drawInParts(this));
    },
    render() {
      if (!lines) return;
      const background = scene.background;
      const override = scene.overrideMaterial;
      const layers = camera.layers.mask;
      const alpha = renderer.getClearAlpha();
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false; // the shadow map is already up to date for this frame
      renderer.getClearColor(clear);
      scene.background = null;
      scene.overrideMaterial = edgeMaterial;
      camera.layers.set(layer);
      const drawn = masks.reduce((bits, m) => bits | (1 << m.layer), 1 << layer);
      scene.traverseVisible((o) => o.isMesh && o.layers.mask & drawn && fillAttributes(o));
      const shown = skip.map((m) => m.visible);
      for (const m of skip) m.visible = false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      trim?.swap(true);
      renderer.render(scene, camera);
      trim?.swap(false);
      if (masks.length) {
        const autoClear = renderer.autoClear;
        renderer.autoClear = false;
        for (const m of masks) {
          scene.overrideMaterial = m.material;
          camera.layers.set(m.layer);
          renderer.render(scene, camera);
        }
        renderer.autoClear = autoClear;
      }
      // The see-through things, with their own materials (their own shaders move them), blended
      // into the cover buffer: additive light into rgb, the others' alpha into alpha.
      renderer.setRenderTarget(coverTarget);
      renderer.clear(true, false, false); // keep the shared depth
      const covers = [];
      for (const m of INK_COVERS) {
        if (!m.parent)
          INK_COVERS.delete(m); // taken out of the scene
        else if (m.visible) covers.push(m.material);
      }
      if (covers.length) {
        const autoClear = renderer.autoClear;
        renderer.autoClear = false;
        scene.overrideMaterial = null;
        camera.layers.set(INK_COVER_LAYER);
        const kept = covers.map(coverBlend);
        renderer.render(scene, camera);
        covers.forEach((mat, i) => Object.assign(mat, kept[i]));
        renderer.autoClear = autoClear;
      }
      renderer.setRenderTarget(null);
      skip.forEach((m, i) => (m.visible = shown[i]));
      renderer.setClearColor(clear, alpha);
      camera.layers.mask = layers;
      renderer.shadowMap.autoUpdate = shadows;
      scene.overrideMaterial = override;
      scene.background = background;
      const u = material.uniforms;
      u.tEdge.value = target.texture;
      u.tDepth.value = target.depthTexture;
      u.tCover.value = coverTarget.texture;
      const fog = scene.fog?.isFog ? scene.fog : null;
      if (fog) u.fogColor.value.copy(fog.color);
      u.fogRange.value.set(fog?.near ?? 0, fog?.far ?? 1, fog ? 1 : 0);
      u.cameraNear.value = camera.near;
      u.cameraFar.value = camera.far;
    },
    dispose() {
      disposed = true;
      target.depthTexture.dispose();
      coverTarget.dispose();
      target.dispose();
      edgeMaterial.dispose();
      for (const m of masks) m.material.dispose();
      material.dispose(); // the shared noise texture stays: the wash uses it too
    },
  };
}
