// The flood as a pass over the finished scene (post/post.js puts it before the glow and the tone
// map). The water is not a mesh: each pixel's ray is followed from the eye through one level sheet
// of water, inside the house and out, so the eye may be over it, under it or half in it.
//   murk       half size: the light the water itself gives along the ray, marched. Daylight fades
//              into the room from its windows; the sun reaches in where its shadow map says it does,
//              cut into shafts by the waves above.
//   water      full size: what stands in the water loses its colour with distance and carries the
//              ripples of light; the surface bends what is behind it and mirrors the room (marched
//              through the picture's own depth, then a plain guess at the room); from below, past
//              the angle where water turns into a mirror, it does.
//   depth      a copy of the scene's depth, taken right after the scene is drawn.
//   motes      specks and bubbles (motes.js), drawn over it.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SUN_LIT_GLSL, sunShadowUniforms } from '../post/sunRays.js';
import { PLAN } from '../world/plan.js';
import { FLOOD } from './settings.js';

const f = (n) => n.toFixed(4);
const v3 = (a) => `vec3(${a.map(f).join(', ')})`;
const R = PLAN.room;
const MURK_SCALE = 0.5;
const VERTEX = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** What both passes share: where a pixel is, the water's height, slope and light. */
export const WATER_GLSL = /* glsl */ `
  precision highp float;
  precision highp sampler2DShadow;
  uniform sampler2D tDepth, tWaves, tCaustics;
  uniform mat4 projectionInverse, cameraWorld;
  uniform float level, time, front, appear;
  uniform vec3 day, sunColour, toSun;
  varying vec2 vUv;
  ${SUN_LIT_GLSL}
  const vec3 LOSS = ${v3(FLOOD.loss)};
  const vec3 GLOW = ${v3(FLOOD.glow)};
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  vec3 placeAt(vec2 uv, float d) {
    vec4 v = projectionInverse * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    return (cameraWorld * vec4(v.xyz / v.w, 1.0)).xyz;
  }
  // 1 in the room, 0 outside its walls.
  float indoors(vec3 p) {
    return smoothstep(${f(R.z0 - 0.12)}, ${f(R.z0 + 0.05)}, p.z) * step(p.z, ${f(R.z1 + 0.1)}) * step(${f(R.x0 - 0.1)}, p.x) * step(p.x, ${f(R.x1 + 0.1)});
  }
  vec4 wavesAt(vec2 p, float far) {
    float lod = log2(1.0 + far * 0.35);
    vec4 a = textureLod(tWaves, p / ${f(FLOOD.tile)}, lod);
    vec4 b = textureLod(tWaves, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / ${f(FLOOD.tile * 3.7)} + 0.37, lod);
    b.yz = vec2(0.8 * b.y + 0.6 * b.z, -0.6 * b.y + 0.8 * b.z);
    return a * 0.55 + b * vec4(1.6, 0.55, 0.55, 0.0);
  }
  // The water's height over its level, and its slope.
  vec3 surface(vec2 p, float far) {
    vec4 w = wavesAt(p, far);
    float a = dot(p, vec2(0.9, 1.7)) + time * 0.9, b = dot(p, vec2(-1.6, 0.7)) + time * 0.63;
    float s = ${f(FLOOD.swell)};
    return vec3(w.x + s * (sin(a) + 0.7 * sin(b)),
      w.yz + s * (vec2(0.9, 1.7) * cos(a) + 0.7 * vec2(-1.6, 0.7) * cos(b)));
  }
  // The ripples of light at a point: as the waves over it throw them, down the sun's way in water.
  vec3 ripples(vec3 p, vec3 n, float far) {
    // Slanted, so that no wall lies along the light and smears it.
    vec2 q = p.xz + (level - p.y) * vec2(0.38, 0.62) * (1.0 - 0.4 * abs(n.y));
    float lod = log2(1.0 + far * 0.4);
    vec3 a = textureLod(tCaustics, q / ${f(FLOOD.tile)}, lod).rgb;
    vec3 b = textureLod(tCaustics, vec2(q.x * 0.6 - q.y * 0.8, q.x * 0.8 + q.y * 0.6) / ${f(FLOOD.tile * 1.7)} + 0.21, lod).rgb;
    return min(a, b * 1.15) * 0.75 + 0.25 * a * b;
  }
  // The daylight standing in the water at p.
  vec3 murkAt(vec3 p, float room) {
    float deep = max(level - p.y, 0.0);
    float into = exp(-max(p.z - ${f(R.z0)}, 0.0) / ${f(FLOOD.outward)});
    float side = exp(-length(p - vec3(${f(R.x1)}, 1.2, ${f((PLAN.sideWindow.z0 + PLAN.sideWindow.z1) / 2)})) / 1.1); // by the side window
    return day * GLOW * mix(exp(-deep * 0.1), ${f(FLOOD.indoors)} * (0.45 + 1.5 * into + 0.9 * side), room);
  }
  // Whether the water has got to p yet: outside always; in the room, behind the running front.
  float reached(vec3 p) {
    float edge = 0.28 * sin(p.x * 2.1 + 1.3) + 0.16 * sin(p.x * 5.3 + time * 1.7) + 0.05 * sin(p.x * 13.0 - time * 2.9);
    return mix(1.0, 1.0 - smoothstep(front - 0.05, front + 0.05, p.z - ${f(R.z0)} + edge), indoors(p));
  }
  // The part of the ray under water: x where it starts, y where it ends (y <= x: none), z 1 when the
  // eye is under, w where the ray crosses the surface (-1: it does not, before what it hits).
  vec4 wet(vec3 eye, vec3 way, float far) {
    vec3 lens = eye + way * 0.12;
    float over = lens.y - level - surface(lens.xz, 0.0).x;
    float under = step(over, 0.0);
    float cross = -1.0;
    if (abs(way.y) > 1e-4) {
      float t = (level - eye.y) / way.y;
      for (int i = 0; i < 3; i++) {
        if (t <= 0.0 || t > 400.0) break;
        vec3 p = eye + way * t;
        t = (level + surface(p.xz, t).x * smoothstep(60.0, 5.0, t) - eye.y) / way.y;
      }
      if (t > 0.0 && t < far) cross = t;
    }
    if (under > 0.5) return vec4(0.0, cross > 0.0 && way.y > 0.0 ? cross : far, 1.0, way.y > 0.0 ? cross : -1.0);
    if (way.y > 0.0 || cross < 0.0) return vec4(0.0, 0.0, 0.0, -1.0);
    if (reached(eye + way * cross) < 0.5) return vec4(0.0, 0.0, 0.0, -1.0);
    return vec4(cross, far, 0.0, cross);
  }
`;

