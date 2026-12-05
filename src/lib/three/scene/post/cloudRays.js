// God rays from the sun between the cloud cards (riverside/cloudLayers.js), worked out the way
// they happen (the user, 2026-12-05: "create a proper cloud god ray approach", "go with A", then
// the rays "look just bit unrealistic... find some scientific reason"). Crepuscular rays are the
// clouds' shadows and the sunlit gaps between them lying in the air (Met Office, NASA Earth
// Observatory, Atmospheric Optics "Crepuscular rays"): the beams are parallel (they only seem to
// fan out from the sun by perspective), the air shows the lit ones where dust and moisture scatter
// the sun toward you (white, mostly forward: brightest looking toward the sun), and they show
// against something darker behind them, barely against the open sky.
// - The clouds' shadows: the cards drawn from the sun (an orthographic view along the sunlight)
//   into a map of how much light each line from the sun keeps past them, and where along the
//   sunlight the lowest card on it sits (only air beyond a card, away from the sun, is in its shadow).
// - The air: each outside pixel's line of sight is marched through the far air (from the garden's
//   end to what it sees, or the far edge of the sky), and each bit of air asks the map "am I in a
//   cloud's shadow?"; the air thins with height. Lit air beyond the average adds the sun's light,
//   air in a shadow takes a little away (the shadow bands): only the difference shows, so a clear
//   sky has neither rays nor haze (the user forbids haze), and the bands start at the clouds' bases
//   and run down to the land (a "Jacob's ladder").
// - Toward the sun they are strongest (the Henyey-Greenstein phase); over the bright open sky
//   weaker; at noon fainter than early and late (the sun high: the light crosses less air).
// - Added after the watercolour's pigment, before the glow and the tone map, as the room's beams
//   (the user: the beams "still look brown"; the pigment's warm wash tinted them).
// Every number is a design choice.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { PLAN } from '../world/plan.js';
import { sunTint, sunHeight } from '../timeOfDay.js';
import { CLOUD_LAYER } from '../layers.js';

export const CLOUD_RAYS = {
  shadow: { size: 1024, reach: 1500 }, // the clouds' shadow map: px a side, m round the house it covers
  scale: 0.5, // the march's buffer, times the drawing buffer a side
  steps: 40, // samples along each line of sight
  air: [25, 1300], // m: the march starts past the garden and stops at the sky's far edge
  thin: 450, // m: the air's thickness halves every this much higher (dust and moisture sit low)
  soft: 4, // m: the shadows' least softness (they soften further from the cloud: the sun is half a degree across)
  average: 6, // the mip the average lit share is read at
  phase: { g: 0.6, ref: 0.69 }, // forward throw; cos(angle to the sun) the strength is set at (the window view)
  light: 0.004, // the light a metre of lit air above the average adds, times the sun's (at the slider's middle)
  dark: 0.0015, // the share a metre of shaded air below the average takes away
  darkMost: 0.3, // the most a shadow band takes away
  open: 0.45, // over the bright open sky, the rays' share (they barely show against it)
  noon: 0.6, // at noon, the rays' share of their strength early and late (the sun high: less air, shorter shadows)
  colour: '#fff4e6', // the scattered sun: white (Mie scattering), as the room's beams
  cover: [0.08, 0.35], // the share of clouds showing over which the rays come in (none in a clear sky)
};

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

// The clouds' shadow map: rgb, the light kept past the cards (each card multiplies it by 1 - its
// coverage); alpha, the lowest card along the sunlight (MIN blending), as 0.5 + metres toward the
// sun / 10000 (1, the clear value, for none).
const SHADOW = {
  vertexShader: /* glsl */ `
    uniform vec3 toSun;
    varying vec2 vUv;
    varying float vAlong;
    void main() {
      vUv = uv;
      vec4 w = modelMatrix * vec4(position, 1.0);
      vAlong = dot(w.xyz, toSun);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D map;
    uniform float opacity;
    varying vec2 vUv;
    varying float vAlong;
    void main() {
      float a = texture2D(map, vUv).a * opacity;
      if (a < 0.02) discard;
      gl_FragColor = vec4(vec3(a), 0.5 + vAlong / 10000.0);
    }`,
};

