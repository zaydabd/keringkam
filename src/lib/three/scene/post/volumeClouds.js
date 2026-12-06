// A test (the user, 2026-12-06: "try the mix of two first"): the clouds in front of the house as
// one volume, used three times, as takram's three-clouds does, so the clouds, their shadows and the
// god rays come from the same thing and always line up:
// 1. The clouds' shape: stylized cumulus (each a flat base, a row of belly puffs and a heap of
//    crown puffs, squashed; the Ghibli recipe), baked once into a 3D texture, cut into heaps by a
//    tiling 3D noise in the shader (Heckel's sphere + fbm; takram's coverage remap).
// 2. The sun's view of them, a Beer shadow map (takram's shadow.frag): for each texel, marched from
//    the sun through the volume, where the cloud starts, its mean extinction and its whole optical
//    depth. Any point then reads how much sunlight reaches it: min(depth, mean * metres past the
//    front). Its samples are fixed in the world, so it does not flicker.
// 3. The clouds drawn from the eye at half size (Heckel): marched through the volume, each sample
//    lit by the shadow map plus two short steps toward the sun, a few octaves of multiple
//    scattering, two Henyey-Greenstein lobes (the silver lining toward the sun), the sky's light
//    from above, and added up with Frostbite's energy-keeping integral (takram). Drawn over the
//    scene where it is nearer than what is there (the clouds' depth written, the hardware's depth
//    test, so trees in front stay sharp).
// 4. The god rays: post/cloudRays.js marches the air reading the same shadow map.
// On with ?vclouds. Every number is a design choice.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { rng } from '../paint/core.js';
import { sunTint } from '../timeOfDay.js';

export const VOLUME_CLOUDS = {
  // m: the volume in front of the house (x repeats: the clouds drift round in it)
  box: { min: [-1300, 30, -1350], max: [1300, 560, -280] },
  voxel: 12, // m a side
  // the clouds: how many, m wide, m their flat base is up, m out (z), share near the sun's way
  clouds: { count: 40, width: [70, 240], base: [50, 260], out: [380, 1250], near: 0.55, squash: 0.68 },
  shape: { scale: 190, erode: 0.7 }, // m a tile of the heaps' noise; how far it eats in
  detail: { scale: 48, erode: 0.35 },
  sigma: 0.09, // per m: extinction at full density
  steps: { eye: 96, sun: 64 },
  shadow: { size: 1024, reach: 1500, from: 4000 }, // as cloudRays.js's map: px, m round, m out
  scale: 0.5, // the eye march's buffer, times the drawing buffer a side
  phase: { g: [0.7, -0.2], mix: 0.5, most: 4 },
  octaves: 4, // multiple scattering (takram: a = b = c = 0.5)
  powder: 30,
  ambient: 0.85, // the sky's light, times the sun's
  toon: 0.6, // how much the sun's light on them steps (a soft two-tone; 0 none)
  colours: { body: '#fff8e8', shade: '#b4c4e4', pool: '#9a9cc6' },
  drift: 5, // m/s
  follow: 1.2, // s: the house's cover easing
  keep: 0.85, // the share of the last frames' clouds kept each frame (within the colours round it)
};

/** A tiling 3D noise (N a side): red, Worley heaps (3 octaves, inverted); green, finer. Bytes. */
function heapNoise(N, seed) {
  const r = rng(seed);
  const octave = (cells) => {
    const pts = new Float32Array(cells * cells * cells * 3);
    for (let i = 0; i < pts.length; i++) pts[i] = r();
    return (x, y, z) => {
      const fx = x * cells, fy = y * cells, fz = z * cells;
      const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
      let best = 9;
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const cx = ix + dx, cy = iy + dy, cz = iz + dz;
            const w = (((cz % cells) + cells) % cells) * cells * cells + (((cy % cells) + cells) % cells) * cells + (((cx % cells) + cells) % cells);
            const px = cx + pts[w * 3], py = cy + pts[w * 3 + 1], pz = cz + pts[w * 3 + 2];
            const d = (px - fx) ** 2 + (py - fy) ** 2 + (pz - fz) ** 2;
            if (d < best) best = d;
          }
      return 1 - Math.min(Math.sqrt(best), 1);
    };
  };
  const o = [octave(4), octave(8), octave(16), octave(32)];
  const data = new Uint8Array(N * N * N * 4);
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = x / N, v = y / N, w = z / N;
        const a = o[0](u, v, w) * 0.625 + o[1](u, v, w) * 0.25 + o[2](u, v, w) * 0.125;
        const b = o[1](u, v, w) * 0.5 + o[2](u, v, w) * 0.3 + o[3](u, v, w) * 0.2;
        const i = ((z * N + y) * N + x) * 4;
        data[i] = Math.round(THREE.MathUtils.clamp(a, 0, 1) * 255);
        data[i + 1] = Math.round(THREE.MathUtils.clamp(b, 0, 1) * 255);
        data[i + 3] = 255;
      }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** The clouds' field: puffs summed into the voxels (0..1). Returns { texture, size [nx, ny, nz], data }. */
