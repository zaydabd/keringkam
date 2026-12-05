// Far rays (the user, 2026-12-05: "outside can have god rays too", then "okay go"): shafts of sun
// in the far air outside, coming down through the gaps in the clouds, the way the guides shown do
// "angel's ladders" (Kodeco's URP light scattering through clouds; Unreal's light shafts): the air
// is lit where the sun reaches it, and the shafts show because the air beside them is in the
// clouds' shade.
// For each pixel outside, march the air in front of it (to what it shows, or up to the clouds'
// underside), and for each bit of air ask whether the sun reaches it: follow the line to the sun
// up to the clouds' underside and read the painted sky there (the clouds are its grey and white,
// the gaps its blue). Two changes keep them rays, not haze (the user's "no haze"):
//   - only a gap counts, not open sky: clear there at a fine mip of the sky, but cloudy around it
//     at a wide one (a big clear patch lights all the air the same, which reads as a wash);
//   - the gaps are broken into rays by a noise on the clouds' underside (every bit of air under
//     the same spot shares it, so the rays fan out from the sun the way real ones do), and a
//     contrast step on the lit share of the air leaves clear sky between them.
// More air in front, more ray (the sky and the far bank most, the garden by the window little, the
// room none: it has its own beams); forward-thrown like the room's beams (brighter toward the sun).
// What stands in front (the bridge, the Assembly) has only the air before it, so the rays pass
// behind it.
// The clouds' edges that face the sun are lit (a silver lining), so the rays seem to come out of
// them: the sky's material gets a rim where a cloud ends on its sunward side.
// Drawn at half size right after the scene (it reads the scene's depth), added after the ink and
// the room's rays, on the outside only. The Look panel's "Far rays" slider sets both (0: none).
// Every number is a design choice.

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { PLAN } from '../world/plan.js';
import { chainCompile } from '../shaderPatch.js';
import { sunTint } from '../timeOfDay.js';

export const FAR_RAYS = {
  scale: 0.5, // the march's buffer, times the drawing buffer a side
  steps: 32,
  base: 450, // m: the clouds' undersides (the painted clouds are taken to sit this high)
  reach: 1300, // m: the furthest air marched (the sky dome)
  depth: 260, // m of air for most of a full ray (1 - e^(-m/depth))
  cloud: [0.3, 0.6], // the painted sky's whiteness (darkest / brightest channel, linear) that counts as cloud, from none to full
  gap: { fine: 2, wide: 6, from: 0.2, to: 0.55 }, // a gap: clear at the fine mip, cloudy around it at the wide one (from .. to: how cloudy)
  // The two looks (the Look panel's "Far rays style"; the user, 2026-12-05: "spread apart", "whiter",
  // "keep all these god ray as options"):
  //   contrast: the share of the air in front that is lit: no ray below, a full one above (rays
  //     with clear sky between, not a wash: no haze);
  //   streaks: the gaps broken into rays, a noise on the clouds' underside: m a cell (bigger:
  //     fewer rays, further apart), its share, its cut (higher: fewer), the finer noise's share;
  //   strength: the rays' light, times the sun's (at the slider's middle); colour: before the sun's.
  styles: {
    //   inView: only gaps the camera can see light the air (the rays come out of the clouds in
    //     view, not from clouds above the frame; margin: how far above the frame a gap still counts,
    //     in screen heights); overCloud: how much less they show over a cloud
    //     (they hang below the clouds, not in front of them);
    //   spread (soft only): the Look panel's "Ray spacing" slider sets the streaks between `close`
    //     and `far` (cell size and cut).
    soft: {
      contrast: [0.02, 0.1], streaks: { size: 42, share: 1, from: 0.4, to: 0.55, detail: 0.2 }, strength: 0.11, colour: '#ffffff', inView: 1, margin: 1, overCloud: 0.85,
      spread: { close: { size: 30, from: 0.3 }, far: { size: 110, from: 0.5 }, width: 0.15 },
    },
    heavenly: { contrast: [0.05, 0.22], streaks: { size: 16, share: 1, from: 0.42, to: 0.6, detail: 1 }, strength: 0.14, colour: '#fff0d6', inView: 0, overCloud: 0 },
  },
  style: 'soft',
  phase: { g: 0.5, iso: 0.25, ref: 0.6, max: 2 }, // as the room's beams (sunRays.js)
  blur: 1, // the added rays' blur: the tent's step, in march texels (1: the jitter's 3 x 3 pattern averages out)
  rim: { strength: 1.4, step: 0.018, power: 3 }, // the clouds' lit edges: brightness (times the sky's own), the step toward the sun (radians), how tightly it keeps to the sun's side of the sky
};

