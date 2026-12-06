// Takram's clouds (the user, 2026-12-06: "lets just go with takram fully", then "both" for the rays):
// @takram/three-clouds (MIT) draws volumetric clouds in layers over the earth, with its own sun
// shadow map (a Beer shadow map in cascades), a quarter-size march with a temporal upscale, and the
// "shadow length" (how many metres of each line of sight are in a cloud's shadow) for the god rays.
// It works in earth coordinates, so the house is put on the globe at Kuching (east +x, north -z,
// up +y) and the sun our time of day sets (timeOfDay.js) is turned into earth coordinates for it.
// Its light is in physical units: it is brought to the scene's by `scale` (the scene divided by
// it before, and multiplied after).
// Two ways for the rays (?takram=a or ?takram=b):
// - A: takram's own atmosphere (@takram/three-atmosphere's aerial perspective): its sky in place of
//   the painted dome, the far air's light (haze), and the clouds' shadow taken out of the air along
//   each line of sight: the rays are what is left. Takram exactly; breaks the no-haze rule.
// - B: no haze: the painted dome kept, the clouds laid over the scene, and the air along each line
//   of sight darkened by the metres of it in a cloud's shadow (brightest toward the sun), so the
//   shafts show only where the clouds shade the air.
// Every number is a design choice.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { EffectPass } from 'postprocessing';
import { CloudsEffect, CLOUD_SHAPE_TEXTURE_SIZE, CLOUD_SHAPE_DETAIL_TEXTURE_SIZE } from '@takram/three-clouds';
import { AerialPerspectiveEffect, PrecomputedTexturesGenerator } from '@takram/three-atmosphere';
import { Ellipsoid, Geodetic, DataTextureLoader, parseUint8Array, STBNLoader, radians } from '@takram/three-geospatial';

export const TAKRAM_CLOUDS = {
  place: { lat: 1.558, lon: 110.344, height: 5 }, // Kuching, by the Darul Hana bridge (m above the ellipsoid)
  quality: 'high', // takram's preset: light shafts on
  coverage: [0.2, 0.55], // takram's coverage at the Clouds slider's 0 .. 1
  scale: 11, // the scene's light per unit of takram's (physical) light
  // B: the shaded air: how much a metre of it darkens, the most, and how much more toward the sun
  b: { dark: 0.0006, most: 0.5, g: 0.6, away: 0.35 },
};

const BASE = import.meta.env?.BASE_URL ?? '/';

const COPY = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float k;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      gl_FragColor = vec4(c.rgb * k, c.a);
    }`,
};

// B: the clouds over the scene, and the air in the clouds' shadow darkened (blended: dst * a + rgb).
const OVER = {
  vertexShader: COPY.vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tClouds;
    uniform sampler2D tShadowLength;
    uniform bool hasShadowLength;
    uniform float scale;
    uniform vec4 air; // dark per m, most, g, share away from the sun
    uniform vec3 toSun;
    uniform mat4 projectionInverse;
    uniform mat4 cameraWorld;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tClouds, vUv);
      float keep = 1.0;
      if (hasShadowLength) {
        float len = texture2D(tShadowLength, vUv).r;
        vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 eye = (cameraWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 dir = normalize((cameraWorld * vec4(v.xyz / v.w, 1.0)).xyz - eye);
        float g = air.z;
        float ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * dot(dir, toSun), 1.5) / ((1.0 - g * g) / pow(1.0 - g, 3.0)); // 1 at the sun
        float w = mix(air.w, 1.0, clamp(ph * 4.0, 0.0, 1.0));
        keep = 1.0 - air.y * w * (1.0 - exp(-len * air.x));
      }
      gl_FragColor = vec4(c.rgb * scale, (1.0 - c.a) * keep);
      #ifdef SHOW_LENGTH
      gl_FragColor = vec4(hasShadowLength ? vec3(texture2D(tShadowLength, vUv).r / 2000.0, 0.0, 0.2) : vec3(1.0, 0.0, 1.0), 0.0);
      #endif
    }`,
};