function bakeField(seed) {
  const V = VOLUME_CLOUDS;
  const r = rng(seed);
  const min = V.box.min, max = V.box.max;
  const nx = Math.round((max[0] - min[0]) / V.voxel), ny = Math.round((max[1] - min[1]) / V.voxel), nz = Math.round((max[2] - min[2]) / V.voxel);
  const field = new Float32Array(nx * ny * nz);
  const C = V.clouds;
  const puffs = [];
  for (let i = 0; i < C.count; i++) {
    const W = THREE.MathUtils.lerp(C.width[0], C.width[1], r() ** 1.6);
    const out = THREE.MathUtils.lerp(C.out[0], C.out[1], r());
    // near the sun's way (straight out, a little either side) or anywhere along the band
    const x = r() < C.near ? (r() - 0.5) * 900 : min[0] + r() * (max[0] - min[0]);
    const base = THREE.MathUtils.lerp(C.base[0], C.base[1], r());
    const z = -out;
    const belly = 5 + Math.floor(r() * 5);
    for (let j = 0; j < belly; j++) {
      const rad = W * (0.13 + r() * 0.08);
      puffs.push({ x: x + (j / (belly - 1) - 0.5) * W * 0.85 + (r() - 0.5) * rad * 0.5, y: base + rad * 0.55, z: z + (r() - 0.5) * W * 0.35, r: rad, base });
    }
    const crown = 4 + Math.floor(r() * 4);
    for (let j = 0; j < crown; j++) {
      const rad = W * (0.17 + r() * 0.13);
      const across = (r() - 0.5) * W * 0.55;
      puffs.push({ x: x + across, y: base + W * (0.22 + r() * 0.22) * (1 - Math.abs(across) / W), z: z + (r() - 0.5) * W * 0.3, r: rad, base });
    }
  }
  for (const p of puffs) {
    const ry = p.r * C.squash;
    const i0 = Math.floor((p.x - p.r - min[0]) / V.voxel), i1 = Math.ceil((p.x + p.r - min[0]) / V.voxel);
    const j0 = Math.max(0, Math.floor((p.y - ry - min[1]) / V.voxel)), j1 = Math.min(ny - 1, Math.ceil((p.y + ry - min[1]) / V.voxel));
    const k0 = Math.max(0, Math.floor((p.z - p.r - min[2]) / V.voxel)), k1 = Math.min(nz - 1, Math.ceil((p.z + p.r - min[2]) / V.voxel));
    for (let k = k0; k <= k1; k++)
      for (let j = j0; j <= j1; j++) {
        const wy = min[1] + (j + 0.5) * V.voxel;
        const cut = THREE.MathUtils.smoothstep(wy, p.base - 4, p.base + 14); // the flat base
        if (cut <= 0) continue;
        for (let i = i0; i <= i1; i++) {
          const wx = min[0] + (i + 0.5) * V.voxel;
          const wz = min[2] + (k + 0.5) * V.voxel;
          const q = ((wx - p.x) / p.r) ** 2 + ((wy - p.y) / ry) ** 2 + ((wz - p.z) / p.r) ** 2;
          if (q >= 1) continue;
          const ii = ((i % nx) + nx) % nx; // x repeats
          field[(k * ny + j) * nx + ii] += (1 - q) * (1 - q) * cut;
        }
      }
  }
  const data = new Uint8Array(field.length);
  for (let i = 0; i < field.length; i++) data[i] = Math.round(Math.min(field[i], 1) * 255);
  const t = new THREE.Data3DTexture(data, nx, ny, nz);
  t.format = THREE.RedFormat;
  t.type = THREE.UnsignedByteType;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return { texture: t, size: [nx, ny, nz], data };
}

