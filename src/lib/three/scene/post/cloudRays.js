// The sun's light round the cloud cards (riverside/cloudLayers.js) outside: their shadows on the
// land and river, and beams of light hanging from the clouds you can see.
// - Shadows (the user, 2026-12-06: "the shadow and reflections on the river and clouds above the
//   house"): the cards drawn from the sun (an orthographic view along the sunlight) into a map of
//   how much light each line from the sun keeps past them. Each card is drawn twice, as it stands
//   and laid flat at its base (its footprint: from a high sun a card alone is a thin sliver), and
//   the unseen clouds overhead add their footprints. The far land and river lose the sun's share
//   of their light under a shadow (by the Cloud shade slider), and keep their sun while the house
//   is under one (the scene's sun is dimmed by the cloud over the house, index.js).
// - Beams (the user, 2026-12-06: the marched rays were "glitchy when I move the camera", "not so
//   focused on the clouds that I can see", "still coming from the top where I can't see the clouds...
//   focus on the window view"): soft beams that hang from each cloud's flat base along the
//   sunlight, widening a little and fading as they go down (crepuscular rays are the lit air
//   between the clouds' shadows, parallel; perspective fans them). They are things in the world,
//   so turning the view cannot move them. A cloud has beams only while it can be seen: its base in
//   the frame and seen through one of the room's window openings (not above the frame, not behind
//   the wall); they fade in and out as it comes and goes. Brightest toward the sun (the air throws
//   light forward, Henyey-Greenstein), fainter over the bright open sky, faint at noon (the sun
//   high), stronger early and late. Each beam slowly brightens and dims, as the gaps in a cloud
//   open and close.
// - Added after the watercolour's pigment, before the glow and the tone map, as the room's beams.
// Every number is a design choice.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { PLAN } from '../world/plan.js';
import { sunTint, sunHeight } from '../timeOfDay.js';

export const CLOUD_RAYS = {
  shadow: { size: 1024, reach: 1500 }, // the clouds' shadow map: px a side, m round the house it covers
  deep: 0.6, // a cloud's footprint: its depth away from the house, of its width
  soft: 30, // m: the shadows' softness on the land
  scale: 0.5, // the shadows' and beams' buffers, times the drawing buffer a side
  ground: 0.6, // the far land and river: the share of their light that is the sun's (its Cloud shade share lost under a cloud's shadow)
  house: [0, 6, 0], // m: where the house's own cloud cover is read (the scene's sun follows it)
  beams: {
    per: 3, // beams a cloud
    spread: 0.36, // how far along its base from the middle they hang, of its width
    width: [0.05, 0.1], // of the cloud's width, at the top
    widen: 0.6, // how much wider they are at the bottom
    up: 0.2, // where they start inside the cloud, above its base, of its height (they fade in from there)
    fadeIn: 0.14, // of its length: how far down it takes to come in (it comes out of the cloud)
    reach: 1500, // m: the longest a beam runs down along the sunlight
    light: 0.07, // the light a beam's core adds, times the sun's (at the slider's middle, the reference angle)
    phase: { g: 0.6, ref: 0.69 }, // forward throw; cos(angle to the sun) the strength is set at (the window view)
    side: [-0.3, 0.4], // cos(angle to the sun) over which they come in (only the sun's side of the sky)
    open: 0.6, // over the bright open sky, their share (they show less against it)
    breathe: { amount: 0.45, speed: [0.03, 0.08] }, // how much and how fast (Hz) each slowly brightens and dims
    edge: 0.12, // m: the window openings' soft edge (a cloud fades out as the frame covers it)
    screen: 0.08, // of the half frame: the soft edge at the frame's sides
    follow: 0.5, // s: how quickly a beam follows its cloud coming into or out of view
  },
  noon: 0.3, // at noon, the beams' share of their strength early and late
  cover: [0.08, 0.35], // the share of clouds showing over which the beams come in
};

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

