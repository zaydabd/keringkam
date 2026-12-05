// God rays from the sun through the gaps between the cloud cards (riverside/cloudLayers.js; the
// user, 2026-12-05: "create a proper cloud god ray approach", then "go with A"). The way games do
// light shafts (GPU Gems 3 ch. 13, "Volumetric Light Scattering as a Post-Process"; Unreal's light
// shafts): a mask of the sky the sun lights, with the clouds cut out of it, smeared away from the
// sun, so each shaft starts at a gap and runs down from it, fanning out and fading.
// - At noon the sun is far above the window, and so are the clouds round it: the mask and the
//   smear are drawn in a wider view of their own (the ray view: from the eye, holding both the
//   frame and the sun), and the frame reads the rays from it. The shafts come down from the sky
//   above the frame.
// - Rays, not haze (the user forbids haze): the mask is smeared twice, with the clouds and without
//   them, and only what the gaps add above their average shows. A clear sky has no rays, and a
//   closed one none either: fewer clouds, fewer rays (the user: "if is less clouds of course it
//   mean less god rays").
// - The shafts are broken up a little round the sun (in the sky's own directions, so they keep
//   still as the view turns): the Look panel's "Ray spacing" sets how far apart.
// - Added before the watercolour, on the outside only (the room's air has the room's beams), in the
//   far air (they come in over the first tens of metres: the garden right outside gets none).
// Every number is a design choice.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { PLAN } from '../world/plan.js';
import { sunTint } from '../timeOfDay.js';
import { CLOUD_LAYER } from '../layers.js';

export const CLOUD_RAYS = {
  size: 640, // px: the ray view's buffers, about this a side (the frame's shape)
  margin: 8, // degrees: the ray view's room round the frame and the sun
  air: [15, 150], // m: the distance over which the outside's air takes the rays in
  halo: [0.2, 1], // the sky that lights: cos(angle to the sun) where it starts, and its power (wide: at noon the frame is far below the sun)
  steps: 48, // samples along each smear
  length: [0.9, 0.35], // the two smears' reach (a share of the way to the sun), the second finer
  decay: 0.975, // each sample's weight, times the last's
  average: 5, // the mip the gaps' average is read at
  contrast: [0.01, 0.2], // what the gaps add above their average, a share of the open sky's: no ray below, a full one above
  strength: 0.6, // the rays' light, times the sun's (at the slider's middle)
  colour: '#ffffff',
  streaks: { share: 0.6, close: 26, far: 9 }, // the break-up: its share, shafts round the sun at Ray spacing 0 .. 1
  cover: [0.08, 0.35], // the share of clouds showing over which the rays come in (none in a clear sky)
};

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const COMMON = /* glsl */ `
  float hash(float p) { return fract(sin(p * 127.1) * 43758.5453); }
  float noise1(float p) { float i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
`;

// The sky the sun lights, in the ray view: toward the sun, above the horizon, broken into shafts round it.
const MASK = /* glsl */ `
  uniform mat4 projectionInverse;
  uniform mat4 cameraWorld;
  uniform vec3 toSun;
  uniform vec3 sunX;
  uniform vec3 sunY;
  uniform vec2 halo;
  uniform vec2 streaks; // share, shafts round the sun
  varying vec2 vUv;
  ${COMMON}
  void main() {
    vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 dir = normalize(mat3(cameraWorld) * (v.xyz / v.w));
    float c = dot(dir, toSun);
    float lit = pow(smoothstep(halo.x, 1.0, c), halo.y) * smoothstep(0.0, 0.08, dir.y);
    float a = atan(dot(dir, sunY), dot(dir, sunX)) / 6.28318531 + 0.5; // round the sun, 0..1
    float s = noise1(a * streaks.y) * 0.65 + noise1(a * streaks.y * 2.3 + 7.0) * 0.35;
    lit *= mix(1.0, smoothstep(0.35, 0.65, s), streaks.x);
    gl_FragColor = vec4(lit, lit, 0.0, 1.0);
  }`;

