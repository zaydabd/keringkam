// The styles that repaint the finished picture (themes/styles.js; the user, 2026-12-23: "dont you
// have another style?"): oil paint, anime, block print, pencil. The scene, its light and its
// colours are the original's; the picture is painted again after the finish pass, in three steps:
//   1. flow     which way the edges run at each place (the structure tensor, half size, blurred)
//   2. strokes  the picture gathered into dabs that follow the flow: the anisotropic Kuwahara filter
//               (Kyprianidis, Kang and Doellner 2009), eight sectors, the calmest ones win. It
//               flattens texture and keeps edges.
//   3. look     each style's own medium on top: LOOKS below
// The fabrics are real cloth, so each style keeps a share of their photo (`fabric`; the finish pass
// hands their mask on in alpha). Strokes and grain stay on the world as the view turns (toon.js
// VIEW_FIELD). Every number is a design choice; the Effects panel's sliders (settings/effects.js
// STYLE_SET) reach each shader as set_<name>, 1 (or their start) leaving it as designed.

import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { CRAFT, CRAFT_LOOKS } from './craftLooks.js';
import { STYLE_SET } from '../settings/effects.js';
import { FIELD_NOISE, VIEW_FIELD, fieldNoiseTexture, setViewField } from '../style/toon.js';

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FLOW = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 px;
  varying vec2 vUv;
  vec3 at(float x, float y) { return texture2D(tDiffuse, vUv + vec2(x, y) * px).rgb; }
  void main() {
    vec3 a = at(-1., -1.), b = at(0., -1.), c = at(1., -1.), d = at(-1., 0.), e = at(1., 0.), f = at(-1., 1.), g = at(0., 1.), h = at(1., 1.);
    vec3 sx = (c + 2. * e + h - a - 2. * d - f) / 4.;
    vec3 sy = (f + 2. * g + h - a - 2. * b - c) / 4.;
    gl_FragColor = vec4(dot(sx, sx), dot(sy, sy), dot(sx, sy), 1.0);
  }`;

const BLUR = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 step1;
  varying vec2 vUv;
  void main() {
    vec4 sum = vec4(0.0);
    float all = 0.0;
    for (int i = -6; i <= 6; i++) {
      float w = exp(-float(i * i) / 18.0);
      sum += texture2D(tDiffuse, vUv + step1 * float(i)) * w;
      all += w;
    }
    gl_FragColor = sum / all;
  }`;

/** GLSL: flowAt(uv) = the direction along the edges there (xy, unit) and how clear it is (z, 0..1). */
const FLOW_AT = /* glsl */ `
  uniform sampler2D tFlow;
  vec3 flowAt(vec2 uv) {
    vec3 t = texture2D(tFlow, uv).xyz;
    float root = sqrt((t.x - t.y) * (t.x - t.y) + 4.0 * t.z * t.z);
    float big = 0.5 * (t.x + t.y + root), small = 0.5 * (t.x + t.y - root);
    vec2 along = vec2(big - t.x, -t.z);
    float l = length(along);
    along = l > 1e-7 ? along / l : (t.x > t.y ? vec2(0.0, 1.0) : vec2(1.0, 0.0));
    return vec3(along, big + small > 1e-6 ? (big - small) / (big + small) : 0.0);
  }`;