const MURK = /* glsl */ `
  ${WATER_GLSL}
  #define STEPS 22
  void main() {
    vec3 eye = cameraWorld[3].xyz;
    vec3 end = placeAt(vUv, texture2D(tDepth, vUv).x);
    vec3 way = end - eye;
    float far = length(way);
    way /= far;
    vec4 w = wet(eye, way, far);
    float a = w.x, b = min(w.y, a + 32.0);
    vec3 sum = vec3(0.0);
    if (b > a) {
      float j = ign(gl_FragCoord.xy);
      float before = 0.0;
      float c = dot(way, toSun);
      float throwOn = 0.35 + 0.85 * pow(max(0.5 + 0.5 * c, 0.0), 4.0); // brighter towards the sun
      for (int i = 0; i < STEPS; i++) {
        float k = (float(i) + 1.0) / float(STEPS);
        float next = (b - a) * mix(k, k * k, 0.6);
        float t = a + mix(before, next, j);
        vec3 p = eye + way * t;
        float room = indoors(p);
        vec3 light = murkAt(p, room) * LOSS.g;
        float sun = room > 0.5 ? sunLit(p) : 0.16;
        if (sun > 0.0) {
          // The waves over the point, looked up along the sun: that is what cuts the shafts.
          vec2 q = p.xz + (level - p.y) * toSun.xz / max(toSun.y, 0.45) * 0.72;
          float cut = textureLod(tCaustics, q / ${f(FLOOD.tile * 1.35)}, 1.5).g;
          light += sunColour * ${v3([0.55, 0.95, 0.85])} * ${f(FLOOD.beams)} * throwOn * sun * mix(0.25, 1.3, smoothstep(0.45, 1.9, cut)) * exp(-(level - p.y) * 0.16);
        }
        sum += light * exp(-LOSS * (t - a)) * (next - before);
        before = next;
      }
    }
    gl_FragColor = vec4(sum, 1.0);
  }`;