// How much of the outside's air each pixel looks through (0 the room's own or the garden right
// outside .. 1 the sky), at full size: the add pass can't read the scene's depth (it is the depth
// of the buffer it may draw into).
const OUTSIDE = /* glsl */ `
  uniform sampler2D tDepth;
  uniform mat4 projectionInverse;
  uniform mat4 cameraWorld;
  uniform vec3 roomMin;
  uniform vec3 roomMax;
  uniform vec2 air;
  varying vec2 vUv;
  void main() {
    float d = texture2D(tDepth, vUv).x;
    vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 e = v.xyz / v.w;
    vec3 p = (cameraWorld * vec4(e, 1.0)).xyz;
    bool room = d < 0.99999 && all(greaterThan(p, roomMin)) && all(lessThan(p, roomMax));
    float far = d >= 0.99999 ? 1.0 : smoothstep(air.x, air.y, length(e));
    gl_FragColor = vec4(room ? 0.0 : far);
  }`;

// The cloud cards cut out of the first channel only: dst.r *= 1 - coverage (CustomBlending).
const CUT = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D map;
    uniform float opacity;
    varying vec2 vUv;
    void main() { gl_FragColor = vec4(texture2D(map, vUv).a * opacity, 0.0, 0.0, 1.0); }`,
};

// The smear toward the sun's place in the ray view.
const SMEAR = /* glsl */ `
  uniform sampler2D tMask;
  uniform vec2 sunUv;
  uniform float reach;
  uniform float decay;
  varying vec2 vUv;
  void main() {
    vec2 step = (sunUv - vUv) * reach / float(${CLOUD_RAYS.steps});
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec2 uv = vUv + step * j;
    vec2 sum = vec2(0.0);
    float w = 1.0, total = 0.0;
    for (int i = 0; i < ${CLOUD_RAYS.steps}; i++) {
      sum += texture2D(tMask, uv).rg * w;
      total += w;
      w *= decay;
      uv += step;
    }
    gl_FragColor = vec4(sum / total, 0.0, 1.0);
  }`;

// The rays on the frame: each pixel reads them at its place in the ray view.
const ADD = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tOutside;
    uniform sampler2D tRays;
    uniform sampler2D tMask;
    uniform mat4 projectionInverse;
    uniform mat4 cameraWorld;
    uniform mat4 rayViewProjection;
    uniform float average;
    uniform vec2 contrast;
    uniform vec3 colour;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      #if CLOUD_VIEW == 4
      gl_FragColor = vec4(texture2D(tMask, vUv).rg, 0.0, 1.0); return;
      #endif
      // The room's own pixels get none (its air has the room's beams), nor the garden right outside.
      float outside = texture2D(tOutside, vUv).r;
      if (outside <= 0.0) { gl_FragColor = c; return; }
      vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
      vec4 q = rayViewProjection * vec4(mat3(cameraWorld) * (v.xyz / v.w), 0.0);
      vec2 uv = q.xy / q.w * 0.5 + 0.5; // this pixel's place in the ray view
      if (q.w <= 0.0 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) { gl_FragColor = c; return; } // turned far from the sun
      vec2 r = texture2D(tRays, uv).rg; // through the gaps, and the open sky's own
      vec2 m = textureLod(tRays, uv, average).rg;
      float share = m.y > 1e-4 ? m.x / m.y : 0.0; // how open the sky toward the sun is, here about
      float rays = smoothstep(contrast.x, contrast.y, (r.x - share * r.y) / max(r.y, 1e-3)) * r.y * outside;
      #if CLOUD_VIEW == 1
      gl_FragColor = vec4(vec3(rays), 1.0); return;
      #elif CLOUD_VIEW == 2
      gl_FragColor = vec4(r, share, 1.0); return;
      #elif CLOUD_VIEW == 3
      gl_FragColor = vec4(texture2D(tMask, uv).rg, 0.0, 1.0); return;
      #endif
      gl_FragColor = vec4(c.rgb + colour * rays, c.a);
    }`,
};

/**
 * The god rays through the cloud cards `clouds` (cloudLayers.js) for the scene drawn by `camera`,
 * lit by the directional light `sun`. `view` true shows the rays alone (?cloudview); 'smear' the
 * two smears (red through the gaps, green the open sky's, blue how open); 'mask' the mask (red the
 * gaps, green the open sky) where each pixel reads it; 'rayview' the whole ray view's mask. Gives
 * the composer's buffers a depth texture if they have none. Returns { mask (right after the scene
 * pass), add (after the room's rays), setAmount(a) (0..1, 0.5 the designed look; 0 skips both),
 * setSpacing(s), setOn(on), hold(on), update(), dispose() }.
 */