const VERT = /* glsl */ `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

// The density at p (0..1), shared by the shadow map and the eye march.
const DENSITY = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D tField;
  uniform sampler3D tNoise;
  uniform vec3 boxMin;
  uniform vec3 boxMax;
  uniform float drift; // m the clouds have moved along x
  uniform vec2 cut; // the field's cut (cover): from, width
  uniform vec2 shapeK; // m a tile, erosion
  uniform vec2 detailK;
  uniform float sigma;
  float field(vec3 p) {
    vec3 q = (p - boxMin) / (boxMax - boxMin);
    q.x -= drift / (boxMax.x - boxMin.x);
    return texture(tField, q).r;
  }
  float densityAt(vec3 p, bool detail) {
    float f = field(p);
    if (f < 0.02) return 0.0;
    float base = smoothstep(cut.x, cut.x + cut.y, f);
    vec3 m = p - vec3(drift, 0.0, 0.0);
    float n = texture(tNoise, m / shapeK.x).r;
    float d = clamp((base - (1.0 - n) * shapeK.y) / max(1.0 - (1.0 - n) * shapeK.y, 0.05), 0.0, 1.0);
    if (detail && d > 0.0 && d < 0.6) {
      float dn = texture(tNoise, m / detailK.x).g;
      d = clamp((d - (1.0 - dn) * detailK.y * (1.0 - d)) / (1.0 - detailK.y * 0.5), 0.0, 1.0);
    }
    return d;
  }
  // the line o + t dir through the box: t in and out (in > out: none)
  vec2 throughBox(vec3 o, vec3 dir) {
    vec3 inv = 1.0 / dir;
    vec3 a = (boxMin - o) * inv, b = (boxMax - o) * inv;
    vec3 lo = min(a, b), hi = max(a, b);
    return vec2(max(max(lo.x, lo.y), max(lo.z, 0.0)), min(min(hi.x, hi.y), hi.z));
  }`;

// The Beer shadow map (takram): r the front, m past `from` - 3000; g mean extinction; b optical depth.
const SHADOW = /* glsl */ `
  ${DENSITY}
  uniform vec3 origin; // the sun plane's middle
  uniform vec3 right;
  uniform vec3 up;
  uniform vec3 toSun;
  uniform float reach;
  in vec2 vUv;
  layout(location = 0) out vec4 outColour;
  void main() {
    vec3 o = origin + right * (vUv.x * 2.0 - 1.0) * reach + up * (vUv.y * 2.0 - 1.0) * reach;
    vec3 dir = -toSun;
    vec2 tb = throughBox(o, dir);
    if (tb.x >= tb.y) { outColour = vec4(1e4, 0.0, 0.0, 0.0); return; }
    float dt = (tb.y - tb.x) / float(${VOLUME_CLOUDS.steps.sun});
    float front = -1.0;
    float od = 0.0;
    float sum = 0.0;
    float n = 0.0;
    for (int i = 0; i < ${VOLUME_CLOUDS.steps.sun}; i++) {
      float t = tb.x + (float(i) + 0.5) * dt;
      float e = densityAt(o + dir * t, true) * sigma;
      if (e > 0.0) {
        if (front < 0.0) front = t - 0.5 * dt;
        od += e * dt;
        sum += e;
        n += 1.0;
      }
    }
    if (front < 0.0) { outColour = vec4(1e4, 0.0, 0.0, 0.0); return; }
    outColour = vec4(front - 3000.0, sum / n, od, 0.0);
  }`;

