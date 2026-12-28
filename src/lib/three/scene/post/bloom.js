// Glow on the bright parts only (the user, round 2 of the god rays: bright white beams that "make
// things really white/bright"). After .claude/skills/threejs-bloom: bloom is the eye's and the
// lens's answer to very bright light, so it works on the scene's linear light before the tone map,
// with its threshold judged on exposed values (what will show as near white), and adds back before
// the tone map, so a glow over a bright part rolls off to white with it instead of greying.
// Only what is brighter than the threshold glows: the beams' white cores, the sun patches, the
// curtains with the sun behind them. The view outside (its pixels carry scene/style/mix.js's mark) is
// left out unless `outside` says otherwise: the sky is bright everywhere and would haze the
// window (the user's "no haze").
// The blur is the usual pyramid (the Call of Duty way, Jimenez 2014), in quarter steps: the bright
// parts at a quarter size, quartered again and again with a 4-tap box (four bilinear reads, 4 x 4
// pixels), then built back up with a 3 x 3 tent, each level adding the one below (fewer levels than
// halving: 6 draws, not 12; the user, 2026-12-16: "draws need to go under 150"); the number of
// levels follows the screen height, so the glow's size on screen does not change with resolution. The alpha marks (the outside, the fabrics) pass through.
// The Look panel's "Glow" slider sets its strength (0: the pass is skipped). Every number is a
// design choice.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { OUTSIDE_ALPHA } from '../style/mix.js';
import { fullScreenMaterial } from './fullScreen.js';
import { NO_BEAMS } from './sunRays.js';

export const BLOOM = {
  threshold: 0.6, // exposed linear light, luminance: brighter than this glows (the sun patches and the beams; lit walls stay under it)
  knee: 0.5, // the soft start, a share of the threshold
  strength: 0.6, // the glow added (at the slider's middle)
  spread: 0.85, // how much each wider level adds: higher, a wider glow
  smallest: 14, // px: the smallest level's height, which sets how many levels
  step: 2, // each level this many times smaller across (2 x 2 pixels a box; 4 with quality.js glowSteps 'quarters'): a power of 2
  outside: 0, // the view outside's share (0: none)
};

const extractShader = (beams) => /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 texel; // the source's
  uniform float threshold, knee, exposure, outsideAlpha, outside;
  varying vec2 vUv;
  ${beams}
  vec3 bright(vec2 uv) {
    vec4 c = texture2D(tDiffuse, uv);
    c.rgb += sunBeams(uv); // not in the picture yet (finish.js)
    float out_ = 1.0 - smoothstep(0.004, 0.008, abs(c.a - outsideAlpha)); // 1 on the view outside
    float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)) * exposure;
    float k = threshold * knee;
    float s = clamp(l - threshold + k, 0.0, 2.0 * k);
    s = s * s / (4.0 * k + 1e-5);
    return c.rgb * (max(s, l - threshold) / max(l, 1e-5)) * mix(1.0, outside, out_);
  }
  void main() {
    // Four bilinear taps over the box it shrinks (2 x 2, or 4 x 4 in quarter steps; no single bright
    // pixel flickers in and out).
    vec2 h = texel;
    gl_FragColor = vec4(0.25 * (bright(vUv + vec2(-h.x, -h.y)) + bright(vUv + vec2(h.x, -h.y)) + bright(vUv + vec2(-h.x, h.y)) + bright(vUv + h)), 1.0);
  }`;

const DOWN = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 texel; // the source's
  varying vec2 vUv;
  void main() {
    vec2 h = texel;
    gl_FragColor = vec4(0.25 * (texture2D(tDiffuse, vUv + vec2(-h.x, -h.y)).rgb + texture2D(tDiffuse, vUv + vec2(h.x, -h.y)).rgb
      + texture2D(tDiffuse, vUv + vec2(-h.x, h.y)).rgb + texture2D(tDiffuse, vUv + h).rgb), 1.0);
  }`;

const UP = /* glsl */ `
  uniform sampler2D tDiffuse; // the level below, built up
  uniform sampler2D tLevel; // this level, down
  uniform vec2 texel; // the level below's
  uniform float spread;
  varying vec2 vUv;
  void main() {
    vec2 h = texel;
    vec3 t = 4.0 * texture2D(tDiffuse, vUv).rgb
      + 2.0 * (texture2D(tDiffuse, vUv + vec2(h.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(h.x, 0.0)).rgb
             + texture2D(tDiffuse, vUv + vec2(0.0, h.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, h.y)).rgb)
      + texture2D(tDiffuse, vUv + h).rgb + texture2D(tDiffuse, vUv - h).rgb
      + texture2D(tDiffuse, vUv + vec2(h.x, -h.y)).rgb + texture2D(tDiffuse, vUv + vec2(-h.x, h.y)).rgb;
    gl_FragColor = vec4(texture2D(tLevel, vUv).rgb + spread * t / 16.0, 1.0);
  }`;