const STROKES = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 px;
  uniform float radius;
  varying vec2 vUv;
  ${FLOW_AT}
  void main() {
    vec3 flow = flowAt(vUv);
    float stretch = 1.0 + flow.z;
    float a = radius * clamp(stretch, 1.0, 2.0), b = radius / clamp(stretch, 1.0, 2.0);
    // Pixel offsets to the unit disc of the stretched dab.
    mat2 toDisc = mat2(flow.x / a, -flow.y / b, flow.y / a, flow.x / b);
    ivec2 reach = ivec2(sqrt(a * a * flow.x * flow.x + b * b * flow.y * flow.y), sqrt(a * a * flow.y * flow.y + b * b * flow.x * flow.x));
    vec4 m[8];
    vec3 s[8];
    for (int k = 0; k < 8; k++) { m[k] = vec4(0.0); s[k] = vec3(0.0); }
    const float ZETA = 0.12, ETA = 0.55;
    for (int y = -reach.y; y <= reach.y; y++) {
      for (int x = -reach.x; x <= reach.x; x++) {
        vec2 v = toDisc * vec2(x, y);
        float d = dot(v, v);
        if (d > 1.0) continue;
        vec3 c = textureLod(tDiffuse, vUv + vec2(x, y) * px, 0.0).rgb;
        float w[8];
        float vxx = ZETA - ETA * v.x * v.x, vyy = ZETA - ETA * v.y * v.y, z, sum = 0.0;
        z = max(0.0, v.y + vxx); w[0] = z * z; sum += w[0];
        z = max(0.0, -v.x + vyy); w[2] = z * z; sum += w[2];
        z = max(0.0, -v.y + vxx); w[4] = z * z; sum += w[4];
        z = max(0.0, v.x + vyy); w[6] = z * z; sum += w[6];
        v = 0.70710678 * vec2(v.x - v.y, v.x + v.y);
        vxx = ZETA - ETA * v.x * v.x; vyy = ZETA - ETA * v.y * v.y;
        z = max(0.0, v.y + vxx); w[1] = z * z; sum += w[1];
        z = max(0.0, -v.x + vyy); w[3] = z * z; sum += w[3];
        z = max(0.0, -v.y + vxx); w[5] = z * z; sum += w[5];
        z = max(0.0, v.x + vyy); w[7] = z * z; sum += w[7];
        float g = exp(-3.125 * d) / max(sum, 1e-5);
        for (int k = 0; k < 8; k++) {
          float wk = w[k] * g;
          m[k] += vec4(c * wk, wk);
          s[k] += c * c * wk;
        }
      }
    }
    vec4 mean = vec4(0.0);
    for (int k = 0; k < 8; k++) {
      vec3 c = m[k].rgb / max(m[k].w, 1e-5);
      vec3 spread = abs(s[k] / max(m[k].w, 1e-5) - c * c);
      float w = 1.0 / (1.0 + pow(1000.0 * (spread.r + spread.g + spread.b), 4.0));
      mean += vec4(c * w, w);
    }
    vec4 here = texture2D(tDiffuse, vUv);
    gl_FragColor = vec4(mean.w > 0.0 ? mean.rgb / mean.w : here.rgb, here.a);
  }`;

const COMMON = /* glsl */ `
  uniform sampler2D tDiffuse; // the strokes
  uniform sampler2D tHairs;
  uniform sampler2D tPlain; // the picture before them
  uniform vec2 px, resolution;
  uniform mat3 viewRotation;
  uniform float focal, scale, fabric;
  varying vec2 vUv;
  ${VIEW_FIELD}
  ${FIELD_NOISE}
  ${FLOW_AT}
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  vec3 saturate3(vec3 c, float s) { return clamp(mix(vec3(luma(c)), c, s), 0.0, 1.0); }`;

// Drawn once, so a style can read the hairs beside a pixel too.
const HAIRS =
  COMMON +
  /* glsl */ `
  uniform vec2 hair; // width, length
  // Hairs of a brush or pencil: noise drawn out along the flow. cell: its width in CSS px, reach: its length.
  float hairs(vec2 at, float cell, float reach) {
    float sum = 0.0, all = 0.0;
    vec2 fwd = vec2(0.0), back = vec2(0.0);
    vec2 d0 = flowAt(vUv).xy, d1 = d0;
    float stride = reach * scale / 8.0;
    sum += noise4(at / (cell * scale)).x; all += 1.0;
    for (int i = 1; i <= 8; i++) {
      vec2 n = flowAt(vUv + fwd * px).xy; d0 = dot(n, d0) < 0.0 ? -n : n; fwd += d0 * stride;
      n = flowAt(vUv + back * px).xy; d1 = dot(n, d1) < 0.0 ? -n : n; back -= d1 * stride;
      float w = 1.0 - float(i) / 10.0;
      sum += (noise4((at + fwd) / (cell * scale)).x + noise4((at + back) / (cell * scale)).x) * w;
      all += 2.0 * w;
    }
    return clamp((sum / all - 0.5) * 2.6 + 0.5, 0.0, 1.0);
  }
  void main() {
    gl_FragColor = vec4(hairs(viewField(gl_FragCoord.xy, resolution, viewRotation, focal), hair.x, hair.y));
  }`;

/** Each style: the dabs' radius (CSS px), the brush hairs' width and length (CSS px), and the medium's shader. `fabric` is the share of a fabric's photo kept (the `cloth` slider). */
const LOOKS = {
  // Thick oil on canvas: the hairs of the brush stand up in the paint and catch a light from the upper left.
  oil: {
    radius: 6,
    hair: [1.7, 26],
    main: /* glsl */ `
    float height(vec2 uv, float body) { return texture2D(tHairs, uv).r * (0.45 + 0.8 * body) + luma(texture2D(tDiffuse, uv).rgb) * 1.2; }
    void main() {
      vec4 paint = texture2D(tDiffuse, vUv);
      vec2 at = viewField(gl_FragCoord.xy, resolution, viewRotation, focal);
      float h = texture2D(tHairs, vUv).r;
      float body = noise4(at / (38.0 * scale)).y; // thick here, thin there
      vec3 c = paint.rgb;
      c = saturate3(c, 1.32);
      c = clamp((c - 0.5) * 1.12 + 0.5, 0.0, 1.0);
      c *= 1.0 + (h - 0.5) * 0.3 * set_hairs; // each hair carries a little more or less pigment
      // The surface: the hairs, and paint piled where the colour is light.
      vec2 r = px * scale * 0.7;
      float light = height(vUv + vec2(r.x, -r.y), body) - height(vUv + vec2(-r.x, r.y), body);
      light = clamp(light * 0.55, -0.35, 0.45) * (1.0 - 0.7 * smoothstep(0.7, 1.0, luma(paint.rgb)));
      c += light * (0.14 + 0.34 * c) * set_relief;
      // The canvas shows through where the paint is thin.
      vec2 w = gl_FragCoord.xy / scale;
      float weave = sin(w.x * 2.1) * sin(w.y * 2.1);
      c *= 1.0 + weave * 0.035 * (1.0 - body);
      c = mix(c, texture2D(tPlain, vUv).rgb, (1.0 - paint.a) * fabric);
      gl_FragColor = vec4(c, 1.0);
    }`,
  },
  // Cel animation: flat steps of light, cool shadows, clean bright colour.
  anime: {
    radius: 5,
    main: /* glsl */ `
    float steps(float v, float n, float soft) {
      float x = v * n, i = floor(x), f = x - i;
      return (i + smoothstep(0.5 - soft, 0.5 + soft, f)) / n;
    }
    void main() {
      vec4 paint = texture2D(tDiffuse, vUv);
      vec3 plain = texture2D(tPlain, vUv).rgb;
      float l = pow(luma(paint.rgb), 0.86);
      float flat1 = mix(l, steps(l, set_steps, 0.1), 0.8);
      vec3 hue = paint.rgb / max(luma(paint.rgb), 0.02);
      vec3 c = saturate3(clamp(hue * (0.06 + 0.98 * flat1), 0.0, 1.0), 1.14);
      c = mix(c, saturate3(paint.rgb, 1.2), smoothstep(0.72, 0.95, l) * 0.75); // clouds keep their form
      // Shade leans to violet, light to a warm white.
      c = mix(c, c * vec3(0.8, 0.78, 1.32) + vec3(0.015, 0.005, 0.06), (1.0 - smoothstep(0.12, 0.5, flat1)) * set_violet);
      c = mix(c, c * vec3(1.05, 1.02, 0.95), smoothstep(0.6, 0.95, flat1));
      // The ink's lines, thinned by the dabs, drawn again.
      float line = clamp((luma(paint.rgb) - luma(plain)) * 4.0, 0.0, 1.0);
      c = mix(max(c, 0.0), vec3(0.13, 0.06, 0.12), min(line * 0.9 * set_line, 1.0));
      c = mix(c, plain, (1.0 - paint.a) * fabric);
      gl_FragColor = vec4(c, 1.0);
    }`,
  },
  // A block print: thirteen inks on cotton paper, each its own block, the darkest printed last as lines.
  print: {
    radius: 5,
    main: /* glsl */ `
    vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
    vec3 lab(vec3 s) {
      vec3 c = lin(s);
      vec3 m = pow(max(vec3(dot(c, vec3(0.4122, 0.5363, 0.0515)), dot(c, vec3(0.2119, 0.6807, 0.1074)), dot(c, vec3(0.0883, 0.2817, 0.6300))), 0.0), vec3(1.0 / 3.0));
      return vec3(dot(m, vec3(0.2105, 0.7936, -0.0041)), dot(m, vec3(1.9780, -2.4286, 0.4506)) * 1.5, dot(m, vec3(0.0259, 0.7828, -0.8087)) * 1.5);
    }
    void main() {
      vec4 paint = texture2D(tDiffuse, vUv);
      vec3 inks[13];
      inks[0] = vec3(0.957, 0.914, 0.812); // paper
      inks[1] = vec3(0.925, 0.773, 0.584); // straw
      inks[2] = vec3(0.835, 0.576, 0.286); // ochre
      inks[3] = vec3(0.753, 0.278, 0.173); // vermilion
      inks[4] = vec3(0.459, 0.180, 0.145); // madder
      inks[5] = vec3(0.612, 0.373, 0.231); // teak
      inks[6] = vec3(0.114, 0.149, 0.263); // indigo
      inks[7] = vec3(0.255, 0.396, 0.592); // blue
      inks[8] = vec3(0.612, 0.741, 0.804); // pale blue
      inks[9] = vec3(0.212, 0.373, 0.255); // leaf
      inks[10] = vec3(0.545, 0.639, 0.318); // young leaf
      inks[11] = vec3(0.710, 0.263, 0.443); // bougainvillea
      inks[12] = vec3(0.735, 0.485, 0.325); // new wood
      // Lifted first: the room's dark wood would print as one block.
      float l0 = luma(paint.rgb);
      float top = max(paint.r, max(paint.g, paint.b));
      float low = min(paint.r, min(paint.g, paint.b)), chroma = max(top - low, 0.02);
      // Dyes, leaves and sky are not lifted, only wood: its hue is an orange, neither red nor green.
      float wood0 = step(top, paint.r) * smoothstep(0.24, 0.36, (paint.g - paint.b) / chroma);
      float dye = (1.0 - wood0) * smoothstep(0.2, 0.4, chroma / max(top, 0.02));
      float bend = mix(mix(0.62, 1.12, smoothstep(0.3, 0.65, l0)), 0.92, dye);
      vec3 lifted = clamp(paint.rgb * pow(max(l0, 0.02), bend) / max(l0, 0.02), 0.0, 1.0);
      vec3 want = lab(saturate3(lifted, 1.0 + 0.45 * dye));
      vec3 c = inks[0];
      float best = 1e9;
      for (int i = 0; i < 13; i++) {
        vec3 d = lab(inks[i]) - want;
        float far = dot(d, d);
        if (far < best) { best = far; c = inks[i]; }
      }
      // The key block: indigo lines, from what the dabs smoothed away.
      vec3 plain = texture2D(tPlain, vUv).rgb;
      float line = smoothstep(0.05, 0.13, luma(paint.rgb) - luma(plain));
      c = mix(c, inks[6], line * set_line);
      // Ink lies unevenly: the wood of the block, and the paper's tooth.
      vec2 at = viewField(gl_FragCoord.xy, resolution, viewRotation, focal) / scale;
      float wood = noise4(vec2(at.x / 90.0, at.y / 2.2)).x * 0.6 + noise4(vec2(at.x / 40.0, at.y / 1.1)).y * 0.4;
      float tooth = noise4(at / 1.3).z;
      float bare = smoothstep(0.74, 0.92, wood * 0.62 + tooth * 0.38);
      c = mix(c, inks[0], min(bare * 0.5 * set_wear, 1.0));
      c *= 0.97 + 0.04 * noise4(at / 170.0).w;
      c = mix(c, plain, (1.0 - paint.a) * fabric);
      gl_FragColor = vec4(c, 1.0);
    }`,
  },
  // Pencil on cream paper; only the fabrics are in colour.
  pencil: {
    radius: 2.5,
    hair: [1.3, 18],
    main: /* glsl */ `
    float hatch(vec2 at, float angle, float gap, float dark) {
      float s = sin(angle), c = cos(angle);
      vec2 p = mat2(c, -s, s, c) * at;
      vec4 n = noise4(vec2(p.x / 46.0, p.y / 9.0));
      float line = abs(fract(p.y / gap + n.x * 0.9) - 0.5) * 2.0; // 0 on a stroke's middle
      float width = clamp(dark * 1.25 - 0.1 + (n.y - 0.5) * 0.35, 0.0, 1.0);
      return smoothstep(width + 0.22, width - 0.22, line) * step(0.001, dark);
    }
    void main() {
      vec4 paint = texture2D(tDiffuse, vUv);
      vec3 plain = texture2D(tPlain, vUv).rgb;
      vec2 at = viewField(gl_FragCoord.xy, resolution, viewRotation, focal) / scale;
      float l = pow(luma(paint.rgb), 0.5);
      float tooth = noise4(at / 1.1).x * 0.6 + noise4(at / 2.3).y * 0.4;
      float h = texture2D(tHairs, vUv).r;
      // Light shading that follows the form, then hatching, then a second hatch across it.
      float shade = smoothstep(0.95, 0.2, l) * (0.12 + 0.5 * h) * (0.55 + 0.6 * tooth);
      shade += hatch(at, 0.75, 3.6, smoothstep(0.66, 0.22, l)) * 0.4 * (0.5 + 0.7 * tooth);
      shade += hatch(at, -0.55, 3.9, smoothstep(0.42, 0.1, l)) * 0.42 * (0.5 + 0.7 * tooth);
      // Contours: the ink's lines and the edges of the picture itself.
      float line = smoothstep(0.03, 0.22, luma(paint.rgb) - luma(plain));
      vec2 r = px * scale;
      vec3 gx = texture2D(tDiffuse, vUv + vec2(r.x, 0.0)).rgb - texture2D(tDiffuse, vUv - vec2(r.x, 0.0)).rgb;
      vec3 gy = texture2D(tDiffuse, vUv + vec2(0.0, r.y)).rgb - texture2D(tDiffuse, vUv - vec2(0.0, r.y)).rgb;
      line = max(line, smoothstep(0.1, 0.42, sqrt(dot(gx, gx) + dot(gy, gy))) * 0.9);
      // Colour shades too: a red petal is darker than the cloth it is on.
      shade += (max(paint.r, max(paint.g, paint.b)) - min(paint.r, min(paint.g, paint.b))) * smoothstep(0.35, 0.7, l) * (0.25 + 0.5 * h) * 0.75;
      shade = max(shade, line * (0.6 + 0.5 * tooth)) * set_press;
      // In colour: every place takes some of its own pencil, the light ones too.
      shade = max(shade, set_crayon * (0.3 + 0.55 * h) * (0.55 + 0.6 * tooth));
      vec3 point = mix(vec3(0.17, 0.155, 0.165), saturate3(paint.rgb, 1.7) * 0.92, set_crayon);
      vec3 paper = vec3(0.965, 0.941, 0.882) * (0.975 + 0.04 * tooth);
      vec3 c = mix(paper, point, clamp(shade, 0.0, 0.94));
      c = mix(c, plain, (1.0 - paint.a) * fabric);
      gl_FragColor = vec4(c, 1.0);
    }`,
  },
};

for (const [name, look] of Object.entries(CRAFT_LOOKS))
  LOOKS[name] = { ...look, main: CRAFT + look.main, guides: true };

export const STYLES = Object.keys(LOOKS);

const shader = (fragmentShader, uniforms) =>
  new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

/** A look's shader with its sliders (STYLE_SET) declared, and the two every style has laid over what it paints. */
const withSliders = (name, main) => /* glsl */ `
  ${COMMON}
  uniform float ${Object.keys(STYLE_SET[name])
    .map((k) => `set_${k}`)
    .join(', ')};
  ${main.replace('void main()', 'void paintIt()')}
  void main() {
    paintIt();
    gl_FragColor.rgb = mix(texture2D(tPlain, vUv).rgb, saturate3(gl_FragColor.rgb, set_colour), set_strength);
  }`;

/** The pass for the style `name` (a key of LOOKS). setView(camera) each frame, before it draws. */
export class RestylePass extends Pass {
  constructor(name) {
    super();
    const look = LOOKS[name];
    this.radius = look.radius;
    this.guides = !!look.guides; // it reads the outline's buffers (setGuides)
    const target = (type) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false });
    this.flow = [target(THREE.HalfFloatType), target(THREE.HalfFloatType)];
    this.strokes = target(THREE.UnsignedByteType);
    this.hairs = look.hair ? target(THREE.UnsignedByteType) : null;
    const V = () => new THREE.Vector2(1, 1);
    const flow = this.flow[0].texture;
    this.materials = {
      flow: shader(FLOW, { tDiffuse: null, px: V() }),
      blur: shader(BLUR, { tDiffuse: null, step1: V() }),
      strokes: shader(STROKES, { tDiffuse: null, tFlow: flow, px: V(), radius: look.radius }),
      look: shader(withSliders(name, look.main), {
        tDiffuse: this.strokes.texture,
        tPlain: null,
        tFlow: flow,
        tHairs: this.hairs?.texture ?? null,
        tNoise: fieldNoiseTexture(),
        px: V(),
        resolution: V(),
        viewRotation: new THREE.Matrix3(),
        focal: 1000,
        scale: 1,
        fabric: 0,
        ...Object.fromEntries(Object.entries(STYLE_SET[name]).map(([k, { start }]) => [`set_${k}`, start])),
        ...(look.guides ? { tEdge: null, tDepth: null, nearFar: V(), eye: new THREE.Vector3(), time: 0 } : {}),
      }),
    };
    if (this.hairs) {
      const u = this.materials.look.uniforms; // shared: the same view
      this.materials.hairs = shader(HAIRS, {});
      this.materials.hairs.uniforms = {
        ...u,
        hair: { value: new THREE.Vector2(...look.hair) },
        tHairs: { value: null },
      };
    }
    this.quad = new FullScreenQuad();
    this.ratio = 1;
    this.size = [1, 1];
    this.zoom = 1; // the Size slider: the marks' size
    this.set(Object.fromEntries(Object.entries(STYLE_SET[name]).map(([k, { start }]) => [k, start])));
    this.still = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  /** The style's sliders (settings/effects.js STYLE_SET). */
  set(values) {
    const u = this.materials.look.uniforms;
    for (const [k, v] of Object.entries(values)) if (u[`set_${k}`]) u[`set_${k}`].value = v;
    u.fabric.value = values.cloth;
    this.zoom = values.size;
    this.fit();
  }

  /** Its buffers at one pixel each while another theme shows; setSize brings them back. */
  rest() {
    for (const t of [...this.flow, this.strokes, this.hairs]) t?.setSize(1, 1);
  }

  setPixelRatio(ratio) {
    this.ratio = ratio;
  }

  fit() {
    const [w, h] = this.size;
    const { flow, strokes, look } = this.materials;
    flow.uniforms.px.value.set(1 / w, 1 / h);
    strokes.uniforms.px.value.set(1 / w, 1 / h);
    strokes.uniforms.radius.value = THREE.MathUtils.clamp(this.radius * this.ratio * this.zoom, 2, 8);
    look.uniforms.px.value.set(1 / w, 1 / h);
    look.uniforms.resolution.value.set(w, h);
    look.uniforms.scale.value = this.ratio * this.zoom;
  }

  setSize(w, h) {
    const half = [Math.max(1, w >> 1), Math.max(1, h >> 1)];
    for (const t of this.flow) t.setSize(...half);
    this.strokes.setSize(w, h);
    this.hairs?.setSize(w, h);
    this.size = [w, h];
    this.fit();
  }

  /** The outline's edge buffer (alpha: the part) and its depth. */
  setGuides(edge, depth) {
    const u = this.materials.look.uniforms;
    u.tEdge.value = edge;
    u.tDepth.value = depth;
  }

  setView(camera) {
    const u = this.materials.look.uniforms;
    u.eye?.value.setFromMatrixPosition(camera.matrixWorld);
    u.nearFar?.value.set(camera.near, camera.far);
    setViewField(u, camera, u.resolution.value.y);
  }

  render(renderer, writeBuffer, readBuffer, dt = 0) {
    const { time } = this.materials.look.uniforms;
    if (time && !this.still) time.value = (time.value + dt) % 4096;
    const { flow, blur, strokes, look } = this.materials;
    const draw = (material, target) => {
      this.quad.material = material;
      renderer.setRenderTarget(target);
      this.quad.render(renderer);
    };
    flow.uniforms.tDiffuse.value = readBuffer.texture;
    draw(flow, this.flow[0]);
    const [a, b] = this.flow;
    blur.uniforms.tDiffuse.value = a.texture;
    blur.uniforms.step1.value.set(1 / a.width, 0);
    draw(blur, b);
    blur.uniforms.tDiffuse.value = b.texture;
    blur.uniforms.step1.value.set(0, 1 / a.height);
    draw(blur, a);
    strokes.uniforms.tDiffuse.value = readBuffer.texture;
    draw(strokes, this.strokes);
    look.uniforms.tPlain.value = readBuffer.texture;
    if (this.hairs) draw(this.materials.hairs, this.hairs);
    draw(look, this.renderToScreen ? null : writeBuffer);
  }

  dispose() {
    for (const t of [...this.flow, this.strokes, this.hairs]) t?.dispose();
    for (const m of Object.values(this.materials)) m.dispose();
    this.quad.dispose();
  }
}
