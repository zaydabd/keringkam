// Takram's clouds, the sky's only clouds (the user, 2026-12-06: "lets just go with takram fully";
// then "looks great" on this, and the other cloud and god ray attempts went):
// @takram/three-clouds (MIT) draws volumetric clouds in layers over the earth, with its own sun
// shadow map (a Beer shadow map in cascades), a quarter-size march with a temporal upscale, and the
// "shadow length" (how many km of each line of sight are in a cloud's shadow) for the god rays.
// It works in earth coordinates, so the house is put on the globe at Kuching (east +x, north -z,
// up +y) and the sun our time of day sets (timeOfDay.js) is turned into earth coordinates for it.
// Its light is in physical units: it is brought to the scene's by `scale`.
// No haze over the scene: the painted dome is kept, the clouds are laid over it (with takram's own
// haze round the clouds), and the rays are the sun's glow round it cut by the clouds' shadow along
// each line of sight (OVER below). (Takram's own atmosphere over everything, its haze too, was
// tried and taken out.) Every number is a design choice.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CloudsEffect, CLOUD_SHAPE_TEXTURE_SIZE, CLOUD_SHAPE_DETAIL_TEXTURE_SIZE } from '@takram/three-clouds';
import { PrecomputedTexturesGenerator } from '@takram/three-atmosphere';
import { createTakramWeather } from './takramWeather.js';
import { Ellipsoid, Geodetic, DataTextureLoader, parseUint8Array, STBNLoader, radians } from '@takram/three-geospatial';

export const TAKRAM_CLOUDS = {
  place: { lat: 1.558, lon: 110.344, height: 5 }, // Kuching, by the Darul Hana bridge (m above the ellipsoid)
  quality: 'high', // takram's preset: light shafts on
  // its clouds' shadow map: how far its cascades reach (m; null: takram's own, as in the first
  // test) and its size: 256 (the user, 2026-12-16: "i dont see any difference with a high shadow
  // map"; 1024 was 3.8 ms of the clouds' 3.8, 256 is 1.4 with every effect on)
  shadow: { maxFar: null, mapSize: 256 },
  coverage: [0.2, 0.55], // takram's coverage at the Clouds slider's 0 .. 1 (its own map, with a strip to the sun: takramWeather.js)
  scale: 11, // the scene's light per unit of takram's (physical) light
  // the rays: per km of shade (takram's shadow length is in km), the most darkening, the most glow
  // (times the sun's colour); the glow's lobes toward the sun: tight g, wide g, the wide one's
  // share; m: no rays on things nearer than x, all of them past y
  rays: { perKm: 0.6, dark: 0.35, glow: 0.8, lobes: [0.85, 0.5, 0.35], far: [300, 2000] },
  // Kept clouds (the Clouds setting's "Kept while still", the Lightest preset): once the view holds
  // still, takram works for `settle` frames (its quarter-size march fills in over its jittered
  // frames), then it is held and faded in over `fadeS` s; the painted sky alone while the view moves.
  kept: { settle: 16, fadeS: 0.6 },
};

const BASE = import.meta.env?.BASE_URL ?? '/';

const QUAD = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