// The march: for each pixel, the air lit by the sun and the air in all along its line of sight
// (m, thinned with height, times the phase over its value at the reference angle).
const MARCH = /* glsl */ `
  uniform sampler2D tDepth;
  uniform sampler2D tShadow;
  uniform mat4 projectionInverse;
  uniform mat4 cameraWorld;
  uniform mat4 shadowMatrix;
  uniform vec3 toSun;
  uniform vec3 roomMin;
  uniform vec3 roomMax;
  uniform vec2 air;
  uniform float thin;
  uniform float soft;
  uniform float reach;
  uniform vec2 phase; // g, the phase at the reference angle
  varying vec2 vUv;
  // How much of the sun the air at p sees past the clouds (1 all .. 0 none), softened by a few taps.
  float sunSeen(vec3 p) {
    vec4 q = shadowMatrix * vec4(p, 1.0);
    vec2 uv = q.xy * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 1.0;
    float along = 0.5 + dot(p, toSun) / 10000.0;
    float low = textureLod(tShadow, uv, 0.0).a; // no mips: lod 0, in a loop
    float spread = soft + clamp((low - along) * 10000.0 * 0.0087, 0.0, 40.0); // m: half a degree, from the cloud
    vec2 o = vec2(spread / (2.0 * reach), 0.0);
    float k = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 d = i == 0 ? o : i == 1 ? -o : i == 2 ? o.yx : -o.yx;
      vec4 t = textureLod(tShadow, uv + d, 0.0);
      k += t.a > along ? t.r : 1.0; // only air beyond a card, away from the sun, is in its shadow
    }
    return k * 0.25;
  }
  void main() {
    float d = texture2D(tDepth, vUv).x;
    vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 e = v.xyz / v.w;
    vec3 eye = (cameraWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 p = (cameraWorld * vec4(e, 1.0)).xyz;
    bool room = d < 0.99999 && all(greaterThan(p, roomMin)) && all(lessThan(p, roomMax));
    float end = d >= 0.99999 ? air.y : min(length(e), air.y);
    if (room || end <= air.x) { gl_FragColor = vec4(0.0); return; }
    vec3 dir = normalize(p - eye);
    float g = phase.x;
    float ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * dot(dir, toSun), 1.5) / phase.y;
    float dt = (end - air.x) / float(${CLOUD_RAYS.steps});
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float lit = 0.0, total = 0.0;
    for (int i = 0; i < ${CLOUD_RAYS.steps}; i++) {
      vec3 s = eye + dir * (air.x + (float(i) + j) * dt);
      float dense = exp2(-max(s.y, 0.0) / thin);
      lit += sunSeen(s) * dense;
      total += dense;
    }
    gl_FragColor = vec4(lit * dt * ph, total * dt * ph, 0.0, 1.0);
  }`;