export function createCloudRays(composer, scene, camera, sun, clouds, view = false) {
  const C = CLOUD_RAYS;
  const R = PLAN.room;
  const depths = [composer.renderTarget1, composer.renderTarget2].filter((rt) => !rt.depthTexture).map((rt) => (rt.depthTexture = new THREE.DepthTexture(1, 1)));
  const toSun = sun.position.clone().sub(sun.target.position).normalize();
  const sunX = new THREE.Vector3(0, 1, 0).cross(toSun).normalize();
  const sunY = toSun.clone().cross(sunX).normalize();
  const opts = { type: THREE.HalfFloatType, depthBuffer: false };
  const maskTarget = new THREE.WebGLRenderTarget(C.size, C.size, opts);
  const smearA = new THREE.WebGLRenderTarget(C.size, C.size, opts);
  const smearB = new THREE.WebGLRenderTarget(C.size, C.size, { ...opts, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  smearB.texture.name = 'cloud rays';
  const outsideTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  outsideTarget.texture.name = 'cloud rays: outside';
  // The ray view: from the eye, the frame's shape, turned and made taller each frame to hold the
  // frame and the sun.
  const rayCam = new THREE.PerspectiveCamera(90, 1, camera.near, camera.far);
  rayCam.layers.set(CLOUD_LAYER);
  const rayViewProjection = new THREE.Matrix4();
  const outsideMaterial = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: OUTSIDE,
    uniforms: {
      tDepth: { value: null },
      projectionInverse: { value: camera.projectionMatrixInverse },
      cameraWorld: { value: camera.matrixWorld },
      roomMin: { value: new THREE.Vector3(R.x0, -0.05, R.z0) },
      roomMax: { value: new THREE.Vector3(R.x1, R.top, R.z1) },
      air: { value: new THREE.Vector2(...C.air) },
    },
    depthTest: false,
    depthWrite: false,
  });

  const maskMaterial = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: MASK,
    uniforms: {
      projectionInverse: { value: rayCam.projectionMatrixInverse },
      cameraWorld: { value: rayCam.matrixWorld },
      toSun: { value: toSun },
      sunX: { value: sunX },
      sunY: { value: sunY },
      halo: { value: new THREE.Vector2(...C.halo) },
      streaks: { value: new THREE.Vector2(C.streaks.share, C.streaks.far) },
    },
    depthTest: false,
    depthWrite: false,
  });
  const smearMaterial = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: SMEAR,
    uniforms: { tMask: { value: null }, sunUv: { value: new THREE.Vector2() }, reach: { value: 1 }, decay: { value: C.decay } },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(maskMaterial);
  // Each card's cut: the same map and opacity as its own material.
  const cuts = clouds.cards.map((c) => {
    const m = new THREE.ShaderMaterial({
      ...CUT,
      uniforms: { map: { value: c.material.map }, opacity: { value: 0 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.OneMinusSrcColorFactor,
    });
    return { card: c, material: m };
  });
  const clip = new THREE.Vector4();
  const ahead = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const eye = new THREE.Vector3();

  /** Turns and makes taller the ray view to hold the frame and the sun, round the eye. */
  const frameRayView = () => {
    camera.getWorldDirection(ahead);
    aim.copy(ahead).add(toSun).normalize(); // halfway between the frame's middle and the sun
    rayCam.fov = Math.min(camera.fov + THREE.MathUtils.radToDeg(ahead.angleTo(toSun)) + 2 * C.margin, 150);
    if (rayCam.aspect !== camera.aspect) {
      rayCam.aspect = camera.aspect;
      const k = Math.sqrt(camera.aspect);
      for (const t of [maskTarget, smearA, smearB]) t.setSize(Math.round(C.size * k), Math.round(C.size / k));
    }
    rayCam.position.copy(camera.getWorldPosition(eye));
    rayCam.up.set(0, 1, 0);
    rayCam.lookAt(aim.add(rayCam.position));
    rayCam.updateProjectionMatrix();
    rayCam.updateMatrixWorld();
    rayViewProjection.multiplyMatrices(rayCam.projectionMatrix, rayCam.matrixWorldInverse);
  };

  class MaskPass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
    }
    setSize(w, h) {
      outsideTarget.setSize(w, h);
    }
    render(renderer, writeBuffer, readBuffer) {
      frameRayView();
      // 0. how much of the outside's air each pixel looks through, for the add pass
      outsideMaterial.uniforms.tDepth.value = readBuffer.depthTexture;
      quad.material = outsideMaterial;
      renderer.setRenderTarget(outsideTarget);
      quad.render(renderer);
      // 1. the sky the sun lights, in the ray view
      quad.material = maskMaterial;
      renderer.setRenderTarget(maskTarget);
      renderer.clear();
      quad.render(renderer);
      // 2. the clouds cut out of it
      const autoClear = renderer.autoClear;
      const background = scene.background;
      const fog = scene.fog;
      renderer.autoClear = false;
      scene.background = null;
      scene.fog = null;
      for (const cut of cuts) {
        cut.saved = cut.card.mesh.material;
        cut.material.uniforms.opacity.value = cut.card.shown;
        cut.card.mesh.material = cut.material;
      }
      renderer.render(scene, rayCam);
      for (const cut of cuts) cut.card.mesh.material = cut.saved;
      scene.background = background;
      scene.fog = fog;
      renderer.autoClear = autoClear;
      // 3. smeared toward the sun, twice (the second finer, over the first)
      clip.set(rayCam.position.x + toSun.x * 1000, rayCam.position.y + toSun.y * 1000, rayCam.position.z + toSun.z * 1000, 1).applyMatrix4(rayViewProjection);
      const s = smearMaterial.uniforms;
      s.sunUv.value.set((clip.x / clip.w) * 0.5 + 0.5, (clip.y / clip.w) * 0.5 + 0.5);
      quad.material = smearMaterial;
      s.tMask.value = maskTarget.texture;
      s.reach.value = C.length[0];
      renderer.setRenderTarget(smearA);
      quad.render(renderer);
      s.tMask.value = smearA.texture;
      s.reach.value = C.length[1];
      renderer.setRenderTarget(smearB);
      quad.render(renderer);
    }
  }
  const add = new (class extends Pass {
    constructor() {
      super();
      this.uniforms = {
        tDiffuse: { value: null },
        tOutside: { value: outsideTarget.texture },
        tRays: { value: smearB.texture },
        tMask: { value: maskTarget.texture },
        projectionInverse: { value: camera.projectionMatrixInverse },
        cameraWorld: { value: camera.matrixWorld },
        rayViewProjection: { value: rayViewProjection },
        average: { value: C.average },
        contrast: { value: new THREE.Vector2(...C.contrast) },
        colour: { value: new THREE.Color() },
      };
      this.material = new THREE.ShaderMaterial({ ...ADD, uniforms: this.uniforms, depthTest: false, depthWrite: false, defines: { CLOUD_VIEW: { smear: 2, mask: 3, rayview: 4 }[view] ?? (view ? 1 : 0) } });
      this.quad = new FullScreenQuad(this.material);
    }
    render(renderer, writeBuffer, readBuffer) {
      this.uniforms.tDiffuse.value = readBuffer.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.quad.render(renderer);
    }
  })();
  const mask = new MaskPass();

  const colour = new THREE.Color();
  let k = 1;
  let on = true;
  let held = false;
  const apply = () => {
    // The time of day (timeOfDay.js): the colour follows the sun's; the clouds showing bring the rays in.
    const cover = THREE.MathUtils.smoothstep(clouds.amount(), C.cover[0], C.cover[1]);
    colour.set(C.colour).multiply(sunTint(sun)).multiplyScalar(sun.intensity * C.strength * k * cover);
    add.uniforms.colour.value.copy(colour);
    mask.enabled = add.enabled = on && !held && k > 0 && cover > 0;
  };
  return {
    mask,
    add,
    /** The Far rays slider (0..1, the designed look at 0.5). */
    setAmount(a) {
      k = THREE.MathUtils.clamp(a, 0, 1) * 2;
      apply();
    },
    /** The Ray spacing slider (0 close .. 1 far apart). */
    setSpacing(sp) {
      maskMaterial.uniforms.streaks.value.y = THREE.MathUtils.lerp(C.streaks.close, C.streaks.far, THREE.MathUtils.clamp(sp, 0, 1));
    },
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
      for (const t of [maskTarget, smearA, smearB, outsideTarget]) t.dispose();
      maskMaterial.dispose();
      outsideMaterial.dispose();
      smearMaterial.dispose();
      quad.dispose();
      for (const c of cuts) c.material.dispose();
      add.material.dispose();
      add.quad.dispose();
    },
  };
}
