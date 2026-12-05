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
//   Each card is drawn twice: as it stands, and laid flat at its base, its footprint (a cumulus is
//   about as deep as it is wide; from a high sun a card alone is a thin sliver, so its shadow was
//   too). The gaps between the clumps of a broken cloud are the gaps between the rays.
// - Only the clouds seen from the room draw shafts in the air (the user, 2026-12-06: from the
//   window "we wouldn't be able to see those clouds at the top"; the first try's thin torn edges
//   looked "like a shower"): each bit of a cloud asks the scene's depth whether it is seen where
//   it falls on screen (the sky there, not the room or the window's frame), and the map keeps two
//   channels, every cloud (red) and the seen ones (green).
// - Every cloud, seen or not (the ones above the house too), shades the land and the river where
//   its shadow falls (the user: "the shadow and reflections on the river and clouds above the
//   house" matter): the far surfaces lose the sun's share of their light under a cloud, and gain
//   it in the sun while the house is under one (the scene's sun is dimmed by the cloud over the
//   house, index.js Cloud shade), by the Cloud shade slider.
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

export const CLOUD_RAYS = {
  shadow: { size: 1024, reach: 1500 }, // the clouds' shadow map: px a side, m round the house it covers
  deep: 0.6, // a cloud's footprint: its depth away from the house, of its width
  fade: { low: 0.3, to: 300 }, // the rays fade going down: their share at the ground, and m up to which they come in
  scale: 0.5, // the march's buffer, times the drawing buffer a side
  steps: 40, // samples along each line of sight
  air: [25, 1300], // m: the march starts past the garden and stops at the sky's far edge
  thin: 900, // m: the air's thickness halves every this much higher (dust and moisture sit low)
  soft: 60, // m: the shafts' least softness (wide and soft, no thin streaks: the user, 2026-12-06) (they soften further from the cloud: the sun is half a degree across)
  average: 6, // the mip the average lit share is read at
  phase: { g: 0.6, ref: 0.69 }, // forward throw; cos(angle to the sun) the strength is set at (the window view)
  light: 0.003, // the light a metre of lit air above the average adds, times the sun's (at the slider's middle)
  dark: 0.0006, // the share a metre of shaded air below the average takes away
  darkMost: 0.12, // the most a shadow band takes away
  open: 0.45, // over the bright open sky, the rays' share (they barely show against it)
  noon: 0.25, // at noon, the rays' share of their strength early and late (the sun high: less air, shorter shadows)
  colour: '#fff4e6', // the scattered sun: white (Mie scattering), as the room's beams
  cover: [0.08, 0.35], // the share of clouds showing over which the rays come in (none in a clear sky)
  ground: 0.6, // the far land and river: the share of their light that is the sun's (its Cloud shade share lost under a cloud's shadow)
  house: [0, 6, 0], // m: where the house's own cloud cover is read (the scene's sun follows it)
};

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