const ADD = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tAir;
    uniform sampler2D tShadow;
    uniform float average;
    uniform vec3 colour; // the light a metre of lit air above the average adds
    uniform float dark; // the share a metre of shaded air below it takes away
    uniform float darkMost;
    uniform float open;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      #if CLOUD_VIEW == 4
      gl_FragColor = vec4(texture2D(tShadow, vUv).rgb, 1.0); return;
      #endif
      vec2 r = textureLod(tAir, vUv, 1.0).rg; // m of lit air, m of air (a mip up: the march's jitter smoothed)
      if (r.y <= 0.0) { gl_FragColor = c; return; } // the room's own, and the garden right outside
      vec2 m = textureLod(tAir, vUv, average).rg;
      float share = m.y > 1e-4 ? m.x / m.y : 1.0; // the lit share of the air round about
      float beyond = r.x - share * r.y; // m: + a lit gap's light, - a cloud's shadow
      // they barely show against the bright open sky
      float f = mix(1.0, open, smoothstep(0.4, 1.2, dot(c.rgb, vec3(0.2126, 0.7152, 0.0722))));
      #if CLOUD_VIEW == 1
      gl_FragColor = vec4(vec3(0.5 + beyond * 0.004 * f), 1.0); return;
      #elif CLOUD_VIEW == 2
      gl_FragColor = vec4(vec3(r.x / max(r.y, 1e-4)), 1.0); return;
      #endif
      vec3 lit = colour * max(beyond, 0.0) * f;
      float shade = min(max(-beyond, 0.0) * dark * f, darkMost);
      gl_FragColor = vec4(c.rgb * (1.0 - shade) + lit, c.a);
    }`,
};

/**
 * The god rays between the cloud cards `clouds` (cloudLayers.js) for the scene drawn by `camera`,
 * lit by the directional light `sun`. `view` true shows them alone (?cloudview: grey 0.5 none,
 * lighter the lit gaps, darker the shadows); 'lit' the lit share of the air; 'shadow' the
 * clouds' shadow map. Gives the composer's buffers a depth texture if they have none. Returns
 * { march (right after the scene pass), add (after the watercolour's pigment), setAmount(a)
 * (0..1, 0.5 the designed look; 0 skips both), setHour(h), setSpacing() (none: the clouds space
 * them), setOn(on), hold(on), update(), dispose() }.
 */
export function createCloudRays(composer, scene, camera, sun, clouds, view = false) {
  const C = CLOUD_RAYS;
  const R = PLAN.room;
  const depths = [composer.renderTarget1, composer.renderTarget2].filter((rt) => !rt.depthTexture).map((rt) => (rt.depthTexture = new THREE.DepthTexture(1, 1)));
  const toSun = sun.position.clone().sub(sun.target.position).normalize();
  const hg = (c, g) => (1 - g * g) / Math.pow(1 + g * g - 2 * g * c, 1.5);

  // The clouds' shadow map, drawn from the sun.
  const shadowTarget = new THREE.WebGLRenderTarget(C.shadow.size, C.shadow.size, { type: THREE.HalfFloatType, depthBuffer: false });
  shadowTarget.texture.name = 'cloud rays: shadows';
  const sunCam = new THREE.OrthographicCamera(-C.shadow.reach, C.shadow.reach, C.shadow.reach, -C.shadow.reach, 1, 8000);
  sunCam.position.copy(toSun).multiplyScalar(4000);
  sunCam.lookAt(0, 0, 0);
  sunCam.layers.set(CLOUD_LAYER);
  sunCam.updateMatrixWorld();
  const shadowMatrix = new THREE.Matrix4().multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
  const casts = clouds.cards.map((c) => ({
    card: c,
    material: new THREE.ShaderMaterial({
      ...SHADOW,
      uniforms: { map: { value: c.material.map }, opacity: { value: 0 }, toSun: { value: toSun } },
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.OneMinusSrcColorFactor,
      blendEquationAlpha: THREE.MinEquation,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  }));

  // The march through the far air, at a share of the size, with mips for the average round about.
  const airTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  airTarget.texture.name = 'cloud rays: air';
  const marchMaterial = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: MARCH,
    uniforms: {
      tDepth: { value: null },
      tShadow: { value: shadowTarget.texture },
      projectionInverse: { value: camera.projectionMatrixInverse },
      cameraWorld: { value: camera.matrixWorld },
      shadowMatrix: { value: shadowMatrix },
      toSun: { value: toSun },
      roomMin: { value: new THREE.Vector3(R.x0, -0.05, R.z0) },
      roomMax: { value: new THREE.Vector3(R.x1, R.top, R.z1) },
      air: { value: new THREE.Vector2(...C.air) },
      thin: { value: C.thin },
      soft: { value: C.soft },
      reach: { value: C.shadow.reach },
      phase: { value: new THREE.Vector2(C.phase.g, hg(C.phase.ref, C.phase.g)) },
    },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(marchMaterial);
  const clearColour = new THREE.Color();

  class MarchPass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
    }
    setSize(w, h) {
      airTarget.setSize(Math.max(1, Math.round(w * C.scale)), Math.max(1, Math.round(h * C.scale)));
    }
    render(renderer, writeBuffer, readBuffer) {
      // 1. the clouds' shadows, from the sun
      const autoClear = renderer.autoClear;
      const background = scene.background;
      const fog = scene.fog;
      const clearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clearColour);
      renderer.setRenderTarget(shadowTarget);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear();
      renderer.autoClear = false;
      scene.background = null;
      scene.fog = null;
      for (const cast of casts) {
        cast.saved = cast.card.mesh.material;
        cast.material.uniforms.opacity.value = cast.card.shown;
        cast.card.mesh.material = cast.material;
      }
      renderer.render(scene, sunCam);
      for (const cast of casts) cast.card.mesh.material = cast.saved;
      scene.background = background;
      scene.fog = fog;
      renderer.autoClear = autoClear;
      renderer.setClearColor(clearColour, clearAlpha);
      // 2. the far air along each line of sight
      marchMaterial.uniforms.tDepth.value = readBuffer.depthTexture;
      renderer.setRenderTarget(airTarget);
      quad.render(renderer);
    }
  }
  const march = new MarchPass();

  const add = new (class extends Pass {
    constructor() {
      super();
      this.uniforms = {
        tDiffuse: { value: null },
        tAir: { value: airTarget.texture },
        tShadow: { value: shadowTarget.texture },
        average: { value: C.average },
        colour: { value: new THREE.Color() },
        dark: { value: C.dark },
        darkMost: { value: C.darkMost },
        open: { value: C.open },
      };
      this.material = new THREE.ShaderMaterial({ ...ADD, uniforms: this.uniforms, depthTest: false, depthWrite: false, defines: { CLOUD_VIEW: { lit: 2, shadow: 4 }[view] ?? (view ? 1 : 0) } });
      this.quad = new FullScreenQuad(this.material);
    }
    render(renderer, writeBuffer, readBuffer) {
      this.uniforms.tDiffuse.value = readBuffer.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.quad.render(renderer);
    }
  })();

  let k = 1;
  let hourK = 1;
  let on = true;
  let held = false;
  const apply = () => {
    // The time of day (timeOfDay.js): the colour follows the sun's; the clouds showing bring the rays in.
    const cover = THREE.MathUtils.smoothstep(clouds.amount(), C.cover[0], C.cover[1]);
    const s = k * cover * hourK;
    add.uniforms.colour.value.set(C.colour).multiply(sunTint(sun)).multiplyScalar(sun.intensity * C.light * s);
    add.uniforms.dark.value = C.dark * s;
    march.enabled = add.enabled = on && !held && s > 0;
  };
  return {
    march,
    add,
    /** The Far rays slider (0..1, the designed look at 0.5). */
    setAmount(a) {
      k = THREE.MathUtils.clamp(a, 0, 1) * 2;
      apply();
    },
    /** The time of day: fainter at noon (the sun high), stronger early and late. */
    setHour(h) {
      hourK = THREE.MathUtils.lerp(1, C.noon, THREE.MathUtils.smoothstep(sunHeight(h), 0.3, 1));
      apply();
    },
    /** The Ray spacing slider: none here (the clouds space the rays). */
    setSpacing() {},
    /** On while the sky is in layers (the Far rays style 'clouds'). */
    setOn(v) {
      on = v;
      apply();
    },
    /** Off while `on` (the exposure meter's reading leaves them out). */
    hold(v) {
      held = v;
      apply();
    },
    /** Each frame: the rays follow the clouds showing and the sun's strength. */
    update: apply,
    dispose() {
      for (const d of depths) d.dispose();
      shadowTarget.dispose();
      airTarget.dispose();
      marchMaterial.dispose();
      quad.dispose();
      for (const c of casts) c.material.dispose();
      add.material.dispose();
      add.quad.dispose();
    },
  };
}
