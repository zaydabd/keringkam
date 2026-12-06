// The sun's light round the cloud cards (riverside/cloudLayers.js) outside: their shadows on the
// land and river, and the god rays through the gaps between the clouds you see from the window.
// - Shadows (the user, 2026-12-06: "the shadow and reflections on the river and clouds above the
//   house"): the cards drawn from the sun (an orthographic view along the sunlight, which follows
//   the sun through the day) into a map of how much light each line from the sun keeps past them.
//   Each card is drawn twice, as it stands and laid flat at its base (its footprint: from a high
//   sun a card alone is a thin sliver), and the unseen clouds overhead add their footprints. The
//   far land and river lose the sun's share of their light under a shadow (by the Cloud shade
//   slider), and keep their sun while the house is under one (the scene's sun is dimmed by the
//   cloud over the house, index.js).
// - God rays (the user, 2026-12-06: "proper god rays", "when do beautiful god rays appear under
//   what type of clouds", "the clouds in front... more abundant to showcase the god rays... based
//   on the gaps"): crepuscular rays are the clouds' shadows and the sunlit gaps between them lying
//   in the air (Met Office; NASA Earth Observatory; Atmospheric Optics), parallel beams that fan
//   out from the sun by perspective, seen best looking toward a low sun through a broken band of
//   cumulus, in moist air after rain. Each outside pixel's line of sight is marched through the
//   air (Wronski's and Hillaire's volumetric fog, GPU Gems 3 ch. 13), and each bit of air asks the
//   clouds' map whether the sun reaches it. Only these things decide what shows, all fixed in the
//   world (nothing read from the screen, so turning the view cannot change them):
//   - Only the clouds seen through the room's windows cast rays in the air (the user: rays
//     "coming from the top where I can't see the clouds"): each card's share seen through a
//     window opening from the seat and from the window view's eye (a second channel of the map).
//   - The moist air shows only in the shafts (the user forbids haze): each bit of air adds its
//     difference from the light round it in the world (the clouds' map blurred over a few hundred
//     metres), so a gap between clouds is brighter, a cloud's shadow darker, and clear air, with
//     nothing round it, neither.
//   - Brightest toward the sun (the air throws light forward, Henyey-Greenstein), weaker over the
//     bright open sky, faint at noon (the sun high), strongest early and late.
//   - Smoothed over frames (each frame's samples a little apart, the last frames' result turned
//     with the view and mixed in), so they do not crawl.
// - Added after the watercolour's pigment, before the glow and the tone map, as the room's beams.
// Every number is a design choice.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { PLAN } from '../world/plan.js';
import { SHOTS } from '../stage/shots.js';
import { sunTint, sunHeight } from '../timeOfDay.js';

export const CLOUD_RAYS = {
  shadow: { size: 1024, reach: 1500 }, // the clouds' shadow map: px a side, m round the house it covers
  deep: 0.6, // a cloud's footprint: its depth away from the house, of its width
  soft: 30, // m: the shadows' softness on the land
  scale: 0.5, // the march's buffer, times the drawing buffer a side
  ground: 0.6, // the far land and river: the share of their light that is the sun's (its Cloud shade share lost under a cloud's shadow)
  house: [0, 6, 0], // m: where the house's own cloud cover is read (the scene's sun follows it)
  air: {
    steps: 48, // samples along each line of sight
    range: [90, 1300], // m: the march starts past the near bank (nearer, the shadows of the clouds round the sun pass over the house: no rays there, only a wash) and stops at the sky's far edge
    thin: 900, // m: the air's thickness halves every this much higher (moisture sits low)
    fade: { low: 0.55, to: 250 }, // their share at the ground, and m up to which they come in
    soft: 10, // m: the shafts' least softness (they soften further from the cloud: the sun is half a degree across)
    wide: { across: 45, mip: 0 }, // the light round about: m across the ring it is read on, and the clouds' map's mip (1024 / 2^3: about 23 m a texel)
    phase: { g: 0.6, ref: 0.69, most: 3 }, // forward throw; cos(angle to the sun) the strength is set at (the window view); the most it multiplies by
    light: 0.005, // the light a metre of lit air above the light round it adds, times the sun's (at the slider's middle)
    dark: 0.0008, // the share a metre of shaded air below it takes away
    darkMost: 0.12, // the most a shadow band takes away
    open: 0.8, // over the bright open sky, their share (they show less against it)
    keep: 0.88, // the share of the last frames' result kept each frame (still); turning, less
    colour: '#fff6ea', // the scattered sun: white (Mie scattering), as the room's beams
  },
  // m: the window openings' soft edge; s: how quickly a cloud's rays follow it into or out of the
  // windows; below: degrees a cloud's base must be under the sun (from .. to, coming in) for its
  // rays to come down in front of the house (higher, its shadow passes over the house: seen end
  // on, a wash, not rays; so the big cumulus at the sun has none in the air, only its shadow).
  seen: { edge: 0.12, follow: 0.6, below: [2, 6] },
  noon: 0.3, // at noon, the rays' share of their strength early and late
  cover: [0.08, 0.35], // the share of clouds showing over which the rays come in
};

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