// The clouds' shadow map: red, the light kept past the cards (each card multiplies it by 1 - its
// coverage); green, the same for the parts of them seen from the room; alpha, the lowest card along the sunlight (MIN blending), as 0.5 + metres toward the
// sun / 10000 (1, the clear value, for none).
const SHADOW = {
  vertexShader: /* glsl */ `
    uniform vec3 toSun;
    varying vec2 vUv;
    varying float vAlong;
    varying vec3 vWorld;
    void main() {
      vUv = uv;
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz;
      vAlong = dot(w.xyz, toSun);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D map;
    uniform sampler2D tSceneDepth;
    uniform mat4 viewProjection; // the room's camera
    uniform float opacity;
    varying vec2 vUv;
    varying float vAlong;
    varying vec3 vWorld;
    void main() {
      float a = texture2D(map, vUv).a * opacity;
      #ifdef FOOTPRINT
      // the footprint rounded (the card's flat base is no edge of a cloud seen from above)
      a *= 1.0 - smoothstep(0.55, 1.0, length((vUv - 0.5) * 2.0));
      #endif
      if (a < 0.02) discard;
      // seen from the room: on screen, and nothing nearer there (the sky behind it, not the room,
      // the window's frame or the bridge)
      vec4 c = viewProjection * vec4(vWorld, 1.0);
      float seen = 0.0;
      #ifndef OVERHEAD // the clouds overhead are never seen
      if (c.w > 0.0) {
        vec3 n = c.xyz / c.w;
        vec2 s = n.xy * 0.5 + 0.5;
        if (all(greaterThan(s, vec2(0.0))) && all(lessThan(s, vec2(1.0)))) seen = step(n.z * 0.5 + 0.5, texture2D(tSceneDepth, s).x + 1e-6);
      }
      #endif
      gl_FragColor = vec4(a, a * seen, 0.0, 0.5 + vAlong / 10000.0);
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
  uniform vec2 fade; // the share at the ground, m up to which they come in
  uniform float soft;
  uniform float reach;
  uniform vec2 phase; // g, the phase at the reference angle
  uniform vec3 house;
  varying vec2 vUv;
  // How much of the sun p sees past the clouds (1 all .. 0 none), softened by a few taps: past the
  // seen ones (seen) or all of them.
  float sunSeen(vec3 p, bool seen) {
    vec4 q = shadowMatrix * vec4(p, 1.0);
    vec2 uv = q.xy * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 1.0;
    float along = 0.5 + dot(p, toSun) / 10000.0;
    float low = textureLod(tShadow, uv, 0.0).a; // no mips: lod 0, in a loop
    float spread = soft + clamp((low - along) * 10000.0 * 0.0087, 0.0, soft * 2.0); // m: half a degree, from the cloud
    float r = spread / (2.0 * reach);
    float k = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398 + 0.39; // a ring of 8, as a disc's blur (no doubled edges)
      vec4 t = textureLod(tShadow, uv + r * vec2(cos(a), sin(a)), 0.0);
      k += t.a > along ? (seen ? t.g : t.r) : 1.0; // only what is beyond a card, away from the sun, is in its shadow
    }
    return k * 0.125;
  }
  void main() {
    float d = texture2D(tDepth, vUv).x;
    vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 e = v.xyz / v.w;
    vec3 eye = (cameraWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 p = (cameraWorld * vec4(e, 1.0)).xyz;
    bool room = d < 0.99999 && all(greaterThan(p, roomMin)) && all(lessThan(p, roomMax));
    float end = d >= 0.99999 ? air.y : min(length(e), air.y);
    if (room || end <= air.x) { gl_FragColor = vec4(0.0); return; } // the room, and the garden (it follows the house's sun)
    // the far land and river: the sun it gets past every cloud, against the house's
    float home = sunSeen(house, false);
    float ground = d < 0.99999 ? sunSeen(p, false) - home : 0.0;
    vec3 dir = normalize(p - eye);
    float g = phase.x;
    float ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * dot(dir, toSun), 1.5) / phase.y;
    float dt = (end - air.x) / float(${CLOUD_RAYS.steps});
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float lit = 0.0, total = 0.0;
    for (int i = 0; i < ${CLOUD_RAYS.steps}; i++) {
      vec3 s = eye + dir * (air.x + (float(i) + j) * dt);
      float dense = exp2(-max(s.y, 0.0) / thin) * mix(fade.x, 1.0, smoothstep(0.0, fade.y, s.y)); // strongest under the clouds, fading going down
      lit += sunSeen(s, true) * dense;
      total += dense;
    }
    gl_FragColor = vec4(lit * dt * ph, total * dt * ph, ground, home);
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
    uniform vec2 ground; // the sun's share of the far land's light, the Cloud shade (the share of the sun a cloud takes)
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      #if CLOUD_VIEW == 4
      gl_FragColor = vec4(texture2D(tShadow, vUv).rgb, 1.0); return;
      #endif
      vec4 r = textureLod(tAir, vUv, 1.0); // m of lit air, m of air (a mip up: the march's jitter smoothed); the far land's sun against the house's
      if (r.y <= 0.0) { gl_FragColor = c; return; } // the room's own, and the garden right outside
      // the clouds' shadows on the far land and river, and the sun on them while the house is shaded:
      // it was lit by the house's sun (dimmed by the cloud over the house, index.js), it should be by its own
      float home = 1.0 - ground.y * (1.0 - r.w);
      c.rgb *= 1.0 + ground.x * ground.y * r.z / max(1.0 - ground.x + ground.x * home, 0.05);
      vec2 m = textureLod(tAir, vUv, average).rg;
      float share = m.y > 1e-4 ? m.x / m.y : 1.0; // the lit share of the air round about
      float beyond = r.x - share * r.y; // m: + a lit gap's light, - a cloud's shadow
      // they barely show against the bright open sky
      float f = mix(1.0, open, smoothstep(0.4, 1.2, dot(c.rgb, vec3(0.2126, 0.7152, 0.0722))));
      #if CLOUD_VIEW == 1
      gl_FragColor = vec4(vec3(0.5 + beyond * 0.004 * f), 1.0); return;
      #elif CLOUD_VIEW == 2
      gl_FragColor = vec4(vec3(r.x / max(r.y, 1e-4)), 1.0); return;
      #elif CLOUD_VIEW == 3
      gl_FragColor = vec4(vec3(0.5 + 0.5 * r.z), 1.0); return;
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
 * (0..1, 0.5 the designed look), setShade(a) (the Cloud shade slider, 0..1: the clouds' shadows on
 * the far land; both 0 skips both passes), setHour(h), setSpacing() (none: the clouds space them),
 * setOn(on), hold(on), update(), dispose() }.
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
  // what the room's camera sees, for the clouds seen from it
  const seen = { tSceneDepth: { value: null }, viewProjection: { value: new THREE.Matrix4() } };
  const casts = clouds.cards.map((c) => ({
    card: c,
    material: new THREE.ShaderMaterial({
      ...SHADOW,
      uniforms: { map: { value: c.material.map }, opacity: { value: 0 }, toSun: { value: toSun }, ...seen },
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
  // The clouds overhead (cloudLayers.js): their footprints only, never seen.
  const overhead = (clouds.overhead ?? []).map((o) => {
    const material = casts[0].material.clone();
    material.uniforms = { ...casts[0].material.uniforms, map: { value: o.texture }, opacity: { value: 0 } };
    material.defines = { OVERHEAD: 1 };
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
      fade: { value: new THREE.Vector2(C.fade.low, C.fade.to) },
      soft: { value: C.soft },
      reach: { value: C.shadow.reach },
      phase: { value: new THREE.Vector2(C.phase.g, hg(C.phase.ref, C.phase.g)) },
      house: { value: new THREE.Vector3(...C.house) },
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
      const clearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clearColour);
      renderer.setRenderTarget(shadowTarget);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear();
      renderer.autoClear = false;
      seen.tSceneDepth.value = readBuffer.depthTexture;
      seen.viewProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      placeCasts();
      renderer.render(shadowScene, sunCam);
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
        ground: { value: new THREE.Vector2() },
      };
      this.material = new THREE.ShaderMaterial({ ...ADD, uniforms: this.uniforms, depthTest: false, depthWrite: false, defines: { CLOUD_VIEW: { lit: 2, ground: 3, shadow: 4 }[view] ?? (view ? 1 : 0) } });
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
    add.uniforms.colour.value.set(C.colour).multiply(sunTint(sun)).multiplyScalar(sun.intensity * C.light * s);
    add.uniforms.dark.value = C.dark * s;
    const g = clouds.amount() > 0 ? shade : 0; // the clouds' shadows on the far land
    add.uniforms.ground.value.set(C.ground, g);
    march.enabled = add.enabled = on && !held && (s > 0 || g > 0);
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
      airTarget.dispose();
      marchMaterial.dispose();
      quad.dispose();
      for (const c of casts) {
        c.material.dispose();
        c.foot.dispose();
      }
      for (const o of overhead) {
        o.material.dispose();
      }
      flat.dispose();
      add.material.dispose();
      add.quad.dispose();
    },
  };
}
