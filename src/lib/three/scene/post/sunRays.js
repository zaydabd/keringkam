// Sun rays (the user, 2026-12-05: "okay lets start with the god rays", then picked the anime
// window shafts, "it should also catch the shadows and particles from the wind"): beams of sun in
// the room's air, from the back windows down to the patches of sun on the boards.
// The way of Cortiz's "Stylized Components" God Rays (github.com/cortiz2894/stylized-components,
// WindowShaftsPass, MIT): for each pixel, walk the camera's ray through the room's air (clipped to
// the room's box, so the view outside gets none: no haze) up to what the pixel shows (the scene's
// depth), and at each step ask whether that point sees the sun. The sum is the lit air in front of
// the pixel, which is all a shaft is. Here "sees the sun" is the sun's own shadow map (the same one
// that cuts the patches on the floor), so the window bars, the lattice, the curtains and the plants
// in the windows cut the beams just as they cut the patches. Each pixel starts its
// steps at one of 16 offsets, laid out in a 4 x 4 square that repeats, and a blur of exactly 4 x 4
// takes in all 16 at every pixel, so the steps leave no pattern (the user, 2026-12-23: "can you fix
// the artifact on the ray here?": gradient noise under a thinner blur left diagonal stripes).
// Painterly touches after Cyanilux's god rays breakdown: soft streaks along the light (noise in the
// plane across the beam), and the beams fade as they come into the room.
// Drawn at half size, added in linear light before the watercolour, so the beams take the paper
// like the rest. The Look panel's "Sun rays" slider sets their strength (0: both passes skipped).
// White-hot beams (the user, round 2: "i want to have bright white kind of beams", "it should make
// things really white/bright"; they bleach by light, not by a grade): air throws sunlight mostly
// forward (the Henyey-Greenstein phase, as in Heckel's "On Shaping Light"), so beams grow much
// brighter as you look toward the sun; and the light's colour runs from pale cream in thin air to
// near white where the lit air is deep, so the cores burn white and the tone map's roll-off does
// the rest. Every number is a design choice.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { PLAN } from '../world/plan.js';
import { sunTint, onSun } from '../settings/timeOfDay.js';

export const SUN_RAYS = {
  scale: 0.5, // the march's buffer, times the drawing buffer a side
  steps: 40, // samples along each ray through the room
  // light a metre of lit air gives, times the sun's (at the slider's middle), seen at the reference
  // angle; 0.18 until the user asked for subtler beams (2026-12-06)
  strength: 0.11,
  // The thin beams pale cream, the cores white (the user, 2026-12-05: the beams "still look brown"):
  // the colour of sunlight scattered by dust is the sun's own (Mie scattering is white); the gold
  // they had read as brown over the dark wood. They are added after the watercolour's pigment, so
  // its warm wash no longer tints them either (post/post.js).
  colour: '#ffe8d0', // thin beams' pale cream, times the sun's strength
  white: '#fff4e6', // the deep cores' white (a touch warm: the tone map rolls off the warm wood under it, so plain white reads cool)
  whiteFrom: [0.15, 0.8], // m of lit air (after the phase): cream below the first, white above the second
  phase: { g: 0.55, iso: 0.2, ref: 0.66, max: 1.6 }, // forward throw; the share thrown evenly; cos(angle to the sun) the strength is set at (the seat looking ahead); the most it multiplies by (low: with the sun in the window view early and late, more turned the room air between the eye and the window into a haze)
  fade: 3, // m along the light: the beams fade as they come in from the window wall
  start: 0.4, // m: no beam this close to the eye (fades in to 1 m)
  inset: 0.03, // m inside the walls, floor and ceiling
  streaks: { amount: 0.85, scale: 7, drift: 0.04 }, // share of the light the streaks take, streaks a metre, m/s they slide
};

/**
 * GLSL: `float sunLit(vec3 p)`, 1 where the world point p sees the sun, 0 in its shadow (the sun's
 * shadow map, compared by the hardware, 2 x 2 filtered); 0 outside the map. Its uniforms:
 * sunShadowUniforms.
 */
export const SUN_LIT_GLSL = /* glsl */ `
  uniform sampler2DShadow sunShadow;
  uniform mat4 sunMatrix;
  uniform float sunBias;
  float sunLit(vec3 p) {
    vec4 s = sunMatrix * vec4(p, 1.0);
    vec3 c = s.xyz / s.w;
    if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 0.0;
    return texture(sunShadow, vec3(c.xy, c.z + sunBias));
  }
`;

/**
 * The uniforms of SUN_LIT_GLSL for the light `sun`, and update(), which hands them the shadow map
 * once three.js has made it (on the first shadow draw).
 */
export function sunShadowUniforms(sun) {
  const uniforms = {
    sunShadow: { value: null },
    sunMatrix: { value: sun.shadow.matrix },
    sunBias: { value: sun.shadow.bias },
  };
  return {
    uniforms,
    /** Whether the map is there yet. */
    update() {
      uniforms.sunShadow.value = sun.shadow.map?.depthTexture ?? null;
      return !!uniforms.sunShadow.value;
    },
  };
}