// The clouds' shadow map: red, the light kept past the cards (each card multiplies it by 1 - its
// coverage); green, the same for the cards seen through the windows (their rays in the air); alpha, the lowest card along the sunlight (MIN blending), as 0.5 + metres toward the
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
    uniform float seen; // the share of it seen through the windows
    uniform float footSeen; // its footprint's share in the air's rays (none from a low sun: its straight edges made straight-edged rays)
    varying vec2 vUv;
    varying float vAlong;
    void main() {
      float a = texture2D(map, vUv).a * opacity;
      #ifdef FOOTPRINT
      // the footprint rounded (the card's flat base is no edge of a cloud seen from above)
      a *= 1.0 - smoothstep(0.55, 1.0, length((vUv - 0.5) * 2.0));
      #endif
      if (a < 0.02) discard;
      float s = seen;
      #ifdef FOOTPRINT
      s *= footSeen;
      #endif
      gl_FragColor = vec4(a, a * s, 0.0, 0.5 + vAlong / 10000.0);
    }`,
};

// The march: for each outside pixel, the air along its line of sight against the light round it
// (red, smoothed over frames), and the sun its surface gets past every cloud against the house's
// (green), the house's (blue), outside (alpha).
const MARCH = /* glsl */ `
  uniform sampler2D tDepth;
  uniform sampler2D tShadow;
  uniform sampler2D tHistory;
  uniform mat4 projectionInverse;
  uniform mat4 cameraWorld;
  uniform mat4 lastViewProjection;
  uniform mat4 shadowMatrix;
  uniform vec3 toSun;
  uniform vec3 roomMin;
  uniform vec3 roomMax;
  uniform vec2 range;
  uniform float thin;
  uniform vec2 fade; // the share at the ground, m up to which they come in
  uniform float soft; // m: the shafts' least softness
  uniform float softGround; // m: the land's shadows' softness
  uniform vec2 wide; // the light round about: m across, the mip it is read at
  uniform float reach;
  uniform vec3 phase; // g, the phase at the reference angle, the most
  uniform vec3 house;
  uniform float keep; // the share of the last frames' result kept (0: none)
  uniform float frame;
  varying vec2 vUv;
  float along(vec3 p) { return 0.5 + dot(p, toSun) / 10000.0; }
  // How much of the sun p sees past the clouds (1 all .. 0 none): every cloud's (red) or the seen
  // ones' (green), softened by a ring of taps r m across.
  #ifdef VOLUME
  // The volume clouds' Beer shadow map (volumeClouds.js, takram): the sunlight let through to p.
  uniform float from;
  float sunThrough(vec2 uv, float at) {
    vec4 s = textureLod(tShadow, uv, 0.0);
    return exp(-min(s.b, s.g * max(0.0, at - (s.r + 3000.0))));
  }
  vec2 sunSeen(vec3 p, float r) {
    vec4 q = shadowMatrix * vec4(p, 1.0);
    vec2 uv = q.xy * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec2(1.0);
    float at = from - dot(p, toSun);
    float k = r / (2.0 * reach);
    float sum = 0.0;
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0472 + 0.3;
      sum += sunThrough(uv + k * vec2(cos(a), sin(a)), at);
    }
    return vec2(sum / 6.0);
  }
  vec2 airLight(vec3 p) {
    vec4 q = shadowMatrix * vec4(p, 1.0);
    vec2 uv = q.xy * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec2(1.0);
    float at = from - dot(p, toSun);
    float roundAbout = 0.0;
    float kw = wide.x / (2.0 * reach);
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0472 + 1.0472 * fract(frame * 0.381);
      roundAbout += sunThrough(uv + kw * vec2(cos(a), sin(a)), at);
    }
    roundAbout /= 6.0;
    float below = at - (textureLod(tShadow, uv, 0.0).r + 3000.0); // m past the cloud's front
    float spread = soft + clamp(below * 0.0087, 0.0, soft * 3.0);
    float k = spread / (2.0 * reach);
    float own = 0.0;
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 1.5708 + 0.785 * fract(frame * 0.618);
      own += sunThrough(uv + k * vec2(cos(a), sin(a)), at);
    }
    return vec2(own * 0.25, roundAbout);
  }
  #else
  vec2 sunSeen(vec3 p, float r) {
    vec4 q = shadowMatrix * vec4(p, 1.0);
    vec2 uv = q.xy * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec2(1.0);
    float at = along(p);
    float k = r / (2.0 * reach);
    vec2 sum = vec2(0.0);
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0472 + 0.3; // a ring of 6, as a disc's blur
      vec4 t = textureLod(tShadow, uv + k * vec2(cos(a), sin(a)), 0.0); // no mips in a loop: lod 0
      sum += t.a > at ? t.rg : vec2(1.0); // only what is beyond a card, away from the sun, is in its shadow
    }
    return sum / 6.0;
  }
  // The seen clouds' light at p: its own (x), with the penumbra widening away from the cloud; and the
  // light round about it in the world (y), the map blurred over a few hundred metres.
  vec2 airLight(vec3 p) {
    vec4 q = shadowMatrix * vec4(p, 1.0);
    vec2 uv = q.xy * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec2(1.0);
    float at = along(p);
    // round about: a wide ring (turned each frame), each tap with its own test, from a lower mip
    float roundAbout = 0.0;
    float kw = wide.x / (2.0 * reach);
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0472 + 1.0472 * fract(frame * 0.381);
      vec4 t = textureLod(tShadow, uv + kw * vec2(cos(a), sin(a)), wide.y);
      roundAbout += t.a > at ? t.g : 1.0;
    }
    roundAbout /= 6.0;
    float low = textureLod(tShadow, uv, 0.0).a;
    float spread = soft + clamp((low - at) * 10000.0 * 0.0087, 0.0, soft * 3.0); // m: half a degree, from the cloud
    float k = spread / (2.0 * reach);
    float own = 0.0;
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 1.5708 + 0.785 * fract(frame * 0.618);
      vec4 t = textureLod(tShadow, uv + k * vec2(cos(a), sin(a)), 0.0);
      own += t.a > at ? t.g : 1.0;
    }
    return vec2(own * 0.25, roundAbout);
  }
  #endif
  void main() {
    float d = texture2D(tDepth, vUv).x;
    vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 e = v.xyz / v.w;
    vec3 eye = (cameraWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 p = (cameraWorld * vec4(e, 1.0)).xyz;
    bool sky = d >= 0.99999;
    bool room = !sky && all(greaterThan(p, roomMin)) && all(lessThan(p, roomMax));
    float end = sky ? range.y : min(length(e), range.y); // to what it sees
    if (room || end <= range.x) { gl_FragColor = vec4(0.0); return; } // the room, and the garden (it follows the house's sun)
    // the far land and river: the sun it gets past every cloud, against the house's
    float home = sunSeen(house, softGround).x;
    float ground = sky ? 0.0 : sunSeen(p, softGround).x - home;
    // the air: lit beyond the light round about (+ a gap, - a shadow), m times the phase
    vec3 dir = normalize(p - eye);
    float g = phase.x;
    float ph = min((1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * dot(dir, toSun), 1.5) / phase.y, phase.z);
    float dt = (end - range.x) / float(${CLOUD_RAYS.air.steps});
    // a step's offset: each pixel's own (interleaved gradient noise), moved on each frame
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * mod(frame, 64.0), vec2(0.06711056, 0.00583715))));
    float beyond = 0.0;
    for (int i = 0; i < ${CLOUD_RAYS.air.steps}; i++) {
      vec3 s = eye + dir * (range.x + (float(i) + j) * dt);
      float dense = exp2(-max(s.y, 0.0) / thin) * mix(fade.x, 1.0, smoothstep(0.0, fade.y, s.y));
      vec2 l = airLight(s);
      beyond += (l.x - l.y) * dense;
    }
    beyond *= dt * ph;
    // the last frames' result, turned with the view (the point far along this line, where it was on screen)
    vec4 last = lastViewProjection * vec4(eye + dir * min(end, 600.0), 1.0);
    vec2 at = last.xy / last.w * 0.5 + 0.5;
    float k = keep * step(0.0, last.w) * step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0);
    vec4 h = texture2D(tHistory, at);
    k *= h.a; // none where it was the room
    gl_FragColor = vec4(mix(beyond, h.r, k), ground, home, 1.0);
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
    uniform vec2 texel; // the air buffer's texel
    uniform vec3 colour; // the light a metre of lit air above the light round it adds
    uniform float dark; // the share a metre of shaded air below it takes away
    uniform float darkMost;
    uniform float open;
    uniform vec2 ground; // the sun's share of the far land's light, the Cloud shade (the share of the sun a cloud takes)
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      #if CLOUD_VIEW == 4
      gl_FragColor = vec4(texture2D(tShadow, vUv).rgb, 1.0); return;
      #endif
      vec4 r = texture2D(tAir, vUv);
      #if CLOUD_VIEW == 3
      gl_FragColor = vec4(vec3(0.5 + 0.5 * r.y), 1.0); return;
      #endif
      if (r.a < 0.5) { gl_FragColor = c; return; } // the room and the garden
      // the clouds' shadows on the far land and river, and the sun on them while the house is shaded:
      // it was lit by the house's sun (dimmed by the cloud over the house, index.js), it should be by its own
      float home = 1.0 - ground.y * (1.0 - r.z);
      c.rgb *= 1.0 + ground.x * ground.y * r.y / max(1.0 - ground.x + ground.x * home, 0.05);
      // the air, softened over a few texels (the march's samples)
      float b = 0.0;
      for (int i = 0; i < 5; i++) {
        vec2 o = i == 0 ? vec2(0.0) : vec2(i < 3 ? (i == 1 ? 1.5 : -1.5) : 0.0, i > 2 ? (i == 3 ? 1.5 : -1.5) : 0.0);
        b += texture2D(tAir, vUv + o * texel).r;
      }
      b *= 0.2;
      // they show less against the bright open sky
      float bright = smoothstep(0.4, 1.2, dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)));
      float f = mix(1.0, open, bright);
      #if CLOUD_VIEW == 1
      gl_FragColor = vec4(0.5 + b * 0.002, 0.5, 0.5 - b * 0.002, 1.0); return; // red: lit gaps, blue: shadows
      #endif
      vec3 lit = colour * max(b, 0.0) * f;
      float shade = min(max(-b, 0.0) * dark * (1.0 - 0.8 * bright), darkMost); // the shadow bands show on the land and the sky, hardly on a bright cloud's face
      gl_FragColor = vec4(c.rgb * (1.0 - shade) + lit, c.a);
    }`,
};

/**
 * The cloud cards' shadows and god rays (`clouds`, cloudLayers.js) for the scene drawn by `camera`,
 * lit by the directional light `sun` (its direction followed through the day). `view` true shows
 * the rays alone (?cloudview: grey none, redder the lit gaps, bluer the shadows); 'ground'
 * the land's shadows; 'shadow' the clouds' shadow map. Gives the composer's buffers a depth
 * texture if they have none. Returns { march (right after the scene pass), add (after the
 * watercolour's pigment), setAmount(a) (the rays, 0..1, 0.5 the designed look), setShade(a) (the
 * Cloud shade slider, 0..1: the shadows on the far land; both 0 skips both passes), setHour(h),
 * setSpacing() (none), setOn(on), hold(on), update(), dispose() }.
 */
export function createCloudRays(composer, scene, camera, sun, clouds, view = false, volume = null) {
  const C = CLOUD_RAYS;
  const A = C.air;
  const R = PLAN.room;
  const depths = [composer.renderTarget1, composer.renderTarget2].filter((rt) => !rt.depthTexture).map((rt) => (rt.depthTexture = new THREE.DepthTexture(1, 1)));
  const toSun = sun.userData.toSun ?? sun.position.clone().sub(sun.target.position).normalize(); // follows the sun (timeOfDay.js)
  const hg = (c, g) => (1 - g * g) / Math.pow(1 + g * g - 2 * g * c, 1.5);

  // The clouds' shadow map, drawn from the sun (with mips: the light round about).
  const shadowTarget = new THREE.WebGLRenderTarget(C.shadow.size, C.shadow.size, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  shadowTarget.texture.name = 'cloud rays: shadows';
  const sunCam = new THREE.OrthographicCamera(-C.shadow.reach, C.shadow.reach, C.shadow.reach, -C.shadow.reach, 1, 8000);
  const shadowMatrix = new THREE.Matrix4();
  const aimSun = () => {
    sunCam.position.copy(toSun).multiplyScalar(4000);
    sunCam.up.set(0, 1, 0);
    if (Math.abs(toSun.y) > 0.999) sunCam.up.set(0, 0, -1);
    sunCam.lookAt(0, 0, 0);
    sunCam.updateMatrixWorld();
    shadowMatrix.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
  };
  aimSun();
  // The clouds as the sun sees them: each card as it stands, and its footprint.
  const shadowScene = new THREE.Scene();
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // +v away (-z), facing up
  const up = new THREE.Vector3(0, 1, 0);
  const inward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const size = new THREE.Vector3();
  const footSeen = { value: 1 };
  const castMaterial = (map, seen = 0) =>
    new THREE.ShaderMaterial({
      ...SHADOW,
      uniforms: { map: { value: map }, opacity: { value: 0 }, seen: { value: seen }, footSeen, toSun: { value: toSun } },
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
    });
  const casts = clouds.cards.map((c) => ({ card: c, material: castMaterial(c.material.map), seen: 0 }));
  for (const cast of casts) {
    cast.upright = new THREE.Mesh(cast.card.mesh.geometry, cast.material);
    cast.foot = cast.material.clone(); // the same uniforms, rounded
    cast.foot.uniforms = cast.material.uniforms;
    cast.foot.defines = { FOOTPRINT: 1 };
    cast.footprint = new THREE.Mesh(flat, cast.foot);
    for (const m of [cast.upright, cast.footprint]) {
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      shadowScene.add(m);
    }
  }
  // The clouds overhead (cloudLayers.js): their footprints only, on the land (never seen: no rays).
  const overhead = (clouds.overhead ?? []).map((o) => {
    const material = castMaterial(o.texture, 0);
    const mesh = new THREE.Mesh(flat, material);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    shadowScene.add(mesh);
    return { o, mesh, material };
  });

  // The window openings a cloud can be seen through (the back wall's windows and the side window),
  // from two places fixed in the room: the seat and the window view's eye.
  const W = PLAN.window;
  const S = PLAN.sideWindow;
  const top = W.valance[0];
  const eyes = [new THREE.Vector3(...PLAN.camera.eye), new THREE.Vector3(...SHOTS.window.eye)];
  const anchor = new THREE.Vector3();
  /** How much of the view of the point `a` from `e` goes through a window opening (0..1, soft at the edges). */
  const throughWindow = (e, a) => {
    let best = 0;
    if (a.z < R.z0) {
      const t = (R.z0 - e.z) / (a.z - e.z);
      const x = e.x + (a.x - e.x) * t;
      const y = e.y + (a.y - e.y) * t;
      for (const w of PLAN.backWindows) best = Math.max(best, Math.min(x - w.x0, w.x1 - x, y - PLAN.dado, top - y));
    }
    if (a.x > R.x1) {
      const t = (R.x1 - e.x) / (a.x - e.x);
      const z = e.z + (a.z - e.z) * t;
      const y = e.y + (a.y - e.y) * t;
      best = Math.max(best, Math.min(z - S.z0, S.z1 - z, y - S.y0, top - y));
    }
    return THREE.MathUtils.smoothstep(best, 0, C.seen.edge);
  };
  const sinBelow = C.seen.below.map((d) => THREE.MathUtils.degToRad(d));
  /** The share of the card `c` seen through the windows (its base and a little above, across it), if it is under the sun. */
  const seenOf = (c) => {
    if (c.hero) return 0;
    const under = THREE.MathUtils.smoothstep(Math.asin(THREE.MathUtils.clamp(toSun.y, -1, 1)) - c.base, sinBelow[0], sinBelow[1]);
    if (under <= 0) return 0;
    inward.set(-Math.sin(c.azimuth), 0, Math.cos(c.azimuth));
    right.crossVectors(up, inward);
    let sum = 0;
    let n = 0;
    for (const across of [-0.35, 0, 0.35]) {
      for (const lift of [0.03, 0.3]) {
        anchor.set(Math.sin(c.azimuth) * c.distance, Math.tan(c.base) * c.distance + lift * c.h * c.painted.base, -Math.cos(c.azimuth) * c.distance).addScaledVector(right, across * c.w);
        sum += Math.max(...eyes.map((e) => throughWindow(e, anchor)));
        n++;
      }
    }
    return (sum / n) * under;
  };
  let last = null;
  const clock = new THREE.Clock();
  /** The casts in place: the card's own matrix, and its footprint flat at its base, behind it. */
  const placeCasts = () => {
    const t = clock.getElapsedTime();
    const dt = last === null ? 1e3 : Math.min(Math.max(t - last, 0), 0.1);
    last = t;
    const ease = 1 - Math.exp(-dt / C.seen.follow);
    footSeen.value = THREE.MathUtils.smoothstep(toSun.y, 0.35, 0.6); // from a high sun only
    for (const { o, mesh, material } of overhead) {
      mesh.visible = o.shown > 0.002;
      material.uniforms.opacity.value = o.shown;
      mesh.matrix.makeScale(o.w, 1, o.d).setPosition(o.x, o.y, o.z);
    }
    for (const cast of casts) {
      const c = cast.card;
      const shown = c.shown * (c.edge ?? 1);
      const show = shown > 0.002;
      cast.upright.visible = cast.footprint.visible = show;
      if (!show) continue;
      cast.seen += (seenOf(c) - cast.seen) * ease;
      cast.material.uniforms.opacity.value = shown;
      cast.material.uniforms.seen.value = cast.seen;
      cast.upright.matrix.copy(c.mesh.matrixWorld);
      inward.set(-Math.sin(c.azimuth), 0, Math.cos(c.azimuth)); // toward the house
      right.crossVectors(up, inward);
      const depth = c.w * C.deep;
      centre.set(Math.sin(c.azimuth) * c.distance, Math.tan(c.base) * c.distance, -Math.cos(c.azimuth) * c.distance).addScaledVector(inward, -depth / 2);
      cast.footprint.matrix.makeBasis(right, up, inward).scale(size.set(c.w, 1, depth)).setPosition(centre);
    }
  };

  // The march, at a share of the size: two buffers, this frame's and the last (the smoothing).
  const airTargets = [0, 1].map(() => {
    const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    t.texture.name = 'cloud rays: air';
    return t;
  });
  let current = 0;
  const lastViewProjection = new THREE.Matrix4();
  const lastView = new THREE.Matrix4();
  let fresh = true;
  const marchMaterial = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: MARCH,
    uniforms: {
      tDepth: { value: null },
      tShadow: { value: volume ? volume.texture : shadowTarget.texture },
      tHistory: { value: null },
      projectionInverse: { value: camera.projectionMatrixInverse },
      cameraWorld: { value: camera.matrixWorld },
      lastViewProjection: { value: lastViewProjection },
      shadowMatrix: { value: volume ? volume.matrix : shadowMatrix },
      toSun: { value: toSun },
      roomMin: { value: new THREE.Vector3(R.x0, -0.05, R.z0) },
      roomMax: { value: new THREE.Vector3(R.x1, R.top, R.z1) },
      range: { value: new THREE.Vector2(...A.range) },
      thin: { value: A.thin },
      fade: { value: new THREE.Vector2(A.fade.low, A.fade.to) },
      soft: { value: A.soft },
      softGround: { value: C.soft },
      wide: { value: new THREE.Vector2(A.wide.across, A.wide.mip) },
      reach: { value: C.shadow.reach },
      phase: { value: new THREE.Vector3(A.phase.g, hg(A.phase.ref, A.phase.g), A.phase.most) },
      house: { value: new THREE.Vector3(...C.house) },
      keep: { value: 0 },
      frame: { value: 0 },
      from: { value: volume?.from ?? 0 },
    },
    defines: volume ? { VOLUME: 1 } : {},
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(marchMaterial);
  const clearColour = new THREE.Color();
  const eyeNow = new THREE.Vector3();
  const eyeLast = new THREE.Vector3();

  class MarchPass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
    }
    setSize(w, h) {
      for (const t of airTargets) t.setSize(Math.max(1, Math.round(w * C.scale)), Math.max(1, Math.round(h * C.scale)));
      add.uniforms.texel.value.set(1 / Math.max(1, Math.round(w * C.scale)), 1 / Math.max(1, Math.round(h * C.scale)));
      fresh = true;
    }
    render(renderer, writeBuffer, readBuffer) {
      const autoClear = renderer.autoClear;
      const clearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clearColour);
      // 1. the clouds' shadows, from the sun (where it is now)
      if (!volume) {
        aimSun();
        renderer.setRenderTarget(shadowTarget);
        renderer.setClearColor(0xffffff, 1);
        renderer.clear();
        renderer.autoClear = false;
        placeCasts();
        renderer.render(shadowScene, sunCam);
        renderer.autoClear = autoClear;
        renderer.setClearColor(clearColour, clearAlpha);
      }
      // 2. the air and the far land, mixed with the last frames' (none after a jump: a new shot, a step)
      camera.getWorldPosition(eyeNow);
      const jumped = fresh || eyeNow.distanceTo(eyeLast) > 0.5;
      const u = marchMaterial.uniforms;
      u.keep.value = jumped ? 0 : A.keep;
      u.frame.value = (u.frame.value + 1) % 4096;
      u.tDepth.value = readBuffer.depthTexture;
      u.tHistory.value = airTargets[current].texture;
      current = 1 - current;
      renderer.setRenderTarget(airTargets[current]);
      quad.render(renderer);
      add.uniforms.tAir.value = airTargets[current].texture;
      lastView.copy(camera.matrixWorldInverse);
      lastViewProjection.multiplyMatrices(camera.projectionMatrix, lastView);
      eyeLast.copy(eyeNow);
      fresh = false;
    }
  }
  const march = new MarchPass();

  const add = new (class extends Pass {
    constructor() {
      super();
      this.uniforms = {
        tDiffuse: { value: null },
        tAir: { value: airTargets[0].texture },
        tShadow: { value: shadowTarget.texture },
        texel: { value: new THREE.Vector2(1, 1) },
        colour: { value: new THREE.Color() },
        dark: { value: A.dark },
        darkMost: { value: A.darkMost },
        open: { value: A.open },
        ground: { value: new THREE.Vector2() },
      };
      this.material = new THREE.ShaderMaterial({ ...ADD, uniforms: this.uniforms, depthTest: false, depthWrite: false, defines: { CLOUD_VIEW: { ground: 3, shadow: 4 }[view] ?? (view ? 1 : 0) } });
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
  let shade = 0;
  const apply = () => {
    // The time of day (timeOfDay.js): the colour follows the sun's; the clouds showing bring the rays in.
    const cover = THREE.MathUtils.smoothstep(clouds.amount(), C.cover[0], C.cover[1]);
    const s = k * cover * hourK;
    add.uniforms.colour.value.set(A.colour).multiply(sunTint(sun)).multiplyScalar(sun.intensity * A.light * s);
    add.uniforms.dark.value = A.dark * s;
    const g = clouds.amount() > 0 ? shade : 0; // the clouds' shadows on the far land
    add.uniforms.ground.value.set(C.ground, g);
    const was = march.enabled;
    march.enabled = add.enabled = on && !held && (s > 0 || g > 0);
    if (march.enabled && !was) fresh = true;
  };
  return {
    march,
    add,
    /** The Far rays slider: the rays (0..1, the designed look at 0.5). */
    setAmount(a) {
      k = THREE.MathUtils.clamp(a, 0, 1) * 2;
      apply();
    },
    /** The time of day: fainter at noon (the sun high), stronger early and late. */
    setHour(h) {
      hourK = THREE.MathUtils.lerp(1, C.noon, THREE.MathUtils.smoothstep(sunHeight(h), 0.3, 1));
      fresh = true;
      apply();
    },
    /** The Cloud shade slider (0..1): the clouds' shadows on the far land and river. */
    setShade(a) {
      shade = THREE.MathUtils.clamp(a, 0, 1);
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
      for (const t of airTargets) t.dispose();
      marchMaterial.dispose();
      quad.dispose();
      for (const c of casts) {
        c.material.dispose();
        c.foot.dispose();
      }
      for (const o of overhead) o.material.dispose();
      flat.dispose();
      add.material.dispose();
      add.quad.dispose();
    },
  };
}
