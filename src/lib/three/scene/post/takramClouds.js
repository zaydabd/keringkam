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
import { onSun } from '../settings/timeOfDay.js';
import { OVER_CLOUDS } from '../shared/layers.js';
import { otherSkies, readySky } from '../../loadSkies.js';
import { SKY_FACE, SKY_FRAGMENT, skyAt } from './bakedSkies.js';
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
  cloudsFrom: [40, 80], // m: the clouds laid on nothing nearer than the first (the room, the garden, its vines), in full past the second (the far bank stays as it was)
  rays: { perKm: 0.6, dark: 0.35, glow: 0.8, lobes: [0.85, 0.5, 0.35], far: [300, 2000] },
  // Clouds drawn every frame drift with the wind, left to right in the window: m/s east and north (the user,
  // 2026-12-26: High's sky looked baked, since nothing in it moved). The clear strip stays on the sun.
  drift: [12, 0],
  // Kept clouds (the Clouds setting's "Kept while still", the Lightest preset): once the view holds
  // still, takram works for `settle` frames (its quarter-size march fills in over its jittered
  // frames), then it is held and faded in over `fadeS` s; the painted sky alone while the view moves.
  kept: { settle: 16, fadeS: 0.6 },
  // Baked clouds (the Clouds setting's "Baked", the Lightest preset): takram is drawn from the eye
  // into the six faces of a cube (`face` px a side, `settle` frames each for its march to fill in;
  // the face below the horizon without clouds), `perFrame` of those frames each frame so the page
  // does not stop (`loading` of them the first time, behind the loading screen), and the sky dome then shows the cube: no clouds are worked out after that until
  // the time of day or the cloud cover changes (the user, 2026-12-16: "for low laptops bake in the sky").
  // The times of day as designed come ready-made (bakedSkies.js): takram then does nothing at all.
  baked: { face: SKY_FACE, settle: 12, perFrame: 1, loading: 6 },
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
      // No clouds over near things (OUT's g): takram works them out at a quarter size and blends
      // over frames, so round the thin swaying vines in the window the sky's clouds bled over the
      // leaves, a white ghost (the user, 2026-12-17: "it's ghosting straight away").
      vec4 c = texture2D(tClouds, vUv) * texture2D(tOut, vUv).g;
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
    uniform vec2 cloudsFrom; // m: the clouds on nothing nearer than x, in full past y
    varying vec2 vUv;
    void main() {
      float z = -perspectiveDepthToViewZ(texture2D(tDepth, vUv).r, nearFar.x, nearFar.y);
      gl_FragColor = vec4(smoothstep(far.x, far.y, z), smoothstep(cloudsFrom.x, cloudsFrom.y, z), 0.0, 1.0);
    }`,
};

const FIRST_FRAMES = 3; // live clouds drawn before they count as shown: the first ones wait for their shaders

/**
 * Takram's clouds for `camera`, under `sun` (its direction followed), drawn into the composer's
 * scene buffer right after the scene pass. `view`: 'rays' (the rays alone) or any other string (the
 * shadow length), for checks. `mode` (quality.js clouds): 'live' every frame; 'kept' worked out
 * only while the view holds still, then held (TAKRAM_CLOUDS.kept); 'baked' into the sky `dome`
 * (TAKRAM_CLOUDS.baked). `still`: live clouds do not drift (a stopped clock).
 * Returns { pass, clouds, shown(), setCover(k), cover(), dispose() }; shown(): whether the first clouds are in
 * the picture (the loading screen waits for them: scene/index.js).
 */
export function createTakramClouds(
  renderer,
  composer,
  camera,
  sun,
  view = null,
  mode = 'live',
  dome = null,
  still = false,
) {
  let kept = mode === 'kept'; // setMode
  const baked = mode === 'baked' && !!dome;
  const T = TAKRAM_CLOUDS;
  const toSun = sun.userData.toSun ?? sun.position.clone().sub(sun.target.position).normalize();
  // Both composer buffers keep the scene's depth.
  const depths = [composer.renderTarget1, composer.renderTarget2]
    .filter((rt) => !rt.depthTexture)
    .map((rt) => (rt.depthTexture = new THREE.DepthTexture(1, 1)));

  // The house on the globe: world (east x, up y, south z) to earth (ECEF, m).
  const site = new Geodetic(radians(T.place.lon), radians(T.place.lat), T.place.height).toECEF();
  const enuToEcef = Ellipsoid.WGS84.getEastNorthUpFrame(site, new THREE.Matrix4());
  const worldToEnu = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  const worldToECEF = new THREE.Matrix4().multiplyMatrices(enuToEcef, worldToEnu);
  const rotation = new THREE.Matrix3().setFromMatrix4(worldToECEF);
  const sunECEF = new THREE.Vector3();

  // The atmosphere's tables, worked out on the GPU once (start(), below).
  const generator = new PrecomputedTexturesGenerator(renderer);
  let tablesReady = false;
  let failed = false;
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
  const loadTextures = () => ({
    localWeatherTexture: tex2D('local_weather.png'), // takram's map, until the copy with the strip to the sun is ready (below)
    shapeTexture: tex3D('shape.bin', CLOUD_SHAPE_TEXTURE_SIZE),
    shapeDetailTexture: tex3D('shape_detail.bin', CLOUD_SHAPE_DETAIL_TEXTURE_SIZE),
    turbulenceTexture: tex2D('turbulence.png'),
    stbnTexture: new STBNLoader().load(`${BASE}takram/stbn.bin`),
  });

  const clouds = new CloudsEffect(camera);
  clouds.qualityPreset = T.quality;
  if (T.shadow.maxFar) clouds.shadow.maxFar = T.shadow.maxFar;
  clouds.shadow.mapSize.setScalar(T.shadow.mapSize);
  clouds.worldToECEFMatrix.copy(worldToECEF);
  // Takram's own map and layers, with a clear strip from the house to the sun (takramWeather.js).
  const weather = createTakramWeather(enuToEcef, toSun, clouds.cloudLayers);
  let textures = null;
  /** What takram needs to draw: its files (3 MB) and tables. Baked clouds ask for it only for a sky that is not ready-made. */
  function start() {
    if (textures) return;
    textures = loadTextures();
    Object.assign(clouds, textures, tables);
    weather.ready.then((t) => {
      if (t) clouds.localWeatherTexture = t;
    });
    clouds.initialize(renderer, false, THREE.HalfFloatType);
    generator.update().then(
      () => (tablesReady = true),
      (e) => {
        failed = true;
        console.error(e);
      },
    );
  }
  if (!(mode === 'baked' && dome)) start();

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
  // For the ink (toon.js): the clouds laid over the scene this frame, so the lines of what is behind
  // them are hidden as much as it is. fade is 0 when none were laid.
  const inkCover = { tClouds: overMaterial.uniforms.tClouds, tOut: overMaterial.uniforms.tOut, fade: { value: 0 } };
  const outMaterial = new THREE.ShaderMaterial({
    ...OUT,
    uniforms: {
      tDepth: { value: null },
      nearFar: { value: new THREE.Vector2() },
      far: { value: new THREE.Vector2(...T.rays.far) },
      cloudsFrom: { value: new THREE.Vector2(...T.cloudsFrom) },
    },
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
  let worked = 0; // frames worked out since the tables were ready
  const viewChanged = () => {
    const e = camera.matrixWorld.elements,
      p = camera.projectionMatrix.elements;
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
      if (baked) return; // sized for the cube's faces
      clouds.setSize(w, h);
      outTarget.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    }
    render(renderer, writeBuffer, readBuffer, deltaTime = 0) {
      inkCover.fade.value = 0;
      if (!on || (!baked && !ready())) return; // without the tables the clouds are black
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
          drawOver(renderer);
          inkCover.fade.value = u.fade.value;
          renderer.autoClear = autoClear;
          return;
        }
        // the first ones show at once: the loading screen waits for them
        if (++settled === T.kept.settle) heldAt = worked < T.kept.settle ? -Infinity : performance.now();
      }
      if (baked) {
        bakeStep(renderer);
        return;
      }
      if (!kept && !still) drift(deltaTime);
      worked++;
      drawClouds(renderer, readBuffer, deltaTime, true);
    }
  }
  const drifted = new THREE.Vector2(); // m east, north
  const carried = new THREE.Vector3();
  /** Moves the clouds on by `dt` seconds: takram's map, and with it the noise that shapes them. */
  function drift(dt) {
    drifted.x += T.drift[0] * dt;
    drifted.y += T.drift[1] * dt;
    weather.slide(drifted.x, drifted.y);
    clouds.localWeatherOffset.copy(weather.offset);
    carried.set(-drifted.x, 0, drifted.y).applyMatrix3(rotation); // the world's x east, z south
    clouds.shapeOffset.copy(carried).multiply(clouds.shapeRepeat);
    clouds.shapeDetailOffset.copy(carried).multiply(clouds.shapeDetailRepeat);
  }
  /** The thin things the clouds were laid across (layers.js OVER_CLOUDS), again, against the scene's depth. Never into the baked sky. */
  function drawOver(renderer) {
    if (baked) return;
    for (const mesh of OVER_CLOUDS) renderer.render(mesh, camera);
  }
  /** Takram's clouds for `camera`, worked out over the scene in `target` (its depth too); `lay`: laid over it. */
  function drawClouds(renderer, target, deltaTime, lay) {
    if (depthSet !== target.depthTexture) {
      depthSet = target.depthTexture;
      clouds.setDepthTexture(depthSet, THREE.BasicDepthPacking);
    }
    sunECEF.copy(toSun).applyMatrix3(rotation).normalize();
    clouds.sunDirection.copy(sunECEF);
    weather.update();
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    clouds.update(renderer, target, deltaTime);
    if (lay) {
      const u = overMaterial.uniforms;
      u.tClouds.value = clouds.atmosphereOverlay?.map ?? null;
      u.tShadowLength.value = clouds.atmosphereShadowLength?.map ?? null;
      u.hasShadowLength.value = !!u.tShadowLength.value;
      // how far out each line of sight goes, at half size (the depth is read here, not while
      // drawing into the buffer it belongs to)
      outMaterial.uniforms.tDepth.value = target.depthTexture;
      outMaterial.uniforms.nearFar.value.set(camera.near, camera.far);
      renderer.setRenderTarget(outTarget);
      outQuad.render(renderer);
      u.tOut.value = outTarget.texture;
      if (u.tClouds.value && u.fade.value > 0) {
        renderer.setRenderTarget(target);
        over.render(renderer);
        drawOver(renderer);
        inkCover.fade.value = u.fade.value;
      }
    }
    renderer.autoClear = autoClear;
  }

  // ---- Baked clouds (TAKRAM_CLOUDS.baked): the sky dome alone, drawn with takram from each face
  // of a cube at the eye, into one of two cubes (the other shown meanwhile); the dome then samples
  // the finished cube by direction, so the river's mirror shows the clouds too.
  const B = T.baked;
  let bake = null;
  if (baked) {
    const faceTarget = new THREE.WebGLRenderTarget(B.face, B.face, {
      type: THREE.HalfFloatType,
      depthTexture: new THREE.DepthTexture(B.face, B.face),
    });
    faceTarget.texture.name = 'takram: baked face';
    const cubes = [0, 1].map(
      () => new THREE.WebGLCubeRenderTarget(B.face, { type: THREE.HalfFloatType, generateMipmaps: false }),
    );
    cubes.forEach((c, i) => (c.texture.name = `takram: baked sky ${i}`));
    const cubeCamera = new THREE.CubeCamera(camera.near, camera.far, cubes[0]);
    cubeCamera.coordinateSystem = renderer.coordinateSystem;
    cubeCamera.updateCoordinateSystem();
    // the dome alone, with its own (painted) material, where it stands
    const domeScene = new THREE.Scene();
    const domeCopy = new THREE.Mesh(dome.geometry, dome.material);
    domeCopy.matrixAutoUpdate = false;
    domeScene.add(domeCopy);
    const painted = dome.material;
    const skyMaterial = new THREE.ShaderMaterial({
      uniforms: { tSky: { value: null } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vDir = w.xyz - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform samplerCube tSky;
        varying vec3 vDir;
        void main() {
          gl_FragColor = vec4(textureCube(tSky, normalize(vDir)).rgb, 1.0);
        }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const copyQuad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { tFace: { value: faceTarget.texture } },
        vertexShader: QUAD,
        fragmentShader: /* glsl */ `
        uniform sampler2D tFace;
        varying vec2 vUv;
        void main() {
          gl_FragColor = texture2D(tFace, vUv);
        }`,
        depthTest: false,
        depthWrite: false,
      }),
    );
    const readyQuad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { tSky: { value: null }, face: { value: 0 }, top: { value: 1 } },
        vertexShader: QUAD,
        fragmentShader: SKY_FRAGMENT,
        depthTest: false,
        depthWrite: false,
      }),
    );
    clouds.setSize(B.face, B.face); // only the cube's faces are ever drawn
    outTarget.setSize(B.face >> 1, B.face >> 1);
    bake = {
      faceTarget,
      cubes,
      cubeCamera,
      domeScene,
      domeCopy,
      painted,
      skyMaterial,
      copyQuad,
      readyQuad,
      due: true,
      face: -1,
      frame: 0,
      building: 0,
      shown: -1,
    };
  }
  const loaded = (t) => !!t && !!(t.image && (t.image.data || t.image.width));
  const ready = () => tablesReady && !!textures && Object.values(textures).every(loaded);
  const saved = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 0, aspect: 1 };
  /** The cube just painted is the sky from now on; the other is for the next. */
  function showBuilt() {
    const k = bake;
    k.face = -1;
    k.shown = k.building;
    k.building = 1 - k.building;
    k.skyMaterial.uniforms.tSky.value = k.cubes[k.shown].texture;
    dome.material = on ? k.skyMaterial : k.painted;
  }
  /** A ready-made sky ({ picture, top }: loadSkies.js) into the cube, in one go. */
  function layReady(renderer, { picture, top }) {
    const k = bake;
    const texture = new THREE.Texture(picture);
    Object.assign(texture, { flipY: false, generateMipmaps: false, needsUpdate: true });
    texture.minFilter = texture.magFilter = THREE.NearestFilter; // a texel is a texel of the cube
    const u = k.readyQuad.material.uniforms;
    u.tSky.value = texture;
    u.top.value = top;
    const before = renderer.getRenderTarget();
    for (let face = 0; face < 6; face++) {
      u.face.value = face;
      renderer.setRenderTarget(k.cubes[k.building], face);
      k.readyQuad.render(renderer);
    }
    renderer.setRenderTarget(before);
    u.tSky.value = null;
    texture.dispose();
    showBuilt();
  }
  /** The sky that is due, ready-made or a few frames of painting it (TAKRAM_CLOUDS.baked.perFrame), the camera put back after. */
  function bakeStep(renderer) {
    const k = bake;
    if (k.due) {
      const sky = readySky(skyAt(toSun, k.cover));
      if (sky === undefined) return; // on its way: the sky stays as it is
      if (sky) {
        k.due = false;
        layReady(renderer, sky);
        return;
      }
      start();
    } else if (k.shown >= 0 && k.face < 0) otherSkies(); // for the next time picked
    if (k.due && ready()) {
      k.due = false;
      k.face = 0;
      k.frame = 0;
    }
    if (k.face < 0) return;
    saved.position.copy(camera.position);
    saved.quaternion.copy(camera.quaternion);
    saved.fov = camera.fov;
    saved.aspect = camera.aspect;
    const before = renderer.getRenderTarget();
    camera.updateMatrixWorld();
    k.cubeCamera.position.setFromMatrixPosition(camera.matrixWorld);
    k.cubeCamera.updateMatrixWorld(true);
    k.domeCopy.matrix.copy(dome.matrixWorld);
    k.domeCopy.matrixWorld.copy(dome.matrixWorld);
    overMaterial.uniforms.fade.value = 1;
    for (let n = 0; n < (k.shown < 0 ? B.loading : B.perFrame) && k.face >= 0; n++) {
      const fc = k.cubeCamera.children[k.face];
      fc.matrixWorld.decompose(camera.position, camera.quaternion, new THREE.Vector3());
      camera.fov = -90; // as three's CubeCamera: the picture turned half round, as a cube face is read
      camera.aspect = 1;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      renderer.setRenderTarget(k.faceTarget);
      renderer.clear();
      renderer.render(k.domeScene, camera);
      const below = k.face === 3; // -y: under the horizon, the haze alone
      const last = below || k.frame + 1 >= B.settle;
      if (!below) drawClouds(renderer, k.faceTarget, 1 / 60, last);
      k.frame++;
      if (last) {
        renderer.setRenderTarget(k.cubes[k.building], k.face);
        k.copyQuad.render(renderer);
        k.face++;
        k.frame = 0;
        if (k.face === 6) {
          showBuilt();
        }
      }
    }
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.fov = saved.fov;
    camera.aspect = saved.aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    renderer.setRenderTarget(before);
  }
  if (baked) onSun(sun, ({ moved }) => moved && (bake.due = true)); // a new time of day: baked again
  const pass = new TakramPass();

  return {
    pass,
    inkCover,
    clouds,
    bake, // baked clouds: their cubes (for checks)
    shown: () => failed || !on || (baked ? bake.shown >= 0 : worked >= (kept ? T.kept.settle : FIRST_FRAMES)),
    /** The Clouds setting, between 'live' and 'kept' (quality.js clouds); 'baked' is made at load. */
    setMode(m) {
      if (baked || m === 'baked' || kept === (m === 'kept')) return;
      kept = m === 'kept';
      settled = 0;
      overMaterial.uniforms.fade.value = 1;
    },
    /** The Clouds slider (0 clear .. 1). `laid`: how strongly live clouds are laid over the sky (the opening's: stage/windowFirst.js). */
    setCover(k, laid = 1) {
      if (!kept) overMaterial.uniforms.fade.value = laid;
      const c = THREE.MathUtils.clamp(k, 0, 1);
      if (bake && Math.abs(c - (bake.cover ?? -1)) < 1e-6) return; // the same cover: nothing to bake again
      if (bake) bake.cover = c;
      clouds.coverage = THREE.MathUtils.lerp(T.coverage[0], T.coverage[1], c);
      on = c > 0.01;
      settled = 0; // kept clouds: worked out again
      if (bake) {
        bake.due = true; // baked again
        if (!on) dome.material = bake.painted;
      }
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
      for (const t of Object.values(textures ?? {})) t?.dispose();
      weather.dispose();
      if (bake) {
        dome.material = bake.painted;
        bake.faceTarget.dispose();
        for (const c of bake.cubes) c.dispose();
        bake.skyMaterial.dispose();
        for (const quad of [bake.copyQuad, bake.readyQuad]) {
          quad.material.dispose();
          quad.dispose();
        }
      }
    },
  };
}