const windows = PLAN.backWindows
  .map(
    (w) =>
      `smoothstep(${f(w.x0 - 0.08)}, ${f(w.x0 + 0.08)}, h.x) * smoothstep(${f(w.x1 + 0.08)}, ${f(w.x1 - 0.08)}, h.x)`,
  )
  .join(' + ');

const WATER = /* glsl */ `
  ${WATER_GLSL}
  uniform sampler2D tDiffuse, tMurk;
  uniform mat4 viewProjection;
  uniform vec2 lens; // near, far
  uniform vec2 texel; // the murk's
  uniform vec3 roomTone;
  uniform float rising;
  float metres(float d) { return lens.x * lens.y / (lens.y - d * (lens.y - lens.x)); }
  // The murk, from the half-size picture: its neighbours as far as they are at this depth.
  vec3 murk(vec2 uv, float d) {
    vec3 sum = vec3(0.0);
    float all = 0.0;
    float here = metres(d);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
      vec2 at = uv + vec2(x, y) * texel * 1.2;
      float w = 1.0 / (0.02 + abs(metres(texture2D(tDepth, at).x) - here) / here);
      sum += texture2D(tMurk, at).rgb * w;
      all += w;
    }
    return sum / all;
  }
  // What a mirrored ray meets: first in the picture itself, else a plain idea of the place.
  vec3 guess(vec3 o, vec3 way) {
    if (indoors(o) < 0.5) return day * mix(0.55, 0.85, clamp(way.y * 2.0, 0.0, 1.0));
    vec3 inv = 1.0 / (way + vec3(1e-5));
    vec3 far = max((${v3([R.x0, 0, R.z0])} - o) * inv, (${v3([R.x1, R.top, R.z1])} - o) * inv);
    float t = min(far.x, min(far.y, far.z));
    vec3 h = o + way * t;
    float pane = step(h.z, ${f(R.z0 + 0.05)}) * (${windows}) * smoothstep(0.9, 1.2, h.y) * smoothstep(2.3, 2.1, h.y);
    return mix(roomTone, day * 0.6, pane);
  }
  vec3 mirrored(vec3 o, vec3 way) {
    vec3 other = guess(o, way);
    float t = 0.04, step_ = 0.07;
    for (int i = 0; i < 24; i++) {
      t += step_;
      step_ *= 1.17;
      vec4 c = viewProjection * vec4(o + way * t, 1.0);
      if (c.w <= 0.0) break;
      vec2 uv = c.xy / c.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
      float there = metres(texture2D(tDepth, uv).x);
      float past = c.w - there;
      if (past > 0.0 && past < step_ * 1.6 + 0.1) {
        // Between this step and the last: closer in, so the image has no steps of its own.
        float lo = t - step_ / 1.17, hi = t;
        for (int k = 0; k < 6; k++) {
          float at = 0.5 * (lo + hi);
          c = viewProjection * vec4(o + way * at, 1.0);
          vec2 u2 = c.xy / c.w * 0.5 + 0.5;
          if (c.w > metres(texture2D(tDepth, u2).x)) { hi = at; uv = u2; past = c.w - metres(texture2D(tDepth, u2).x); }
          else lo = at;
        }
        if (past > 0.12 + 0.03 * t) continue; // it went by behind that
        vec2 e = min(uv, 1.0 - uv);
        return mix(other, texture2D(tDiffuse, uv).rgb, smoothstep(0.0, 0.08, min(e.x, e.y)));
      }
    }
    return other;
  }
  vec3 normalAt(vec3 p) {
    vec3 n = cross(dFdx(p), dFdy(p));
    return n / max(length(n), 1e-9);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), g = fract(p);
    g = g * g * (3.0 - 2.0 * g);
    #define H(o) fract(sin(dot(i + o, vec2(127.1, 311.7))) * 43758.5453)
    return mix(mix(H(vec2(0.0)), H(vec2(1.0, 0.0)), g.x), mix(H(vec2(0.0, 1.0)), H(vec2(1.0)), g.x), g.y);
  }
  // A thing standing in the water, lit by the ripples.
  vec3 lit(vec3 c, vec3 p, vec3 n, float far) {
    if (p.y > level) return c;
    float near = smoothstep(26.0, 6.0, far);
    vec3 r = ripples(p, n, far);
    float room = indoors(p);
    float sun = room > 0.5 ? sunLit(p + n * 0.02) : 0.5;
    float some = ${f(FLOOD.caustics.room)} * near * smoothstep(0.0, 0.12, level - p.y) * mix(1.0, 0.55 + 0.45 * smoothstep(1.2, -5.0, p.z), room);
    return c * mix(vec3(1.0), 0.5 + (0.75 + 0.75 * sun) * r, some) + day * GLOW * r * 0.012 * some;
  }
  void main() {
    vec4 plain = texture2D(tDiffuse, vUv);
    float d = texture2D(tDepth, vUv).x;
    vec3 eye = cameraWorld[3].xyz;
    vec3 end = placeAt(vUv, d);
    vec3 n0 = normalAt(end);
    vec3 way = end - eye;
    float far = length(way);
    way /= far;
    if (dot(n0, way) > 0.0) n0 = -n0;
    vec4 w = wet(eye, way, far);
    vec3 col = plain.rgb;
    vec3 fill = murk(vUv, d);
    vec3 open = murkAt(eye, indoors(eye)) ;
    if (w.z > 0.5) {
      if (w.w < 0.0) {
        // Under water, looking at something under water: it wavers a little.
        vec2 waver = vec2(sin(vUv.y * 26.0 + time * 1.3) + sin(vUv.x * 17.0 - time), sin(vUv.x * 23.0 + time * 1.1)) * 0.0009 * smoothstep(0.5, 6.0, far);
        vec2 uv = vUv + waver;
        float du = texture2D(tDepth, uv).x;
        if (abs(metres(du) - metres(d)) > 0.12 * metres(d)) uv = vUv;
        col = lit(texture2D(tDiffuse, uv).rgb, end, n0, far);
        col = col * exp(-LOSS * min(far, 60.0)) + fill;
      } else {
        // Up at the surface from below.
        vec3 p = eye + way * w.w;
        vec3 s = surface(p.xz, w.w);
        vec3 n = normalize(vec3(s.y, -1.0, s.z)); // down, towards the eye
        float c = clamp(-dot(way, n), 0.0, 1.0);
        float k = 1.0 - 1.769 * (1.0 - c * c); // 1.33 squared
        float mirror = 1.0;
        vec3 through = vec3(0.0);
        if (k > 0.0) {
          float co = sqrt(k);
          float rs = (1.33 * c - co) / (1.33 * c + co), rp = (1.33 * co - c) / (1.33 * co + c);
          mirror = clamp(0.5 * (rs * rs + rp * rp), 0.0, 1.0);
          vec2 uv = clamp(vUv + (s.yz * vec2(1.0, -1.0)) * 0.1 / (1.0 + 0.2 * w.w), 0.002, 0.998);
          float du = texture2D(tDepth, uv).x;
          through = texture2D(tDiffuse, placeAt(uv, du).y > level - 0.1 ? uv : vUv).rgb;
          through += day * 0.05 * smoothstep(0.7, 2.6, ripples(p, n, w.w).g); // light dancing in the skin
        }
        vec3 back = mix(mirrored(p + n * 0.02, reflect(way, n)), murkAt(p, indoors(p)), 0.45) + open * 0.15;
        col = mix(through, back, mirror) * exp(-LOSS * min(w.w, 60.0)) + fill;
      }
    } else if (w.w > 0.0) {
      // Down at the surface from over it.
      vec3 p = eye + way * w.w;
      vec3 s = surface(p.xz, w.w);
      float calm = smoothstep(90.0, 8.0, w.w);
      vec3 n = normalize(vec3(-s.y * calm, 1.0, -s.z * calm));
      float deep = far - w.w;
      vec2 uv = clamp(vUv + n.xz * vec2(1.0, -1.0) * 0.12 * smoothstep(0.0, 0.5, deep) / (1.0 + 0.3 * w.w), 0.002, 0.998);
      float du = texture2D(tDepth, uv).x;
      vec3 q = placeAt(uv, du);
      if (q.y > level + 0.02) { uv = vUv; q = end; }
      float len = min(distance(q, p), 40.0);
      vec3 body = lit(texture2D(tDiffuse, uv).rgb, q, n0, w.w + len) * exp(-LOSS * len * 1.15) + fill;
      float c = clamp(-dot(way, n), 0.0, 1.0);
      float mirror = 0.05 + 0.95 * pow(1.0 - c, 4.2); // a little more than water's own, so shallow water shows
      vec3 back = reflect(way, n);
      back.y = abs(back.y);
      vec3 seen = mirrored(p + vec3(0.0, 0.01, 0.0), back);
      float sun = indoors(p) > 0.5 ? sunLit(p) : 1.0;
      seen += sunColour * 5.0 * sun * pow(max(dot(back, toSun), 0.0), 380.0);
      col = mix(body, seen, mirror);
      // Foam: where the water meets something, at the front that runs in, and by the windows as it pours.
      float grain = noise(p.xz * 17.0 + time * 0.6) * 0.6 + noise(p.xz * 41.0 - time * 0.9) * 0.4;
      float room = indoors(p);
      float shore = smoothstep(0.07, 0.0, deep) * 0.7;
      float lead = room * smoothstep(0.75, 0.0, front - (p.z - ${f(R.z0)})) * step(front, ${f(FLOOD.front.reach - 0.1)});
      float pour = room * rising * smoothstep(1.5, 0.1, p.z - ${f(R.z0)}) * smoothstep(1.3, 0.2, level);
      float foam = smoothstep(0.52, 0.8, grain + 0.5 * max(max(shore, lead), pour) - 0.12) * max(max(shore, lead), pour);
      vec3 white = day * mix(0.55, 0.16, room) + sunColour * 0.25 * sun * room;
      col = mix(col, white, clamp(foam, 0.0, 0.85));
      // Far out, the flood takes the haze like everything else there.
      col = mix(col, day * 0.9, smoothstep(60.0, 700.0, w.w) * 0.8);
    }
    // Over the water in the room, its light dances on the walls and the ceiling.
    if (end.y > level && w.w < 0.0 || (w.z > 0.5 && w.w > 0.0)) {
      float up = end.y - level;
      float room = indoors(end - vec3(0.0, 0.0, 0.02));
      if (room > 0.5 && level > 0.02 && up > 0.0) {
        vec2 q = end.xz + up * vec2(0.45, 0.7);
        float r = textureLod(tCaustics, q / ${f(FLOOD.tile * 1.3)}, 0.8 + up).g;
        float k = ${f(FLOOD.caustics.ceiling)} * smoothstep(0.02, 0.3, level) / (0.7 + up) * (0.35 + 0.65 * exp(-(end.z - ${f(R.z0)}) / 3.0));
        col += (plain.rgb * 1.3 + day * 0.012) * k * max(r - 0.8, -0.35) * (w.z > 0.5 ? exp(-LOSS * w.w) * 0.6 : vec3(1.0));
      }
    }
    // The waterline across the eye: a dark lip with a bright edge.
    vec3 glass = eye + way * 0.12;
    float line = (glass.y - level - surface(glass.xz, 0.0).x) / 0.12;
    float in_ = appear * reached(eye + way * 0.12);
    col = mix(col, col * 0.35 + open * 0.6, in_ * smoothstep(0.035, 0.0, abs(line + 0.006)));
    col += day * 0.1 * in_ * smoothstep(0.008, 0.0, abs(line - 0.012));
    gl_FragColor = vec4(mix(plain.rgb, max(col, 0.0), appear), plain.a);
  }`;