/** GLSL: `vec3 glow(vec2 uv)`, the glow's light at a point of the picture. */
const GLOW = /* glsl */ `
  uniform sampler2D tBloom;
  uniform float bloomStrength;
  vec3 glow(vec2 uv) { return bloomStrength * texture2D(tBloom, uv).rgb; }`;
/** The same with no glow (the clay theme, off=bloom). */
export const NO_GLOW = { glsl: 'vec3 glow(vec2 uv) { return vec3(0.0); }', uniforms: {} };

/**
 * The glow (see the top). `beams`: the sun beams' light, which glows too (sunRays.js). Returns { pass (works
 * the glow out), glow (its light, for finish.js: GLOW and its uniforms), setAmount(a) (the slider: 0..1, 0.5
 * the designed look; 0 skips it), setExposure(e) }.
 */
export function createBloom({ step = BLOOM.step, beams = NO_BEAMS } = {}) {
  const B = { ...BLOOM, step };
  const tap = step / 4; // the taps' offset in pixels of the level read: half the box across, less the bilinear pair
  const extract = fullScreenMaterial(extractShader(beams.glsl), {
    ...beams.uniforms,
    tDiffuse: { value: null },
    texel: { value: new THREE.Vector2() },
    threshold: { value: B.threshold },
    knee: { value: B.knee },
    exposure: { value: 1 },
    outsideAlpha: { value: OUTSIDE_ALPHA },
    outside: { value: B.outside },
  });
  const down = fullScreenMaterial(DOWN, { tDiffuse: { value: null }, texel: { value: new THREE.Vector2() } });
  const up = fullScreenMaterial(UP, {
    tDiffuse: { value: null },
    tLevel: { value: null },
    texel: { value: new THREE.Vector2() },
    spread: { value: 0 },
  });
  const glow = { glsl: GLOW, uniforms: { tBloom: { value: null }, bloomStrength: { value: 0 } } };
  const quad = new FullScreenQuad(extract);
  const target = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  let downs = [];
  let ups = [];
  let strength = 0;
  // The levels add up to about 1 + spread + spread^2 ...: divided out, so the strength is the
  // glow's own share whatever the number of levels.
  // A level a quarter across stands for two halvings: its share is spread squared.
  const spread = B.spread ** Math.log2(B.step);
  up.uniforms.spread.value = spread;
  const norm = () => (1 - spread) / (1 - spread ** Math.max(1, downs.length));

  const draw = (renderer, material, out) => {
    quad.material = material;
    renderer.setRenderTarget(out);
    quad.render(renderer);
  };

  const pass = new (class extends Pass {
    needsSwap = false; // the picture goes on as it is: finish.js adds the glow
    setSize(w, h) {
      for (const t of [...downs, ...ups]) t.dispose();
      // As deep as halving down to `smallest` went, in quarter steps (the widest glow the same).
      // (Halving: down to `smallest` or just above, as designed; quartering: the nearest to it.)
      const depth = Math.log2(h / B.step / B.smallest) / Math.log2(B.step);
      const levels = Math.max(1, (B.step > 2 ? Math.round(depth) : Math.floor(depth)) + 1);
      downs = [];
      for (let i = 0; i < levels; i++) {
        const t = target();
        t.setSize(Math.max(1, Math.round(w / B.step ** (i + 1))), Math.max(1, Math.round(h / B.step ** (i + 1))));
        t.texture.name = `glow ${i}`;
        downs.push(t);
      }
      ups = downs.slice(0, -1).map((d) => {
        const t = target();
        t.setSize(d.width, d.height);
        return t;
      });
    }
    render(renderer, writeBuffer, readBuffer) {
      const src = readBuffer.texture;
      extract.uniforms.tDiffuse.value = src;
      extract.uniforms.texel.value.set(tap / readBuffer.width, tap / readBuffer.height);
      draw(renderer, extract, downs[0]);
      for (let i = 1; i < downs.length; i++) {
        down.uniforms.tDiffuse.value = downs[i - 1].texture;
        down.uniforms.texel.value.set(tap / downs[i - 1].width, tap / downs[i - 1].height);
        draw(renderer, down, downs[i]);
      }
      let below = downs.at(-1);
      for (let i = downs.length - 2; i >= 0; i--) {
        up.uniforms.tDiffuse.value = below.texture;
        up.uniforms.tLevel.value = downs[i].texture;
        up.uniforms.texel.value.set(1 / below.width, 1 / below.height);
        draw(renderer, up, ups[i]);
        below = ups[i];
      }
      glow.uniforms.tBloom.value = below.texture;
      glow.uniforms.bloomStrength.value = strength * norm();
    }
    dispose() {
      for (const t of [...downs, ...ups]) t.dispose();
      for (const m of [extract, down, up]) m.dispose();
      quad.dispose();
    }
  })();

  return {
    pass,
    glow,
    setAmount(a) {
      strength = B.strength * THREE.MathUtils.clamp(a, 0, 1) * 2;
      pass.enabled = strength > 0;
      if (!pass.enabled) glow.uniforms.bloomStrength.value = 0;
    },
    setExposure(e) {
      extract.uniforms.exposure.value = e;
    },
  };
}