/**
 * Takram's clouds for `camera`, under `sun` (its direction followed), drawn into the composer's
 * scene buffer right after the scene pass. `mode` 'a' (takram's atmosphere and rays) or 'b' (no
 * haze). Returns { pass, mode, setCover(k), dispose() }.
 */
export function createTakramClouds(renderer, composer, camera, sun, mode = 'b', showLength = false) {
  const T = TAKRAM_CLOUDS;
  const toSun = sun.userData.toSun ?? sun.position.clone().sub(sun.target.position).normalize();
  // Both composer buffers keep the scene's depth (as cloudRays.js does).
  const depths = [composer.renderTarget1, composer.renderTarget2].filter((rt) => !rt.depthTexture).map((rt) => (rt.depthTexture = new THREE.DepthTexture(1, 1)));

  // The house on the globe: world (east x, up y, south z) to earth (ECEF, m).
  const site = new Geodetic(radians(T.place.lon), radians(T.place.lat), T.place.height).toECEF();
  const enuToEcef = Ellipsoid.WGS84.getEastNorthUpFrame(site, new THREE.Matrix4());
  const worldToEnu = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  const worldToECEF = new THREE.Matrix4().multiplyMatrices(enuToEcef, worldToEnu);
  const rotation = new THREE.Matrix3().setFromMatrix4(worldToECEF);
  const sunECEF = new THREE.Vector3();

  // The atmosphere's tables, worked out on the GPU once.
  const generator = new PrecomputedTexturesGenerator(renderer);
  generator.update().catch((e) => console.error(e));
  const tables = generator.textures;

  // Takram's textures (copied into public/takram; stbn.bin is a stand-in made here: the
  // interleaved gradient noise, turned each slice, not takram's own blue noise).
  const tex2D = (name) =>
    new THREE.TextureLoader().load(`${BASE}takram/${name}`, (t) => {
      t.minFilter = THREE.LinearMipMapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.NoColorSpace;
      t.needsUpdate = true;
    });
  const tex3D = (name, size) =>
    new DataTextureLoader(THREE.Data3DTexture, parseUint8Array, {
      width: size,
      height: size,
      depth: size,
      format: THREE.RedFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      wrapR: THREE.RepeatWrapping,
      colorSpace: THREE.NoColorSpace,
    }).load(`${BASE}takram/${name}`);
  const textures = {
    localWeatherTexture: tex2D('local_weather.png'),
    shapeTexture: tex3D('shape.bin', CLOUD_SHAPE_TEXTURE_SIZE),
    shapeDetailTexture: tex3D('shape_detail.bin', CLOUD_SHAPE_DETAIL_TEXTURE_SIZE),
    turbulenceTexture: tex2D('turbulence.png'),
    stbnTexture: new STBNLoader().load(`${BASE}takram/stbn.bin`),
  };

  const clouds = new CloudsEffect(camera);
  Object.assign(clouds, textures, tables);
  clouds.qualityPreset = T.quality;
  clouds.worldToECEFMatrix.copy(worldToECEF);
  clouds.initialize(renderer, false, THREE.HalfFloatType);

  // A: takram's atmosphere over the scene (its sky, the far air, the clouds, the rays).
  let ap = null;
  let apPass = null;
  const buffers = [];
  if (mode === 'a') {
    ap = new AerialPerspectiveEffect(camera, { sky: true, sun: true, moon: false, sunLight: false, skyLight: false, transmittance: true, inscatter: true });
    Object.assign(ap, tables);
    ap.stbnTexture = textures.stbnTexture;
    ap.worldToECEFMatrix.copy(worldToECEF);
    apPass = new EffectPass(camera, ap);
    apPass.initialize(renderer, false, THREE.HalfFloatType);
    for (let i = 0; i < 2; i++) buffers.push(new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  }
  const copy = new FullScreenQuad(new THREE.ShaderMaterial({ ...COPY, uniforms: { tDiffuse: { value: null }, k: { value: 1 } }, depthTest: false, depthWrite: false }));
  const overMaterial = new THREE.ShaderMaterial({
    ...OVER,
    uniforms: {
      tClouds: { value: null },
      tShadowLength: { value: null },
      hasShadowLength: { value: false },
      scale: { value: T.scale },
      air: { value: new THREE.Vector4(T.b.dark, T.b.most, T.b.g, T.b.away) },
      toSun: { value: toSun },
      projectionInverse: { value: camera.projectionMatrixInverse },
      cameraWorld: { value: camera.matrixWorld },
    },
    defines: showLength ? { SHOW_LENGTH: 1 } : {},
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.SrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const over = new FullScreenQuad(overMaterial);

  let depthSet = null;
  let size = [1, 1];
  let on = true;
  class TakramPass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
    }
    setSize(w, h) {
      size = [w, h];
      clouds.setSize(w, h);
      if (apPass) {
        apPass.setSize(w, h);
        for (const b of buffers) b.setSize(w, h);
      }
    }
    render(renderer, writeBuffer, readBuffer, deltaTime = 0) {
      if (!on) return;
      if (depthSet !== readBuffer.depthTexture) {
        depthSet = readBuffer.depthTexture;
        clouds.setDepthTexture(depthSet, THREE.BasicDepthPacking);
        apPass?.setDepthTexture(depthSet, THREE.BasicDepthPacking);
      }
      sunECEF.copy(toSun).applyMatrix3(rotation).normalize();
      clouds.sunDirection.copy(sunECEF);
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      clouds.update(renderer, readBuffer, deltaTime);
      if (ap) {
        ap.sunDirection.copy(sunECEF);
        ap.overlay = clouds.atmosphereOverlay;
        ap.shadow = clouds.atmosphereShadow;
        ap.shadowLength = clouds.atmosphereShadowLength;
        // the scene into takram's units, through its atmosphere, and back
        copy.material.uniforms.tDiffuse.value = readBuffer.texture;
        copy.material.uniforms.k.value = 1 / T.scale;
        renderer.setRenderTarget(buffers[0]);
        copy.render(renderer);
        apPass.render(renderer, buffers[0], buffers[1], deltaTime, false);
        copy.material.uniforms.tDiffuse.value = buffers[1].texture;
        copy.material.uniforms.k.value = T.scale;
        renderer.setRenderTarget(readBuffer);
        copy.render(renderer);
      } else {
        const u = overMaterial.uniforms;
        u.tClouds.value = clouds.atmosphereOverlay?.map ?? null;
        u.tShadowLength.value = clouds.atmosphereShadowLength?.map ?? null;
        u.hasShadowLength.value = !!u.tShadowLength.value;
        if (u.tClouds.value) {
          renderer.setRenderTarget(readBuffer);
          over.render(renderer);
        }
      }
      renderer.autoClear = autoClear;
    }
  }
  const pass = new TakramPass();
  void size;

  return {
    pass,
    mode,
    clouds,
    /** The Clouds slider (0 clear .. 1). */
    setCover(k) {
      const c = THREE.MathUtils.clamp(k, 0, 1);
      clouds.coverage = THREE.MathUtils.lerp(T.coverage[0], T.coverage[1], c);
      on = c > 0.01 || mode === 'a';
    },
    setOn(v) {
      on = v;
    },
    dispose() {
      for (const d of depths) d.dispose();
      clouds.dispose();
      ap?.dispose();
      apPass?.dispose();
      for (const b of buffers) b.dispose();
      generator.dispose();
      copy.material.dispose();
      copy.dispose();
      overMaterial.dispose();
      over.dispose();
      for (const t of Object.values(textures)) t.dispose();
    },
  };
}