// The clouds over the scene, then the rays: the sun's glow in the air round it (the strong
// forward scatter of the air's dust, only toward the sun: no haze over the rest of the view), cut
// by the clouds' shadow along each line of sight, so lit lines of sight carry the glow and shaded
// ones are darker. Not on near things (the room, the garden). Blended: dst * a + rgb.
const OVER = {
  vertexShader: QUAD,
  fragmentShader: /* glsl */ `
    uniform sampler2D tClouds;
    uniform sampler2D tShadowLength;
    uniform sampler2D tOut; // OUT below
    uniform bool hasShadowLength;
    uniform float scale;
    uniform vec4 air; // per km of shade, the most darkening, the most glow, -
    uniform vec4 lobes; // the glow's tight lobe (g), the wide lobe (g), the wide lobe's share, -
    uniform vec3 sunColor;
    uniform vec3 toSun;
    uniform float fade; // 0 the painted sky alone .. 1 the clouds and rays in full (kept clouds)
    uniform mat4 projectionInverse;
    uniform mat4 cameraWorld;
    varying vec2 vUv;
    // Henyey-Greenstein, 1 toward the sun
    float hg(float g, float mu) {
      return pow(1.0 - g, 3.0) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
    }
    void main() {
      vec4 c = texture2D(tClouds, vUv);
      float keep = 1.0;
      vec3 add = vec3(0.0);
      if (hasShadowLength) {
        float len = texture2D(tShadowLength, vUv).r; // km of the line of sight in the clouds' shadow
        vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 eye = (cameraWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 dir = normalize((cameraWorld * vec4(v.xyz / v.w, 1.0)).xyz - eye);
        float mu = dot(dir, toSun);
        float near = mix(hg(lobes.x, mu), hg(lobes.y, mu), lobes.z) * texture2D(tOut, vUv).r;
        float lit = exp(-len * air.x); // 1 all lit .. 0 all shaded
        keep = 1.0 - air.y * near * (1.0 - lit);
        add = sunColor * (air.z * near * lit);
        #ifdef SHOW_RAYS
        gl_FragColor = vec4(vec3(near * lit), 0.0);
        return;
        #endif
      }
      gl_FragColor = vec4(c.rgb * scale * keep + add, (1.0 - c.a) * keep);
      gl_FragColor = vec4(gl_FragColor.rgb * fade, mix(1.0, gl_FragColor.a, fade));
      #ifdef SHOW_LENGTH
      gl_FragColor = vec4(hasShadowLength ? vec3(texture2D(tShadowLength, vUv).r / 4.0) : vec3(1.0, 0.0, 1.0), 0.0);
      #endif
    }`,
};