// The clouds from the eye (half size): premultiplied colour and the light let through; the front's
// distance (m).
const MARCH = /* glsl */ `
  ${DENSITY}
  uniform sampler2D tDepth;
  uniform sampler2D tShadow;
  uniform vec2 depthTexel;
  uniform mat4 projectionInverse;
  uniform mat4 cameraWorld;
  uniform mat4 shadowMatrix;
  uniform vec3 toSun;
  uniform float from;
  uniform vec3 sunColour; // the sun's light on them (tint times the sky's unit)
  uniform vec3 unit; // the sky's brightness
  uniform vec3 body;
  uniform vec3 shade;
  uniform vec3 pool;
  uniform vec4 phaseK; // g forward, g back, mix, most
  uniform float powder;
  uniform float ambient;
  uniform float toon;
  uniform float frame;
  in vec2 vUv;
  layout(location = 0) out vec4 outColour;
  layout(location = 1) out vec4 outFront;
  float hg(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }
  float phase(float c) { return mix(hg(c, phaseK.x), hg(c, phaseK.y), phaseK.z); }
  float shadowDepth(vec3 p) {
    vec4 q = shadowMatrix * vec4(p, 1.0);
    vec2 uv = q.xy * 0.5 + 0.5;
    vec4 s = textureLod(tShadow, uv, 0.0);
    float at = from - dot(p, toSun);
    return min(s.b, s.g * max(0.0, at - (s.r + 3000.0)));
  }
  void main() {
    // the farthest of the full-size pixels under this one (nearer ones cut it by the depth test)
    float d = 0.0;
    for (int i = 0; i < 4; i++) d = max(d, texture(tDepth, vUv + depthTexel * (vec2(i & 1, i >> 1) - 0.5)).x);
    vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 e = v.xyz / v.w;
    vec3 eye = (cameraWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 dir = normalize((cameraWorld * vec4(e, 1.0)).xyz - eye);
    float end = d >= 0.99999 ? 1e5 : length(e);
    vec2 tb = throughBox(eye, dir);
    tb.y = min(tb.y, end);
    if (tb.x >= tb.y) { outColour = vec4(0.0, 0.0, 0.0, 1.0); outFront = vec4(tb.y); return; }
    float dt = max((tb.y - tb.x) / float(${VOLUME_CLOUDS.steps.eye}), 6.0);
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * mod(frame, 64.0), vec2(0.06711056, 0.00583715))));
    float c = dot(dir, toSun);
    float T = 1.0;
    vec3 colour = vec3(0.0);
    float frontSum = 0.0, frontW = 0.0;
    for (int i = 0; i < ${VOLUME_CLOUDS.steps.eye}; i++) {
      float t = tb.x + (float(i) + j) * dt;
      if (t > tb.y || T < 0.01) break;
      vec3 p = eye + dir * t;
      float dens = densityAt(p, true);
      if (dens <= 0.0) continue;
      float ext = dens * sigma;
      // the sun's light here: the shadow map, plus two short steps for the near detail
      float od = shadowDepth(p) + (densityAt(p + toSun * 10.0, false) + densityAt(p + toSun * 30.0, false)) * sigma * 10.0;
      float light = 0.0;
      float a = 1.0, b = 1.0, cc = 1.0;
      for (int k = 0; k < ${VOLUME_CLOUDS.octaves}; k++) {
        light += a * exp(-od * b) * min(phase(c * cc), phaseK.w);
        a *= 0.5; b *= 0.5; cc *= 0.5;
      }
      light *= 1.0 - 0.8 * exp(-ext * powder);
      // a soft two-tone: the light on them stepped
      light = mix(light, mix(0.2, 1.0, smoothstep(0.08, 0.45, light)) * max(light, 0.6), toon);
      // the sky's light from above: less under more cloud
      float over = exp(-densityAt(p + vec3(0.0, 35.0, 0.0), false) * sigma * 35.0);
      vec3 sky = mix(pool, shade, over) * ambient * unit;
      vec3 rad = sky + body * sunColour * light;
      float tr = exp(-ext * dt);
      colour += T * (rad - rad * tr); // Frostbite: (rad - rad tr) / ext, times ext (the scattering)
      frontSum += t * (T - T * tr);
      frontW += T - T * tr;
      T *= tr;
    }
    outColour = vec4(colour, T);
    outFront = vec4(frontW > 1e-4 ? frontSum / frontW : tb.y);
  }`;