const MARCH = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    precision highp sampler2DShadow;
    #define STEPS ${SUN_RAYS.steps}
    uniform sampler2D tDepth;
    uniform mat4 projectionInverse;
    uniform mat4 cameraWorld;
    uniform vec3 roomMin;
    uniform vec3 roomMax;
    uniform vec3 toSun;
    uniform vec4 phase; // g, iso share, 1 / the phase at the reference angle, max
    uniform float wallZ;
    uniform float intoRoom; // 1 / the light's travel along z a metre
    uniform float fade;
    uniform float start;
    uniform vec3 acrossU;
    uniform vec3 acrossV;
    uniform vec3 streaks; // amount, scale, drift
    uniform float time;
    varying vec2 vUv;
    ${SUN_LIT_GLSL}

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
    }
    // Streaks along the light: noise in the plane across the beam, so each value runs the beam's length.
    float streak(vec3 p) {
      vec2 q = vec2(dot(p, acrossU), dot(p, acrossV)) * streaks.y + vec2(time * streaks.z * streaks.y, 0.0);
      float n = 0.65 * noise(q * vec2(1.0, 0.35)) + 0.35 * noise(q * vec2(2.3, 0.8) + 7.1);
      return 1.0 - streaks.x + streaks.x * smoothstep(0.35, 0.75, n) * 1.8;
    }

    // The 4 x 4 Bayer square: 16 even offsets in 0..1, one a pixel. BLUR averages the whole square.
    float bayer2(vec2 p) { p = floor(p); return fract(p.x * 0.5 + p.y * p.y * 0.75); }
    float bayer4(vec2 p) { return bayer2(p * 0.5) * 0.25 + bayer2(p) + 1.0 / 32.0; }

    // Henyey-Greenstein (unnormalised; the 1/4pi cancels in the ratio), with an even share.
    float hg(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }

    void main() {
      float d = texture2D(tDepth, vUv).x;
      vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      vec3 end = (cameraWorld * vec4(v.xyz / v.w, 1.0)).xyz;
      vec3 ro = cameraWorld[3].xyz;
      vec3 rd = end - ro;
      float far = length(rd);
      rd /= far;
      // The ray's stretch inside the room's box, up to what this pixel shows.
      vec3 inv = 1.0 / rd;
      vec3 t0 = (roomMin - ro) * inv, t1 = (roomMax - ro) * inv;
      vec3 lo = min(t0, t1), hi = max(t0, t1);
      float a = max(max(max(lo.x, lo.y), lo.z), start);
      float b = min(min(min(hi.x, hi.y), hi.z), far);
      if (b <= a) { gl_FragColor = vec4(0.0); return; }
      float ph = min(mix(hg(dot(rd, toSun), phase.x), 1.0, phase.y) * phase.z, phase.w);
      float dt = (b - a) / float(STEPS);
      float j = bayer4(gl_FragCoord.xy);
      float sum = 0.0;
      for (int i = 0; i < STEPS; i++) {
        float t = a + (float(i) + j) * dt;
        vec3 p = ro + rd * t;
        float lit = sunLit(p);
        if (lit <= 0.0) continue;
        float into = max(p.z - wallZ, 0.0) * intoRoom; // m the light has come into the room
        sum += lit * exp(-into / fade) * streak(p) * smoothstep(start, start + 0.6, t);
      }
      gl_FragColor = vec4(sum * dt * ph, 0.0, 0.0, 1.0); // m of lit air, times the phase
    }`,
};

// The mean of 4 x 4 march texels, one whole Bayer square: four taps, each between four texels. The
// square is centred half a texel up and right of the pixel; ADD takes that back.
const BLUR = {
  vertexShader: MARCH.vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tRays;
    uniform vec2 texel; // one march texel in uv
    varying vec2 vUv;
    void main() {
      vec2 a = vUv - 0.5 * texel, b = vUv + 1.5 * texel;
      float r = texture2D(tRays, a).r + texture2D(tRays, vec2(b.x, a.y)).r
        + texture2D(tRays, vec2(a.x, b.y)).r + texture2D(tRays, b).r;
      gl_FragColor = vec4(0.25 * r, 0.0, 0.0, 1.0);
    }`,
};