// How far out the line of sight goes: 0 in the room or near (no rays there) .. 1 outside.
const OUT = {
  vertexShader: QUAD,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tDepth;
    uniform vec2 nearFar;
    uniform vec2 far; // m: shorter than x none, longer than y all
    varying vec2 vUv;
    void main() {
      float z = -perspectiveDepthToViewZ(texture2D(tDepth, vUv).r, nearFar.x, nearFar.y);
      gl_FragColor = vec4(smoothstep(far.x, far.y, z), 0.0, 0.0, 1.0);
    }`,
};

/**
 * Takram's clouds for `camera`, under `sun` (its direction followed), drawn into the composer's
 * scene buffer right after the scene pass. `view`: 'rays' (the rays alone) or any other string (the
 * shadow length), for checks. `kept`: worked out only while the view holds still, then held
 * (TAKRAM_CLOUDS.kept). Returns { pass, clouds, setCover(k), cover(), dispose() }.
 */
export function createTakramClouds(renderer, composer, camera, sun, view = null, kept = false) {
  const T = TAKRAM_CLOUDS;
  const toSun = sun.userData.toSun ?? sun.position.clone().sub(sun.target.position).normalize();
  // Both composer buffers keep the scene's depth.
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
    localWeatherTexture: tex2D('local_weather.png'), // takram's map, until the copy with the strip to the sun is ready (below)
    shapeTexture: tex3D('shape.bin', CLOUD_SHAPE_TEXTURE_SIZE),
    shapeDetailTexture: tex3D('shape_detail.bin', CLOUD_SHAPE_DETAIL_TEXTURE_SIZE),
    turbulenceTexture: tex2D('turbulence.png'),
    stbnTexture: new STBNLoader().load(`${BASE}takram/stbn.bin`),
  };

  const clouds = new CloudsEffect(camera);
  Object.assign(clouds, textures, tables);
  clouds.qualityPreset = T.quality;
  if (T.shadow.maxFar) clouds.shadow.maxFar = T.shadow.maxFar;
  clouds.shadow.mapSize.setScalar(T.shadow.mapSize);
  clouds.worldToECEFMatrix.copy(worldToECEF);
  // Takram's own map and layers, with a clear strip from the house to the sun (takramWeather.js).
  const weather = createTakramWeather(enuToEcef, toSun, clouds.cloudLayers);
  weather.ready.then((t) => {
    if (t) clouds.localWeatherTexture = t;
  });
  clouds.initialize(renderer, false, THREE.HalfFloatType);

  const overMaterial = new THREE.ShaderMaterial({
    ...OVER,
    uniforms: {
      tClouds: { value: null },
      tShadowLength: { value: null },
      hasShadowLength: { value: false },
      scale: { value: T.scale },
      air: { value: new THREE.Vector4(T.rays.perKm, T.rays.dark, T.rays.glow, 0) },
      lobes: { value: new THREE.Vector4(...T.rays.lobes, 0) },
      sunColor: { value: sun.color },
      tOut: { value: null },
      toSun: { value: toSun },
      fade: { value: 1 },
      projectionInverse: { value: camera.projectionMatrixInverse },
      cameraWorld: { value: camera.matrixWorld },
    },
    defines: view === 'rays' ? { SHOW_RAYS: 1 } : view != null ? { SHOW_LENGTH: 1 } : {},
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
  const outMaterial = new THREE.ShaderMaterial({
    ...OUT,
    uniforms: { tDepth: { value: null }, nearFar: { value: new THREE.Vector2() }, far: { value: new THREE.Vector2(...T.rays.far) } },
    depthTest: false,
    depthWrite: false,
  });
  const outQuad = new FullScreenQuad(outMaterial);
  const outTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  outTarget.texture.name = 'takram: how far out';

  let depthSet = null;
  let on = true;
  // Kept clouds: the view (camera matrixWorld, projection, the sun) they were worked out for, the
  // frames worked out since it last changed, and when they were held.
  const keptView = new Float64Array(35).fill(NaN);
  let settled = 0;
  let heldAt = 0;
  const viewChanged = () => {
    const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
    let changed = false;
    for (let i = 0; i < 35; i++) {
      const v = i < 16 ? e[i] : i < 32 ? p[i - 16] : toSun.getComponent(i - 32);
      if (keptView[i] !== v) changed = true;
      keptView[i] = v;
    }
    return changed;
  };
  class TakramPass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
    }
    setSize(w, h) {
      clouds.setSize(w, h);
      outTarget.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    }
    render(renderer, writeBuffer, readBuffer, deltaTime = 0) {
      if (!on) return;
      if (kept) {
        if (viewChanged()) {
          settled = 0; // moving: the painted sky alone
          return;
        }
        if (settled < T.kept.settle) overMaterial.uniforms.fade.value = 0;
        else {
          // held: only the overlay, faded in
          const u = overMaterial.uniforms;
          u.fade.value = Math.min(1, (performance.now() - heldAt) / 1000 / T.kept.fadeS);
          if (!u.tClouds.value) return;
          const autoClear = renderer.autoClear;
          renderer.autoClear = false;
          renderer.setRenderTarget(readBuffer);
          over.render(renderer);
          renderer.autoClear = autoClear;
          return;
        }
        if (++settled === T.kept.settle) heldAt = performance.now();
      }
      if (depthSet !== readBuffer.depthTexture) {
        depthSet = readBuffer.depthTexture;
        clouds.setDepthTexture(depthSet, THREE.BasicDepthPacking);
      }
      sunECEF.copy(toSun).applyMatrix3(rotation).normalize();
      clouds.sunDirection.copy(sunECEF);
      weather.update();
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      clouds.update(renderer, readBuffer, deltaTime);
      const u = overMaterial.uniforms;
      u.tClouds.value = clouds.atmosphereOverlay?.map ?? null;
      u.tShadowLength.value = clouds.atmosphereShadowLength?.map ?? null;
      u.hasShadowLength.value = !!u.tShadowLength.value;
      // how far out each line of sight goes, at half size (the depth is read here, not while
      // drawing into the buffer it belongs to)
      outMaterial.uniforms.tDepth.value = readBuffer.depthTexture;
      outMaterial.uniforms.nearFar.value.set(camera.near, camera.far);
      renderer.setRenderTarget(outTarget);
      outQuad.render(renderer);
      u.tOut.value = outTarget.texture;
      if (u.tClouds.value && u.fade.value > 0) {
        renderer.setRenderTarget(readBuffer);
        over.render(renderer);
      }
      renderer.autoClear = autoClear;
    }
  }
  const pass = new TakramPass();

  return {
    pass,
    clouds,
    /** The Clouds slider (0 clear .. 1). */
    setCover(k) {
      const c = THREE.MathUtils.clamp(k, 0, 1);
      clouds.coverage = THREE.MathUtils.lerp(T.coverage[0], T.coverage[1], c);
      on = c > 0.01;
      settled = 0; // kept clouds: worked out again
    },
    /** The clouds over the sun from the house (0..1): the scene's sun dims by it. */
    cover() {
      return on ? weather.coverAt(clouds.coverage) : 0;
    },
    dispose() {
      for (const d of depths) d.dispose();
      clouds.dispose();
      generator.dispose();
      overMaterial.dispose();
      over.dispose();
      outMaterial.dispose();
      outQuad.dispose();
      outTarget.dispose();
      for (const t of Object.values(textures)) t?.dispose();
      weather.dispose();
    },
  };
}