// GLSL: the painted sky's cloud cover in world direction `dir` (0 clear .. 1 cloud). Needs
// tSky, skyInverse (mat3: world to the dome's own frame), skyUv (the map's uv transform).
const CLOUD_GLSL = /* glsl */ `
  vec2 skyUvOf(vec3 dir) {
    vec3 l = normalize(skyInverse * dir);
    float u = fract(atan(l.z, -l.x) / 6.28318531); // SphereGeometry: x = -cos(phi) sin(theta), z = sin(phi) sin(theta)
    float v = 1.0 - acos(clamp(l.y, -1.0, 1.0)) / 3.14159265;
    return (skyUv * vec3(u, v, 1.0)).xy;
  }
  float cloudOf(vec3 c) {
    float w = min(min(c.r, c.g), c.b) / max(max(max(c.r, c.g), c.b), 1e-4); // blue sky low, grey and white clouds high
    return smoothstep(cloudFrom.x, cloudFrom.y, w);
  }
  float cloudAt(vec3 dir, float lod) { return cloudOf(textureLod(tSky, skyUvOf(dir), lod).rgb); }
`;

const MARCH = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    #define STEPS ${FAR_RAYS.steps}
    uniform sampler2D tDepth;
    uniform sampler2D tSky;
    uniform mat3 skyInverse;
    uniform mat3 skyUv;
    uniform vec2 cloudFrom;
    uniform mat4 projectionInverse;
    uniform mat4 cameraWorld;
    uniform vec3 toSun;
    uniform mat4 viewProjection;
    uniform vec3 inView; // only gaps in view (0 / 1), less over a cloud, how far above the frame a gap still counts
    uniform vec3 roomMin;
    uniform vec3 roomMax;
    uniform vec3 shape; // the clouds' height, the furthest air, m of air for a full ray
    uniform vec2 contrast;
    uniform vec4 gap; // fine mip, wide mip, how cloudy around (from, to)
    uniform vec4 streaks; // 1 / m a cell, share, cut from, to
    uniform float streakDetail; // the finer noise's share
    uniform vec4 phase; // g, iso share, 1 / the phase at the reference angle, max
    varying vec2 vUv;
    ${CLOUD_GLSL}
    float hg(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
    }
    // The finer gaps along the clouds' edges: every bit of air under the same spot shares it, so
    // the rays it makes fan out from the sun.
    float streakAt(vec2 at) {
      vec2 p = at * streaks.x;
      float n = mix(noise(p), 0.6 * noise(p) + 0.3 * noise(p * 2.3 + 17.0) + 0.1 * noise(p * 5.1 + 31.0), streakDetail);
      return mix(1.0, smoothstep(streaks.z, streaks.w, n), streaks.y);
    }
    vec3 worldAt(vec2 uv, float d) {
      vec4 v = projectionInverse * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      return (cameraWorld * vec4(v.xyz / v.w, 1.0)).xyz;
    }
    void main() {
      vec3 ro = cameraWorld[3].xyz;
      float d = texture2D(tDepth, vUv).x;
      bool sky = d >= 0.99999;
      vec3 p = worldAt(vUv, sky ? 0.5 : d);
      vec3 dir = normalize(p - ro);
      // The room's own pixels get none (its air has the room's beams).
      if (!sky && all(greaterThan(p, roomMin)) && all(lessThan(p, roomMax))) { gl_FragColor = vec4(0.0); return; }
      // The air in front: to what the pixel shows, the clouds' underside or the dome, whichever is first.
      float end = min(sky ? shape.y : length(p - ro), dir.y > 1e-3 ? (shape.x - ro.y) / dir.y : shape.y);
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float ds = end / float(STEPS);
      float lit = 0.0;
      for (int i = 0; i < STEPS; i++) {
        vec3 x = ro + dir * ((float(i) + j) * ds);
        // Where the sun's line from this bit of air meets the clouds' underside, seen from the eye
        // (the painted sky is that underside): a gap there lights this air.
        vec3 q = x + toSun * ((shape.x - x.y) / toSun.y);
        vec3 qd = normalize(q - ro);
        float open = 1.0 - cloudAt(qd, gap.x);
        float around = smoothstep(gap.z, gap.w, cloudAt(qd, gap.y));
        // Seen from the eye, is that gap in view? (Above the frame: the rays would come from nowhere.)
        vec4 c = viewProjection * vec4(ro + qd, 1.0);
        float seen = c.w > 0.0 ? 1.0 - smoothstep(1.0, 1.0 + inView.z, c.y / c.w * 0.5 + 0.5) : 0.0;
        lit += open * around * streakAt(q.xz) * mix(1.0, seen, inView.x);
      }
      float rays = smoothstep(contrast.x, contrast.y, lit / float(STEPS)) * (1.0 - exp(-end / shape.z));
      if (sky) rays *= 1.0 - inView.y * cloudAt(dir, 1.0); // below the clouds, not over them
      #ifdef FAR_LIT
      gl_FragColor = vec4(lit / float(STEPS), 0.0, 0.0, 1.0); return;
      #endif
      float ph = min(mix(hg(dot(dir, toSun), phase.x), 1.0, phase.y) * phase.z, phase.w);
      gl_FragColor = vec4(rays * ph, 0.0, 0.0, 1.0);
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
    uniform vec2 texel;
    uniform vec3 colour;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // A 3 x 3 tent over the march's texels (its jitter's grain smoothed out).
      float r = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        float w = (2.0 - abs(float(x))) * (2.0 - abs(float(y))) / 16.0;
        r += w * texture2D(tRays, vUv + vec2(float(x), float(y)) * texel).r;
      }
      gl_FragColor = vec4(c.rgb + colour * r, c.a); // the marks kept
      #ifdef FAR_VIEW
      gl_FragColor = vec4(vec3(r), 1.0);
      #endif
    }`,
};

/**
 * The far rays for the scene drawn by `camera`, lit by the directional light `sun`, with the
 * painted sky dome `sky` (riverside/index.js; its map is the cloud map, its material gets the lit
 * edges). `view` 'rays' shows the rays alone, 'lit' the lit share of the air (to tune them). Gives
 * the composer's buffers a depth texture if they have none. Returns { march, add } (march right
 * after the scene pass, add after the room's rays), setAmount(a) (0..1, 0.5 the designed look; 0
 * skips both and the rims), setStyle(name), hold(on), dispose().
 */
export function createFarRays(composer, camera, sun, sky, view = null) {
  const F = FAR_RAYS;
  const P = F.phase;
  const R = PLAN.room;
  const depths = [composer.renderTarget1, composer.renderTarget2].filter((rt) => !rt.depthTexture).map((rt) => (rt.depthTexture = new THREE.DepthTexture(1, 1)));
  const toSun = sun.userData.toSun ?? sun.position.clone().sub(sun.target.position).normalize(); // follows the sun (timeOfDay.js)
  const map = sky.material.map;
  sky.updateMatrixWorld();
  const skyInverse = new THREE.Matrix3().setFromMatrix4(sky.matrixWorld).invert();
  map.updateMatrix();
  const skyUniforms = {
    tSky: { value: map },
    skyInverse: { value: skyInverse },
    skyUv: { value: map.matrix },
    cloudFrom: { value: new THREE.Vector2(...F.cloud) },
  };
  const hg = (c, g) => (1 - g * g) / Math.pow(1 + g * g - 2 * g * c, 1.5);
  const uniforms = {
    ...skyUniforms,
    tDepth: { value: null },
    projectionInverse: { value: camera.projectionMatrixInverse },
    cameraWorld: { value: camera.matrixWorld },
    viewProjection: { value: new THREE.Matrix4() },
    inView: { value: new THREE.Vector3() },
    toSun: { value: toSun },
    roomMin: { value: new THREE.Vector3(R.x0, -0.05, R.z0) },
    roomMax: { value: new THREE.Vector3(R.x1, R.top, R.z1) },
    shape: { value: new THREE.Vector3(F.base, F.reach, F.depth) },
    contrast: { value: new THREE.Vector2() },
    gap: { value: new THREE.Vector4(F.gap.fine, F.gap.wide, F.gap.from, F.gap.to) },
    streaks: { value: new THREE.Vector4() },
    streakDetail: { value: 1 },
    phase: { value: new THREE.Vector4(P.g, P.iso, 1 / THREE.MathUtils.lerp(hg(P.ref, P.g), 1, P.iso), P.max) },
  };
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  target.texture.name = 'far rays';
  const marchMaterial = new THREE.ShaderMaterial({ ...MARCH, uniforms, depthTest: false, depthWrite: false, defines: view === 'lit' ? { FAR_LIT: 1 } : {} });
  const quad = new FullScreenQuad(marchMaterial);

  class MarchPass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
    }
    setSize(w, h) {
      target.setSize(Math.max(1, Math.round(w * F.scale)), Math.max(1, Math.round(h * F.scale)));
      add.uniforms.texel.value.set(F.blur / target.width, F.blur / target.height);
    }
    render(renderer, writeBuffer, readBuffer) {
      uniforms.viewProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      uniforms.tDepth.value = readBuffer.depthTexture;
      renderer.setRenderTarget(target);
      renderer.clear();
      quad.render(renderer);
    }
  }
  const add = new (class extends Pass {
    constructor() {
      super();
      this.uniforms = { tDiffuse: { value: null }, tRays: { value: target.texture }, texel: { value: new THREE.Vector2() }, colour: { value: new THREE.Color() } };
      this.material = new THREE.ShaderMaterial({ ...ADD, uniforms: this.uniforms, depthTest: false, depthWrite: false, defines: view ? { FAR_VIEW: 1 } : {} });
      this.quad = new FullScreenQuad(this.material);
    }
    render(renderer, writeBuffer, readBuffer) {
      this.uniforms.tDiffuse.value = readBuffer.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.quad.render(renderer);
    }
  })();
  const march = new MarchPass();

  // The clouds' lit edges, in the dome's own material (a MeshBasicMaterial with the painted map).
  const rim = { rimSun: { value: toSun }, rimShape: { value: new THREE.Vector3(F.rim.step, F.rim.power, 0) } };
  chainCompile(sky.material, 'far-rays-rim', (shader) => {
    Object.assign(shader.uniforms, skyUniforms, rim);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSkyDir;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSkyDir = mat3(modelMatrix) * position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSkyDir;
uniform sampler2D tSky;
uniform mat3 skyInverse;
uniform mat3 skyUv;
uniform vec2 cloudFrom;
uniform vec3 rimSun;
uniform vec3 rimShape; // step toward the sun (radians), power, strength
${CLOUD_GLSL}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  {
    vec3 dir = normalize(vSkyDir);
    vec3 toward = normalize(rimSun - dir * dot(rimSun, dir)); // along the sky, toward the sun
    float here = cloudOf(sampledDiffuseColor.rgb);
    float there = cloudAt(normalize(dir + toward * rimShape.x), 0.0);
    float sunSide = pow(0.5 + 0.5 * dot(dir, rimSun), rimShape.y);
    diffuseColor.rgb += diffuse * rimShape.z * here * (1.0 - there) * sunSide; // up to the dome's own brightness, times the strength
  }`,
      );
  });

  let k = 1;
  let held = false;
  let look = F.styles[F.style];
  let spacing = 0.6;
  const apply = () => {
    const st = { ...look.streaks };
    const sp = look.spread;
    if (sp) {
      st.size = THREE.MathUtils.lerp(sp.close.size, sp.far.size, spacing);
      st.from = THREE.MathUtils.lerp(sp.close.from, sp.far.from, spacing);
      st.to = st.from + sp.width;
    }
    uniforms.contrast.value.set(...look.contrast);
    uniforms.inView.value.set(look.inView, look.overCloud, look.margin ?? 0);
    uniforms.streaks.value.set(1 / st.size, st.share, st.from, st.to);
    uniforms.streakDetail.value = st.detail;
    // The time of day (timeOfDay.js): the colour follows the sun's.
    add.uniforms.colour.value.set(look.colour).multiply(sunTint(sun)).multiplyScalar(sun.intensity * look.strength * k);
    rim.rimShape.value.z = held ? 0 : F.rim.strength * k;
    march.enabled = add.enabled = k > 0;
  };
  /** The slider (0..1, the designed look at 0.5). */
  function setAmount(a) {
    k = THREE.MathUtils.clamp(a, 0, 1) * 2;
    apply();
  }
  setAmount(0.5);
  return {
    march,
    add,
    setAmount,
    /** The look: 'soft' or 'heavenly' (FAR_RAYS.styles). */
    setStyle(name) {
      look = F.styles[name] ?? F.styles[F.style];
      apply();
    },
    /** The Ray spacing slider (0 close .. 1 far apart; the soft look only). */
    setSpacing(s) {
      spacing = THREE.MathUtils.clamp(s, 0, 1);
      apply();
    },
    /** The rims off while `on` (the exposure meter's reading leaves them out, so they brighten). */
    hold(on) {
      held = on;
      apply();
    },
    dispose() {
      for (const d of depths) d.dispose();
      target.dispose();
      marchMaterial.dispose();
      quad.dispose();
      add.material.dispose();
      add.quad.dispose();
    },
  };
}