// The last frames' clouds mixed in (half size; takram's resolve): this frame's moved by the
// view (each pixel's front, where it was on screen), kept within the colours round it now
// (neighbourhood clamp), so the march's grain settles and nothing smears.
const RESOLVE = /* glsl */ `
  uniform sampler2D tColour;
  uniform sampler2D tFront;
  uniform sampler2D tLastColour;
  uniform sampler2D tLastFront;
  uniform vec2 texel;
  uniform mat4 projectionInverse;
  uniform mat4 cameraWorld;
  uniform mat4 lastViewProjection;
  uniform float keep;
  in vec2 vUv;
  layout(location = 0) out vec4 outColour;
  layout(location = 1) out vec4 outFront;
  void main() {
    vec4 c = texture(tColour, vUv);
    float front = texture(tFront, vUv).r;
    vec4 lo = c, hi = c;
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec4 n = texture(tColour, vUv + texel * vec2(x, y));
        lo = min(lo, n);
        hi = max(hi, n);
      }
    vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 eye = (cameraWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 dir = normalize((cameraWorld * vec4(v.xyz / v.w, 1.0)).xyz - eye);
    vec4 q = lastViewProjection * vec4(eye + dir * min(front, 2000.0), 1.0);
    vec2 at = q.xy / q.w * 0.5 + 0.5;
    float k = keep * step(0.0, q.w) * step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0);
    vec4 h = clamp(texture(tLastColour, at), lo, hi);
    outColour = mix(c, h, k);
    outFront = vec4(mix(front, texture(tLastFront, at).r, k * 0.5));
  }`;