const ADD = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tRays;
    uniform vec2 texel; // one march texel in uv
    uniform vec3 gold;
    uniform vec3 white;
    uniform vec2 whiteFrom;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float r = texture2D(tRays, vUv - 0.5 * texel).r; // BLUR's half texel taken back
      vec3 tint = mix(gold, white, smoothstep(whiteFrom.x, whiteFrom.y, r)); // thin air cream, deep cores white
      gl_FragColor = vec4(c.rgb + tint * r, c.a); // alpha marks the outside and the fabrics for later passes: kept
    }`,
};

/**
 * The sun rays for the scene drawn by `camera`, lit by the directional light `sun`. Gives the
 * composer's two buffers a depth texture (the march reads what the scene pass drew). Returns
 * { march, add } (two passes: march right after the scene pass, add where the rays join the
 * picture), setAmount(a) (the Look slider, 0..1; 0 skips both), update(t) and dispose().
 */
export function createSunRays(composer, camera, sun) {
  const depths = [composer.renderTarget1, composer.renderTarget2].map(
    (rt) => (rt.depthTexture = new THREE.DepthTexture(1, 1)),
  );
  const shadow = sunShadowUniforms(sun);
  const R = PLAN.room;
  const toSun = sun.userData.toSun ?? sun.position.clone().sub(sun.target.position).normalize(); // follows the sun (timeOfDay.js)
  const acrossU = new THREE.Vector3(0, 1, 0).cross(toSun).normalize();
  const acrossV = toSun.clone().cross(acrossU).normalize();
  const S = SUN_RAYS;
  const P = S.phase;
  const hg = (c, g) => (1 - g * g) / Math.pow(1 + g * g - 2 * g * c, 1.5);
  const uniforms = {
    ...shadow.uniforms,
    tDepth: { value: null },
    projectionInverse: { value: camera.projectionMatrixInverse },
    cameraWorld: { value: camera.matrixWorld },
    roomMin: { value: new THREE.Vector3(R.x0 + S.inset, S.inset, R.z0 + S.inset) },
    roomMax: { value: new THREE.Vector3(R.x1 - S.inset, R.top - S.inset, R.z1 - S.inset) },
    toSun: { value: toSun },
    phase: { value: new THREE.Vector4(P.g, P.iso, 1 / THREE.MathUtils.lerp(hg(P.ref, P.g), 1, P.iso), P.max) },
    wallZ: { value: R.z0 },
    intoRoom: { value: 1 / Math.max(Math.abs(toSun.z), 0.1) },
    fade: { value: S.fade },
    start: { value: S.start },
    acrossU: { value: acrossU },
    acrossV: { value: acrossV },
    streaks: { value: new THREE.Vector3(S.streaks.amount, S.streaks.scale, S.streaks.drift) },
    time: { value: 0 },
  };
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  target.texture.name = 'sun rays';
  const blurred = target.clone();
  blurred.texture.name = 'sun rays, blurred';
  const marchMaterial = new THREE.ShaderMaterial({ ...MARCH, uniforms, depthTest: false, depthWrite: false });
  const quad = new FullScreenQuad(marchMaterial);
  const texel = { value: new THREE.Vector2() };
  const blurMaterial = new THREE.ShaderMaterial({
    ...BLUR,
    uniforms: { tRays: { value: target.texture }, texel },
    depthTest: false,
    depthWrite: false,
  });
  const blurQuad = new FullScreenQuad(blurMaterial);
  let amount = 0;

  class MarchPass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
    }
    setSize(w, h) {
      target.setSize(Math.max(1, Math.round(w * S.scale)), Math.max(1, Math.round(h * S.scale)));
      blurred.setSize(target.width, target.height);
      texel.value.set(1 / target.width, 1 / target.height);
    }
    render(renderer, writeBuffer, readBuffer) {
      if (!shadow.update()) return;
      uniforms.tDepth.value = readBuffer.depthTexture;
      renderer.setRenderTarget(target);
      renderer.clear();
      quad.render(renderer);
      renderer.setRenderTarget(blurred);
      blurQuad.render(renderer);
    }
  }
  const add = new (class extends Pass {
    constructor() {
      super();
      this.uniforms = {
        tDiffuse: { value: null },
        tRays: { value: blurred.texture },
        texel,
        gold: { value: new THREE.Color() },
        white: { value: new THREE.Color() },
        whiteFrom: { value: new THREE.Vector2(...S.whiteFrom) },
      };
      this.material = new THREE.ShaderMaterial({
        ...ADD,
        uniforms: this.uniforms,
        depthTest: false,
        depthWrite: false,
      });
      this.quad = new FullScreenQuad(this.material);
    }
    render(renderer, writeBuffer, readBuffer) {
      this.uniforms.tDiffuse.value = readBuffer.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.quad.render(renderer);
    }
  })();
  const march = new MarchPass();

  /** The slider (0..1, the designed look at 0.5). */
  function setAmount(a) {
    amount = THREE.MathUtils.clamp(a, 0, 1);
    const k = sun.intensity * S.strength * amount * 2;
    const tint = sunTint(sun); // the time of day (timeOfDay.js): the colours follow the sun's
    add.uniforms.gold.value.set(S.colour).multiply(tint).multiplyScalar(k);
    add.uniforms.white.value.set(S.white).multiply(tint).multiplyScalar(k);
    march.enabled = add.enabled = amount > 0;
  }
  setAmount(0.5);
  const stopListening = onSun(sun, () => setAmount(amount)); // the sun's colour and strength (the hour, a cloud)
  return {
    march,
    add,
    setAmount,
    update(t) {
      uniforms.time.value = t;
    },
    dispose() {
      stopListening();
      for (const d of depths) d.dispose();
      target.dispose();
      blurred.dispose();
      marchMaterial.dispose();
      quad.dispose();
      blurMaterial.dispose();
      blurQuad.dispose();
      add.material.dispose();
      add.quad.dispose();
    },
  };
}