const DEPTH = /* glsl */ `precision highp float; uniform highp sampler2D scene; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(scene, vUv).x, 0.0, 0.0, 1.0); }`;

const fullScreen = (fragmentShader, uniforms) =>
  new FullScreenQuad(
    new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false }),
  );

class DepthCopy extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.FloatType,
      format: THREE.RedFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    });
    this.uniforms = { scene: { value: null } };
    this.quad = fullScreen(DEPTH, this.uniforms);
  }
  setSize(w, h) {
    this.target.setSize(w, h);
  }
  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.scene.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
  }
  dispose() {
    this.target.dispose();
    this.quad.material.dispose();
    this.quad.dispose();
  }
}

/**
 * The pass. `waves`: waves.js; `sun`: its light; `after(renderer)`: draws over the water into the
 * bound target (the motes). `uniforms` are shared with whatever else needs the water.
 */
export class WaterPass extends Pass {
  constructor({ camera, sun, waves, after = null }) {
    super();
    this.camera = camera;
    this.after = after;
    this.shadow = sunShadowUniforms(sun);
    this.depth = new DepthCopy(); // its own pass (post/post.js addWater)
    this.murk = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.uniforms = {
      ...this.shadow.uniforms,
      tDepth: { value: this.depth.target.texture },
      tWaves: { value: waves.waves },
      tCaustics: { value: waves.caustics },
      projectionInverse: { value: camera.projectionMatrixInverse },
      cameraWorld: { value: camera.matrixWorld },
      level: { value: -10 },
      time: { value: 0 },
      front: { value: 0 },
      appear: { value: 0 },
      day: { value: new THREE.Color() },
      sunColour: { value: new THREE.Color() },
      toSun: { value: sun.userData.toSun ?? new THREE.Vector3(0, 1, 0) },
      tDiffuse: { value: null },
      tMurk: { value: this.murk.texture },
      viewProjection: { value: new THREE.Matrix4() },
      lens: { value: new THREE.Vector2() },
      texel: { value: new THREE.Vector2() },
      roomTone: { value: new THREE.Color() },
      rising: { value: 0 },
    };
    this.murkQuad = fullScreen(MURK, this.uniforms);
    this.waterQuad = fullScreen(WATER, this.uniforms);
  }
  /** Both passes, on or off. */
  show(on) {
    this.enabled = this.depth.enabled = on;
  }
  setSize(w, h) {
    this.murk.setSize(Math.max(1, Math.round(w * MURK_SCALE)), Math.max(1, Math.round(h * MURK_SCALE)));
    this.uniforms.texel.value.set(1 / this.murk.width, 1 / this.murk.height);
  }
  render(renderer, writeBuffer, readBuffer) {
    const U = this.uniforms;
    this.shadow.update();
    U.tDiffuse.value = readBuffer.texture;
    U.lens.value.set(this.camera.near, this.camera.far);
    U.viewProjection.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    renderer.setRenderTarget(this.murk);
    this.murkQuad.render(renderer);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.waterQuad.render(renderer);
    this.after?.(renderer);
  }
  dispose() {
    this.depth.dispose();
    for (const q of [this.murkQuad, this.waterQuad]) {
      q.material.dispose();
      q.dispose();
    }
    this.murk.dispose();
  }
}