// The clouds' shadow map: red, the light kept past the cards (each card multiplies it by 1 - its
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
      #ifdef FOOTPRINT
      // the footprint rounded (the card's flat base is no edge of a cloud seen from above)
      a *= 1.0 - smoothstep(0.55, 1.0, length((vUv - 0.5) * 2.0));
      #endif
      if (a < 0.02) discard;
      gl_FragColor = vec4(a, 0.0, 0.0, 0.5 + vAlong / 10000.0);
    }`,
};

// For each outside pixel: the sun its surface gets past every cloud, against the house's.
const GROUND = /* glsl */ `
  uniform sampler2D tDepth;
  uniform sampler2D tShadow;
  uniform mat4 projectionInverse;
  uniform mat4 cameraWorld;
  uniform mat4 shadowMatrix;
  uniform vec3 toSun;
  uniform vec3 roomMin;
  uniform vec3 roomMax;
  uniform float soft;
  uniform float reach;
  uniform vec3 house;
  varying vec2 vUv;
  // How much of the sun p sees past the clouds (1 all .. 0 none), softened by a ring of taps.
  float sunSeen(vec3 p) {
    vec4 q = shadowMatrix * vec4(p, 1.0);
    vec2 uv = q.xy * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 1.0;
    float along = 0.5 + dot(p, toSun) / 10000.0;
    float r = soft / (2.0 * reach);
    float k = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398 + 0.39;
      vec4 t = textureLod(tShadow, uv + r * vec2(cos(a), sin(a)), 0.0);
      k += t.a > along ? t.r : 1.0; // only what is beyond a card, away from the sun, is in its shadow
    }
    return k * 0.125;
  }
  void main() {
    float d = texture2D(tDepth, vUv).x;
    if (d >= 0.99999) { gl_FragColor = vec4(0.0); return; } // the sky
    vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 p = (cameraWorld * vec4(v.xyz / v.w, 1.0)).xyz;
    bool room = all(greaterThan(p, roomMin)) && all(lessThan(p, roomMax));
    if (room || length(v.xyz / v.w) < 25.0) { gl_FragColor = vec4(0.0); return; } // the room, and the garden (it follows the house's sun)
    float home = sunSeen(house);
    gl_FragColor = vec4(sunSeen(p) - home, home, 1.0, 1.0);
  }`;

// The beams: a quad each, instanced. position.x across (-1..1), position.y down the beam (0..1).
const BEAM = {
  vertexShader: /* glsl */ `
    attribute vec3 iTop; // where it starts, inside the cloud
    attribute vec4 iBeam; // width at the top (m), length (m), seed, strength (0..1)
    varying float vSeed;
    uniform vec3 toSun;
    uniform float widen;
    varying vec2 vAt; // across, down
    varying float vStrength;
    varying vec3 vWorld;
    void main() {
      vec3 down = -toSun;
      float s = position.y;
      vec3 p = iTop + down * s * iBeam.y;
      vec3 side = normalize(cross(down, normalize(p - cameraPosition))); // faces the eye, round its own line
      p += side * position.x * 0.5 * iBeam.x * (1.0 + widen * s);
      vAt = vec2(position.x, s);
      vStrength = iBeam.w;
      vSeed = iBeam.z;
      vWorld = p;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tSceneDepth;
    uniform vec2 size; // the buffer's px
    uniform vec2 clip; // the camera's near, far
    uniform vec3 toSun;
    uniform vec2 phase; // g, the phase at the reference angle
    uniform vec2 side; // cos(angle to the sun) over which they come in
    uniform float fadeIn;
    varying float vSeed;
    varying vec2 vAt;
    varying float vStrength;
    varying vec3 vWorld;
    float viewDepth(float d) { return clip.x * clip.y / (clip.y - d * (clip.y - clip.x)); }
    void main() {
      // hidden behind what the scene drew there (the bridge, the far bank, the house)
      float scene = viewDepth(texture2D(tSceneDepth, gl_FragCoord.xy / size).x);
      if (viewDepth(gl_FragCoord.z) > scene * 1.002) discard;
      float x = vAt.x;
      float k = exp(-4.0 * x * x) * (1.0 - x * x); // soft both sides
      k *= 0.6 + 0.4 * sin(x * 7.0 + vSeed * 3.0) * sin(x * 3.1 - vSeed); // a few streaks along it
      k *= smoothstep(0.0, fadeIn, vAt.y) * pow(1.0 - vAt.y, 2.0); // out of the cloud, fading going down
      vec3 dir = normalize(vWorld - cameraPosition);
      float c = dot(dir, toSun);
      float g = phase.x;
      k *= (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) / phase.y * smoothstep(side.x, side.y, c);
      gl_FragColor = vec4(vec3(k * vStrength), 1.0);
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
    uniform sampler2D tGround;
    uniform sampler2D tBeams;
    uniform sampler2D tShadow;
    uniform vec3 colour; // the light a beam's core adds
    uniform float open;
    uniform vec2 ground; // the sun's share of the far land's light, the Cloud shade (the share of the sun a cloud takes)
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      #if CLOUD_VIEW == 4
      gl_FragColor = vec4(texture2D(tShadow, vUv).rgb, 1.0); return;
      #endif
      vec4 r = texture2D(tGround, vUv); // the far land's sun against the house's, the house's, outside
      #if CLOUD_VIEW == 3
      gl_FragColor = vec4(vec3(0.5 + 0.5 * r.x), 1.0); return;
      #endif
      // the clouds' shadows on the far land and river, and the sun on them while the house is shaded:
      // it was lit by the house's sun (dimmed by the cloud over the house, index.js), it should be by its own
      if (r.z > 0.5) {
        float home = 1.0 - ground.y * (1.0 - r.y);
        c.rgb *= 1.0 + ground.x * ground.y * r.x / max(1.0 - ground.x + ground.x * home, 0.05);
      }
      float b = texture2D(tBeams, vUv).r;
      #if CLOUD_VIEW == 1
      gl_FragColor = vec4(vec3(b), 1.0); return;
      #endif
      // they show less against the bright open sky
      float f = mix(1.0, open, smoothstep(0.4, 1.2, dot(c.rgb, vec3(0.2126, 0.7152, 0.0722))));
      gl_FragColor = vec4(c.rgb + colour * b * f, c.a);
    }`,
};

/**
 * The cloud cards' shadows and beams (`clouds`, cloudLayers.js) for the scene drawn by `camera`, lit
 * by the directional light `sun`. `view` true shows the beams alone (?cloudview); 'ground' the
 * land's shadows (grey 0.5 none); 'shadow' the clouds' shadow map. Gives the composer's buffers a
 * depth texture if they have none. Returns { march (right after the scene pass), add (after the
 * watercolour's pigment), setAmount(a) (the beams, 0..1, 0.5 the designed look), setShade(a) (the
 * Cloud shade slider, 0..1: the shadows on the far land; both 0 skips both passes), setHour(h),
 * setSpacing() (none), setOn(on), hold(on), update(), dispose() }.
 */
export function createCloudRays(composer, scene, camera, sun, clouds, view = false) {
  const C = CLOUD_RAYS;
  const B = C.beams;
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
  sunCam.updateMatrixWorld();
  const shadowMatrix = new THREE.Matrix4().multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
  // The clouds as the sun sees them: each card as it stands, and its footprint.
  const shadowScene = new THREE.Scene();
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // +v away (-z), facing up
  const up = new THREE.Vector3(0, 1, 0);
  const inward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const size = new THREE.Vector3();
  const castMaterial = (map) =>
    new THREE.ShaderMaterial({
      ...SHADOW,
      uniforms: { map: { value: map }, opacity: { value: 0 }, toSun: { value: toSun } },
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
  const casts = clouds.cards.map((c) => ({ card: c, material: castMaterial(c.material.map) }));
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
  // The clouds overhead (cloudLayers.js): their footprints only.
  const overhead = (clouds.overhead ?? []).map((o) => {
    const material = castMaterial(o.texture);
    const mesh = new THREE.Mesh(flat, material);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    shadowScene.add(mesh);
    return { o, mesh, material };
  });
  /** The casts in place: the card's own matrix, and its footprint flat at its base, behind it. */
  const placeCasts = () => {
    for (const { o, mesh, material } of overhead) {
      mesh.visible = o.shown > 0.002;
      material.uniforms.opacity.value = o.shown;
      mesh.matrix.makeScale(o.w, 1, o.d).setPosition(o.x, o.y, o.z);
    }
    for (const cast of casts) {
      const c = cast.card;
      const show = c.shown > 0.002;
      cast.upright.visible = cast.footprint.visible = show;
      if (!show) continue;
      cast.material.uniforms.opacity.value = c.shown;
      cast.upright.matrix.copy(c.mesh.matrixWorld);
      inward.set(-Math.sin(c.azimuth), 0, Math.cos(c.azimuth)); // toward the house
      right.crossVectors(up, inward);
      const depth = c.w * C.deep;
      centre.set(Math.sin(c.azimuth) * c.distance, Math.tan(c.base) * c.distance, -Math.cos(c.azimuth) * c.distance).addScaledVector(inward, -depth / 2);
      cast.footprint.matrix.makeBasis(right, up, inward).scale(size.set(c.w, 1, depth)).setPosition(centre);
    }
  };

  // The far land's shadows, at a share of the size.
  const groundTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  groundTarget.texture.name = 'cloud rays: ground';
  const groundMaterial = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: GROUND,
    uniforms: {
      tDepth: { value: null },
      tShadow: { value: shadowTarget.texture },
      projectionInverse: { value: camera.projectionMatrixInverse },
      cameraWorld: { value: camera.matrixWorld },
      shadowMatrix: { value: shadowMatrix },
      toSun: { value: toSun },
      roomMin: { value: new THREE.Vector3(R.x0, -0.05, R.z0) },
      roomMax: { value: new THREE.Vector3(R.x1, R.top, R.z1) },
      soft: { value: C.soft },
      reach: { value: C.shadow.reach },
      house: { value: new THREE.Vector3(...C.house) },
    },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(groundMaterial);

  // The beams: three a card, placed each frame.
  const beamTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  beamTarget.texture.name = 'cloud rays: beams';
  const quadGeometry = new THREE.PlaneGeometry(2, 1, 1, 8).translate(0, 0.5, 0);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quadGeometry.index;
  geometry.setAttribute('position', quadGeometry.getAttribute('position'));
  const beams = [];
  let seedR = 0x2545f491;
  const rand = () => ((seedR = (seedR * 1664525 + 1013904223) >>> 0) / 4294967296);
  /** The card's cover (0..1) at `along` (of its width from the middle), just above its base. */
  const coverAt = (card, along) => {
    const A = card.painted.alpha;
    const u = THREE.MathUtils.clamp(0.5 + along, 0, 1);
    const v = THREE.MathUtils.clamp(card.painted.base - 0.06, 0, 1); // from the top
    return A.data[(Math.min(A.h - 1, Math.floor(v * A.h)) * A.w + Math.min(A.w - 1, Math.floor(u * A.w))) * 2];
  };
  for (const card of clouds.cards) {
    for (let j = 0; j < B.per; j++) {
      // under the cloud's body (it comes out of the cloud, not the clear sky beside it): the best of a few tries in its share of the base
      let along = 0;
      let cover = -1;
      for (let n = 0; n < 8; n++) {
        const a = ((j + rand()) / B.per - 0.5) * 2 * B.spread;
        const c = coverAt(card, a);
        if (c > cover) (cover = c), (along = a);
      }
      beams.push({ card, along, cover: THREE.MathUtils.smoothstep(cover, 0.3, 0.8), width: THREE.MathUtils.lerp(B.width[0], B.width[1], rand()), phase: rand() * Math.PI * 2, speed: THREE.MathUtils.lerp(B.breathe.speed[0], B.breathe.speed[1], rand()) * Math.PI * 2, seen: 0 });
    }
  }
  const tops = new THREE.InstancedBufferAttribute(new Float32Array(beams.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const params = new THREE.InstancedBufferAttribute(new Float32Array(beams.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('iTop', tops);
  geometry.setAttribute('iBeam', params);
  geometry.instanceCount = beams.length;
  const beamUniforms = {
    tSceneDepth: { value: null },
    size: { value: new THREE.Vector2(1, 1) },
    clip: { value: new THREE.Vector2(camera.near, camera.far) },
    toSun: { value: toSun },
    widen: { value: B.widen },
    fadeIn: { value: B.fadeIn },
    phase: { value: new THREE.Vector2(B.phase.g, hg(B.phase.ref, B.phase.g)) },
    side: { value: new THREE.Vector2(...B.side) },
  };
  const beamMaterial = new THREE.ShaderMaterial({ ...BEAM, uniforms: beamUniforms, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beamMesh = new THREE.Mesh(geometry, beamMaterial);
  beamMesh.frustumCulled = false;
  const beamScene = new THREE.Scene();
  beamScene.add(beamMesh);

  // The window openings a cloud can be seen through: the back wall's windows, and the side window.
  const W = PLAN.window;
  const S = PLAN.sideWindow;
  const top = W.valance[0];
  const eye = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const ndc = new THREE.Vector3();
  /** How much of the room's view of the point `a` from `e` goes through a window opening (0..1, soft at the edges). */
  const throughWindow = (e, a) => {
    if (e.z < R.z0 || e.x > R.x1) return 1; // the eye outside the room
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
    return THREE.MathUtils.smoothstep(best, 0, B.edge);
  };
  /** How far inside the frame the point `a` is (0 out .. 1 well in). */
  const inFrame = (a) => {
    ndc.copy(a).project(camera);
    if (ndc.z > 1) return 0;
    const m = Math.max(Math.abs(ndc.x), Math.abs(ndc.y));
    return 1 - THREE.MathUtils.smoothstep(m, 1 - B.screen, 1);
  };
  let last = null;
  /** The beams under the clouds in view, at time `t` (s). */
  const placeBeams = (t) => {
    const dt = last === null ? 1e3 : Math.min(Math.max(t - last, 0), 0.1);
    last = t;
    const ease = 1 - Math.exp(-dt / B.follow);
    camera.getWorldPosition(eye);
    const lift = 1 / Math.max(toSun.y, 0.1);
    beams.forEach((b, i) => {
      const c = b.card;
      const shown = c.shown * (c.mesh.visible !== false ? 1 : 0);
      inward.set(-Math.sin(c.azimuth), 0, Math.cos(c.azimuth));
      right.crossVectors(up, inward);
      anchor.set(Math.sin(c.azimuth) * c.distance, Math.tan(c.base) * c.distance, -Math.cos(c.azimuth) * c.distance).addScaledVector(right, b.along * c.w);
      // seen: the cloud's base there, and a little above it (inside the cloud), in the frame and through a window
      let seen = 0;
      if (shown > 0.002) {
        for (const lift2 of [0.02, 0.2]) {
          anchor.y += lift2 * c.h;
          seen += 0.5 * inFrame(anchor) * throughWindow(eye, anchor);
          anchor.y -= lift2 * c.h;
        }
      }
      b.seen += (seen - b.seen) * ease;
      anchor.y += B.up * c.h;
      tops.setXYZ(i, anchor.x, anchor.y, anchor.z);
      const breathe = 1 - B.breathe.amount * (0.5 + 0.5 * Math.sin(t * b.speed + b.phase));
      params.setXYZW(i, b.width * c.w, Math.min(anchor.y * lift, B.reach), b.phase, b.seen * shown * b.cover * breathe);
    });
    tops.needsUpdate = true;
    params.needsUpdate = true;
  };
  const clearColour = new THREE.Color();
  const clock = new THREE.Clock();
  let beamsOn = false;

  class MarchPass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
    }
    setSize(w, h) {
      const sw = Math.max(1, Math.round(w * C.scale));
      const sh = Math.max(1, Math.round(h * C.scale));
      groundTarget.setSize(sw, sh);
      beamTarget.setSize(sw, sh);
      beamUniforms.size.value.set(sw, sh);
    }
    render(renderer, writeBuffer, readBuffer) {
      const autoClear = renderer.autoClear;
      const clearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clearColour);
      // 1. the clouds' shadows, from the sun
      renderer.setRenderTarget(shadowTarget);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear();
      renderer.autoClear = false;
      placeCasts();
      renderer.render(shadowScene, sunCam);
      // 2. the beams under the clouds in view
      renderer.setRenderTarget(beamTarget);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      if (beamsOn) {
        placeBeams(clock.getElapsedTime());
        beamUniforms.tSceneDepth.value = readBuffer.depthTexture;
        beamUniforms.clip.value.set(camera.near, camera.far);
        renderer.render(beamScene, camera);
      }
      renderer.autoClear = autoClear;
      renderer.setClearColor(clearColour, clearAlpha);
      // 3. the far land's sun
      groundMaterial.uniforms.tDepth.value = readBuffer.depthTexture;
      renderer.setRenderTarget(groundTarget);
      quad.render(renderer);
    }
  }
  const march = new MarchPass();

  const add = new (class extends Pass {
    constructor() {
      super();
      this.uniforms = {
        tDiffuse: { value: null },
        tGround: { value: groundTarget.texture },
        tBeams: { value: beamTarget.texture },
        tShadow: { value: shadowTarget.texture },
        colour: { value: new THREE.Color() },
        open: { value: B.open },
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
    // The time of day (timeOfDay.js): the colour follows the sun's; the clouds showing bring the beams in.
    const cover = THREE.MathUtils.smoothstep(clouds.amount(), C.cover[0], C.cover[1]);
    const s = k * cover * hourK;
    add.uniforms.colour.value.set(0xffffff).multiply(sunTint(sun)).multiplyScalar(sun.intensity * B.light * s);
    beamsOn = s > 0;
    const g = clouds.amount() > 0 ? shade : 0; // the clouds' shadows on the far land
    add.uniforms.ground.value.set(C.ground, g);
    march.enabled = add.enabled = on && !held && (s > 0 || g > 0);
  };
  return {
    march,
    add,
    /** The Far rays slider: the beams (0..1, the designed look at 0.5). */
    setAmount(a) {
      k = THREE.MathUtils.clamp(a, 0, 1) * 2;
      apply();
    },
    /** The time of day: fainter at noon (the sun high), stronger early and late. */
    setHour(h) {
      hourK = THREE.MathUtils.lerp(1, C.noon, THREE.MathUtils.smoothstep(sunHeight(h), 0.3, 1));
      apply();
    },
    /** The Cloud shade slider (0..1): the clouds' shadows on the far land and river. */
    setShade(a) {
      shade = THREE.MathUtils.clamp(a, 0, 1);
      apply();
    },
    /** The Ray spacing slider: none here (the clouds space the beams). */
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
    /** Each frame: the beams follow the clouds showing and the sun's strength. */
    update: apply,
    dispose() {
      for (const d of depths) d.dispose();
      shadowTarget.dispose();
      groundTarget.dispose();
      beamTarget.dispose();
      groundMaterial.dispose();
      quad.dispose();
      for (const c of casts) {
        c.material.dispose();
        c.foot.dispose();
      }
      for (const o of overhead) o.material.dispose();
      flat.dispose();
      quadGeometry.dispose();
      geometry.dispose();
      beamMaterial.dispose();
      add.material.dispose();
      add.quad.dispose();
    },
  };
}