// Over the scene at full size: the cloud's depth written, so the scene in front cuts it.
const COMPOSITE = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tCloud;
    uniform sampler2D tFront;
    uniform mat4 projectionInverse;
    uniform mat4 cameraWorld;
    uniform mat4 viewProjection;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tCloud, vUv);
      if (c.a > 0.998) discard;
      float front = texture2D(tFront, vUv).r;
      vec4 v = projectionInverse * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
      vec3 eye = (cameraWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      vec3 dir = normalize((cameraWorld * vec4(v.xyz / v.w, 1.0)).xyz - eye);
      vec4 q = viewProjection * vec4(eye + dir * front, 1.0);
      gl_FragDepth = clamp(q.z / q.w * 0.5 + 0.5, 0.0, 1.0);
      gl_FragColor = c;
    }`,
};

/**
 * The volume clouds for `camera`, lit by `sun` (its direction followed), at the sky's brightness
 * `unit` (a Color: the dome's, as the cards'). Returns { pass (right after the scene pass: draws the
 * clouds into the scene's buffer), shadow { texture, matrix, from } (the Beer shadow map, for
 * cloudRays.js), setCover(k), setOn(v), cover() (the sun over the house: 0 clear .. 1 behind a thick
 * cloud), dispose() }.
 */
export function createVolumeClouds(camera, sun, unit, seed = 7) {
  const V = VOLUME_CLOUDS;
  const toSun = sun.userData.toSun ?? sun.position.clone().sub(sun.target.position).normalize();
  const t0 = performance.now();
  const field = bakeField(seed);
  const noise = heapNoise(64, seed + 1);
  const bakeMs = performance.now() - t0;
  const boxMin = new THREE.Vector3(...V.box.min);
  const boxMax = new THREE.Vector3(...V.box.max);
  const shared = {
    tField: { value: field.texture },
    tNoise: { value: noise },
    boxMin: { value: boxMin },
    boxMax: { value: boxMax },
    drift: { value: 0 },
    cut: { value: new THREE.Vector2(0.25, 0.2) },
    shapeK: { value: new THREE.Vector2(V.shape.scale, V.shape.erode) },
    detailK: { value: new THREE.Vector2(V.detail.scale, V.detail.erode) },
    sigma: { value: V.sigma },
    toSun: { value: toSun },
  };

  // The sun's view (the same camera as cloudRays.js's map, so its matrix fits both).
  const S = V.shadow;
  const shadowTarget = new THREE.WebGLRenderTarget(S.size, S.size, { type: THREE.HalfFloatType, depthBuffer: false });
  shadowTarget.texture.name = 'volume clouds: Beer shadow map';
  const sunCam = new THREE.OrthographicCamera(-S.reach, S.reach, S.reach, -S.reach, 1, 8000);
  const shadowMatrix = new THREE.Matrix4();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const aimSun = () => {
    sunCam.position.copy(toSun).multiplyScalar(S.from);
    sunCam.up.set(0, 1, 0);
    if (Math.abs(toSun.y) > 0.999) sunCam.up.set(0, 0, -1);
    sunCam.lookAt(0, 0, 0);
    sunCam.updateMatrixWorld();
    shadowMatrix.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
    right.setFromMatrixColumn(sunCam.matrixWorld, 0);
    up.setFromMatrixColumn(sunCam.matrixWorld, 1);
  };
  aimSun();
  const shadowMaterial = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT,
    fragmentShader: SHADOW,
    uniforms: { ...shared, origin: { value: sunCam.position }, right: { value: right }, up: { value: up }, reach: { value: S.reach } },
    depthTest: false,
    depthWrite: false,
  });
  const shadowQuad = new FullScreenQuad(shadowMaterial);

  // The eye march, at half size: colour + light let through, and the front.
  const cloudTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 });
  cloudTarget.textures[0].name = 'volume clouds: colour';
  cloudTarget.textures[1].name = 'volume clouds: front';
  const col = new THREE.Color();
  const marchMaterial = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT,
    fragmentShader: MARCH,
    uniforms: {
      ...shared,
      tDepth: { value: null },
      tShadow: { value: shadowTarget.texture },
      depthTexel: { value: new THREE.Vector2() },
      projectionInverse: { value: camera.projectionMatrixInverse },
      cameraWorld: { value: camera.matrixWorld },
      shadowMatrix: { value: shadowMatrix },
      from: { value: S.from },
      sunColour: { value: new THREE.Color() },
      unit: { value: unit },
      body: { value: new THREE.Color(V.colours.body) },
      shade: { value: new THREE.Color(V.colours.shade) },
      pool: { value: new THREE.Color(V.colours.pool) },
      phaseK: { value: new THREE.Vector4(V.phase.g[0], V.phase.g[1], V.phase.mix, V.phase.most) },
      powder: { value: V.powder },
      ambient: { value: V.ambient },
      toon: { value: V.toon },
      frame: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
  });
  const marchQuad = new FullScreenQuad(marchMaterial);
  const history = [0, 1].map((i) => {
    const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 });
    t.textures[0].name = `volume clouds: history ${i}`;
    return t;
  });
  let current = 0;
  let fresh = true;
  const lastViewProjection = new THREE.Matrix4();
  const resolveMaterial = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT,
    fragmentShader: RESOLVE,
    uniforms: {
      tColour: { value: cloudTarget.textures[0] },
      tFront: { value: cloudTarget.textures[1] },
      tLastColour: { value: null },
      tLastFront: { value: null },
      texel: { value: new THREE.Vector2() },
      projectionInverse: { value: camera.projectionMatrixInverse },
      cameraWorld: { value: camera.matrixWorld },
      lastViewProjection: { value: lastViewProjection },
      keep: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
  });
  const resolveQuad = new FullScreenQuad(resolveMaterial);

  const viewProjection = new THREE.Matrix4();
  const compositeMaterial = new THREE.ShaderMaterial({
    ...COMPOSITE,
    uniforms: {
      tCloud: { value: cloudTarget.textures[0] },
      tFront: { value: cloudTarget.textures[1] },
      projectionInverse: { value: camera.projectionMatrixInverse },
      cameraWorld: { value: camera.matrixWorld },
      viewProjection: { value: viewProjection },
    },
    depthTest: true,
    depthWrite: false,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.SrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const compositeQuad = new FullScreenQuad(compositeMaterial);

  const clock = new THREE.Clock();
  let on = true;
  let any = true; // the slider above none
  let coverEased = 0;
  let lastT = null;

  class VolumePass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
    }
    setSize(w, h) {
      const cw = Math.max(1, Math.round(w * V.scale)), ch = Math.max(1, Math.round(h * V.scale));
      cloudTarget.setSize(cw, ch);
      for (const t of history) t.setSize(cw, ch);
      resolveMaterial.uniforms.texel.value.set(1 / cw, 1 / ch);
      fresh = true;
      marchMaterial.uniforms.depthTexel.value.set(1 / w, 1 / h);
    }
    render(renderer, writeBuffer, readBuffer) {
      if (!on || !any) return;
      const t = clock.getElapsedTime();
      shared.drift.value = t * V.drift;
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      // 1. the sun's view
      aimSun();
      renderer.setRenderTarget(shadowTarget);
      shadowQuad.render(renderer);
      // 2. the clouds from the eye
      const u = marchMaterial.uniforms;
      u.frame.value = (u.frame.value + 1) % 4096;
      u.tDepth.value = readBuffer.depthTexture;
      u.sunColour.value.copy(sunTint(sun, col)).multiply(unit); // the sun's colour now (not its strength: the house's cloud dims that)
      renderer.setRenderTarget(cloudTarget);
      marchQuad.render(renderer);
      // 3. the last frames' mixed in
      const r = resolveMaterial.uniforms;
      r.tLastColour.value = history[current].textures[0];
      r.tLastFront.value = history[current].textures[1];
      r.keep.value = fresh ? 0 : V.keep;
      current = 1 - current;
      renderer.setRenderTarget(history[current]);
      resolveQuad.render(renderer);
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      lastViewProjection.copy(viewProjection);
      fresh = false;
      compositeMaterial.uniforms.tCloud.value = history[current].textures[0];
      compositeMaterial.uniforms.tFront.value = history[current].textures[1];
      // 4. over the scene, cut by its depth
      renderer.setRenderTarget(readBuffer);
      compositeQuad.render(renderer);
      renderer.autoClear = autoClear;
    }
  }
  const pass = new VolumePass();

  // The house's cover: the line to the sun through the field (the bake, on the CPU).
  const [nx, ny, nz] = field.size;
  const p = new THREE.Vector3();
  const coverNow = () => {
    const c = shared.cut.value;
    let od = 0;
    for (let s = 0; s < 400; s++) {
      p.copy(toSun).multiplyScalar(s * 5 + 2.5).add({ x: 0, y: 6, z: 0 });
      if (p.y > V.box.max[1] || p.z < V.box.min[2]) break;
      if (p.y < V.box.min[1] || p.z > V.box.max[2]) continue;
      const i = ((Math.floor((p.x - shared.drift.value - V.box.min[0]) / V.voxel) % nx) + nx) % nx;
      const j = Math.floor((p.y - V.box.min[1]) / V.voxel);
      const k = Math.floor((p.z - V.box.min[2]) / V.voxel);
      if (j < 0 || j >= ny || k < 0 || k >= nz) continue;
      const f = field.data[(k * ny + j) * nx + i] / 255;
      od += THREE.MathUtils.smoothstep(f, c.x, c.x + c.y) * 0.6 * V.sigma * 5;
    }
    return 1 - Math.exp(-od);
  };

  return {
    pass,
    shadow: { texture: shadowTarget.texture, matrix: shadowMatrix, from: S.from },
    bakeMs,
    /** The Clouds slider (0 clear .. 1 heavy): the field's cut. */
    setCover(k) {
      const c = THREE.MathUtils.clamp(k, 0, 1);
      shared.cut.value.set(THREE.MathUtils.lerp(0.95, 0.12, c), 0.2);
      any = c > 0.01;
    },
    setOn(v) {
      on = v;
    },
    /** The sun over the house (0 clear .. 1 behind a thick cloud), eased. */
    cover() {
      const t = clock.getElapsedTime();
      const dt = lastT === null ? 1e3 : t - lastT;
      lastT = t;
      coverEased += (coverNow() - coverEased) * (1 - Math.exp(-dt / V.follow));
      return on && any ? coverEased : 0;
    },
    dispose() {
      field.texture.dispose();
      noise.dispose();
      shadowTarget.dispose();
      cloudTarget.dispose();
      for (const t of history) t.dispose();
      resolveMaterial.dispose();
      resolveQuad.dispose();
      shadowMaterial.dispose();
      marchMaterial.dispose();
      compositeMaterial.dispose();
      shadowQuad.dispose();
      marchQuad.dispose();
      compositeQuad.dispose();
    },
  };
}
