// The river. After .claude/skills/threejs-water-optics (references/water-surface-system.md).
//
// What is followed:
//   - one authored wave list (WAVES): the normal, the crest metric and the roughness that the
//     filter removes all come from the same phases, in one evaluation;
//   - phase = k * dot(d, xz) - w * t with k = 2 pi / wavelength and w = sqrt(g k);
//   - the "normal-only" tier, stated plainly: the plane is flat, so there is no crest parallax
//     and no silhouette;
//   - each band fades out before its wavelength is smaller than the pixel footprint;
//   - side-aware Schlick Fresnel from the two refractive indices (the camera's side is set per
//     frame), mixing the water body with the reflection: energy stays within 1;
//   - a diagnostic view of each part (uView).
// Divergences and limits, on purpose:
//   - the reflection is a planar mirror of the outside (drawn from the mirrored camera at half
//     size), not an analytic sky. The mirror is flat; the wave normal shifts the lookup by
//     assuming that what is reflected is `reach` metres along the reflected ray: there is no
//     depth, so nearer or farther things shift a little too much or too little;
//   - no refraction and no depth: the water is silt, opaque after a few centimetres (R3 shows
//     nothing through it), so the body is one scattering colour, not a Beer-Lambert path;
//   - the footprint is taken along each wave's own direction (a plane wave needs samples only
//     across its crests); the slope a band loses to the filter is not thrown away: it widens
//     the reflection (three taps), as unresolved roughness does;
//   - `gain` scales the Fresnel term and `chop` the reflected shift: paint controls, 1 = physical;
//   - `shade` lets a reflection darker than the body show at steep angles, where Fresnel alone
//     hides it (the painting draws a dark patch under each boat): a paint control, 0 = physical;
//   - the reflection loses `silt` of its own hue and is tinted by `film` (by `filmAmount`), as R3
//     paints silty water (a clean surface reflects without a tint): paint controls, not physical.
//     Pass e10 lowered both (0.7 and 1 before), so the sky's blue shows in the river;
//   - the pale dashes are the crest metric of the same waves;
//   - below the surface only the Fresnel side changes: there is no underwater view.
// The painted look (2026-12-03, the user's choice: Suzume and Ghibli water with a few of Wind
// Waker's shapes, sky reflections kept): followed from Roystan's toon water
// (roystan.net/articles/toon-water: a noise thresholded at a cutoff, distorted and scrolled, its
// edge anti-aliased by smoothstep; foam where the water meets things) and Ameye's stylized water
// (ameye.dev/notes/stylized-water-shader: colour by depth, intersection foam). Divergences: there
// is no depth buffer, so "depth" is the distance to the nearest bank (both waterlines are known:
// SITE) and the foam round the piers is the distance to each pier's footprint (bridge.js
// pierFootprints, set once the model loads); the shapes are outlines of the noise's islands (Wind
// Waker's white lines) with a faint fill, not solid patches; all of it drifts with the current (FLOW).
//   - shallows: the body lighter and a little greener near the banks, in three soft painted bands
//     (Ghibli), with a faint net of light (caustics) that fades before it is finer than a pixel;
//   - shapes: sparse white outlines drifting downstream, kept thin so the sky still shows;
//   - foam: a broken white line along both banks and a ring drifting out from them; round each
//     pier a rim (thicker on its upstream face), rings spreading out, a V wake and churn behind.
// Later the same day (the user: "any other way to make the river more aesthetic", then "go" on
// painted reflections and water hyacinth, hyacinth.js; the sun's twinkling stars tried then were
// taken out at the user's word):
//   - painted reflections: the mirror smeared downward in horizontal brush strokes (as Ghibli and
//     Shinkai paint water), nine taps along the reflected ray's rise, the smear's length varying
//     stroke by stroke; a stylisation, `paint` 0 = the mirror as before;
// Wind (2026-12-03, evening; the user: "more stylized, more movement", and wind is coming later):
// one control, WIND { strength 0..1, dir }, that everything on the water reads (setWind):
//   - the waves' height (uWaveGain), how many white shapes there are;
//   - gust patches: darker, cooler ruffled patches (cat's paws) that sweep across the water
//     downwind, more and larger as it blows harder, with fine pale dashes across the wind inside;
//   - bold toon wave bands: long painted swells across the wind in three flat tones (a dark
//     trough, the water, a pale crest), warped by noise and rolling downwind;
//   - flat painted reflections: the reflection's value stepped into a few soft bands (`posterize`);
//   - the piers' wakes lengthen, and the hyacinth (hyacinth.js) drifts and bobs more.
// view: 0 final, 1 normal, 2 Fresnel, 3 how much of the finest band survives the filter,
//       4 reflection alone, 5 body alone, 6 crest metric, 7 roughness lost to the filter, 8 foam,
//       9 wind (red: gusts; green: the swells' phase; blue: where they show).

import * as THREE from 'three';
import { OUTSIDE_THEME } from '../themes/index.js';
import { SITE } from '../world/site.js';
import { dropDepth } from '../post/fullScreen.js';
import { valueNoise2Glsl } from '../../../utils/noise.js';

const G = 9.81;
const N_AIR = 1.0;
const N_WATER = 1.333;

/** The shared wave list: direction in XZ, wavelength (m), amplitude (m), steepness q. Authored estimates for a calm tidal river. */
export const WAVES = [
  { dir: [0.9, 0.44], length: 9, amplitude: 0.03, q: 0.3 },
  { dir: [-0.6, 0.8], length: 5.2, amplitude: 0.022, q: 0.3 },
  { dir: [0.25, -0.97], length: 3.1, amplitude: 0.016, q: 0.25 },
  { dir: [1, -0.1], length: 1.7, amplitude: 0.01, q: 0.2 },
  { dir: [-0.8, -0.6], length: 0.9, amplitude: 0.006, q: 0.2 },
].map((w) => {
  const l = Math.hypot(...w.dir);
  const k = (2 * Math.PI) / w.length;
  return { ...w, dir: [w.dir[0] / l, w.dir[1] / l], k, omega: Math.sqrt(G * k) };
});

/** The wind on the water: strength 0 (still) .. 1 (a stiff breeze), and the direction it blows towards [x, z]. A starting value; setWind changes it. */
// The way it blows: mostly left to right across the window's view (downstream), turned about 30°
// in towards the house (the user, 2026-12-04: "blow more left to right with it going in a bit";
// was [0.45, 0.89], from the far bank towards ours). The plants share it (scene/wind/).
export const WIND = { strength: 0.5, dir: [0.87, 0.5] };

/** The current: downstream along +x (upstream is the far left of the view, SITE.farLine), m/s. ESTIMATED. */
export const FLOW = { dir: [1, 0], speed: 0.35 };

// The painted look, metres unless said (a stylisation, judged in the window, street and pier shots):
//   shallow: how far from a bank the shallows reach; open: from the silt's brown to the open river's blue; caustic: the light net's cell (rad per metre);
//   shapes: noise scale [along, across the current] per metre, the cutoff where an island starts,
//           its outline's width (noise units), the distortion, the fill inside;
//   bank: the edge line's width, rings every `every`, `width` wide, moving out at `speed`, gone by `reach`;
//   pier: the rim's width and how much wider on the upstream face (`bow`), its rings, the wake's
//         spread (tan of its half angle), line width and length, the churn's length behind, and
//         how round the footprint's corners are (a share of its smaller half size).
export const STYLE = {
  shallow: 16,
  open: [4, 26],
  caustic: 0.9,
  shapes: { scale: [0.13, 0.3], cutoff: 0.72, width: 0.04, distort: 0.27, fill: 0.08 },
  bank: { width: 0.9, every: 2.6, ring: 0.22, speed: 0.35, reach: 7 },
  pier: {
    rim: 1.1,
    bow: 1.4,
    every: 2.6,
    ring: 0.28,
    speed: 0.6,
    reach: 8,
    spread: 0.27,
    wake: 0.3,
    length: 32,
    churn: 7,
    round: 0.35,
  },
  piers: 2, // at most this many piers have foam
  // wind: the waves' height at no wind and at full; gusts: their noise scale per metre, the
  // cutoff at no wind and at full, their speed downwind at full (m/s), how much cooler and darker,
  // how much of the mirror they take away;
  // swell: wavelength (m) at no wind and at full, speed at full (m/s), the warp, its tones' strength;
  // posterize: value bands in the reflection and how much of it is stepped
  wind: { waves: [0.5, 1.7] },
  gust: { scale: 0.022, cutoff: [0.72, 0.45], speed: 6, dark: 0.35, mirror: 0.55 },
  swell: { length: [18, 11], speed: 2.2, warp: 2.4, tone: 0.16 },
  posterize: { bands: 5, amount: 0.55 },
  // painted reflections: the smear's angle (rad of the reflected ray's rise) at its shortest and
  // longest; brush strokes `stroke` [along x, across z] per metre; how much each stroke's value varies
  paint: { smear: [0.03, 0.12], stroke: [0.04, 0.9], value: 0.12 },
};

/** Fresnel reflectance at normal incidence, from the camera's side of the surface. */
export const fresnelF0 = (below = false) => {
  const eta = below ? N_WATER / N_AIR : N_AIR / N_WATER;
  return ((1 - eta) / (1 + eta)) ** 2;
};

const f = (n) => n.toFixed(5);

/**
 * The water material and its mirror. `level` is the water's height; `layer` is the layer the
 * mirrored camera draws (everything outside except the water itself).
 */
// The glare path: the sun's height (sine) it is full under and gone above, the lobe's tightness
// (across: a power, side to side; along: up and down, a sine), its strength (times the sky's pale light).
const GLARE = { low: 0.35, high: 0.7, across: 250, along: 0.5, strength: 7 };
// A kept mirror image (`keep`, the River reflection setting's "Kept while still") is drawn again
// when the view moves, when redraw() is called, and at least this often (s), so slow changes (the
// time of day, the plants' sway) still reach the river. A design choice. 'still' leaves that last one
// out: on a phone the extra picture is a dropped frame every 5 s (the user, 2026-12-26: phones at 30).
const KEPT_REFRESH_S = 5;
// And while the camera goes from one shot to another, 'still' draws it on one frame in so many: the river
// looks the picture up as the camera it was drawn from saw it, so it stays in place on those between.
const MOVING_EVERY = 4;

export function createWater({
  keep = 'live',
  level,
  layer = 2,
  paint = OUTSIDE_THEME.water.paint,
  foam = OUTSIDE_THEME.water.foam,
  shallow = OUTSIDE_THEME.water.shallow,
  caustic = OUTSIDE_THEME.water.caustic,
  shapes = OUTSIDE_THEME.water.shapes,
  bankFoam = OUTSIDE_THEME.water.bankFoam,
  pierFoam = OUTSIDE_THEME.water.pierFoam,
  body = OUTSIDE_THEME.water.body,
  deep = OUTSIDE_THEME.water.deep,
  skyTint = OUTSIDE_THEME.water.sky,
  skyAmount = OUTSIDE_THEME.water.skyAmount,
  film = OUTSIDE_THEME.water.film,
  silt = OUTSIDE_THEME.water.silt,
  filmAmount = OUTSIDE_THEME.water.filmAmount,
  bodyLight = OUTSIDE_THEME.water.bodyLight,
  pale = OUTSIDE_THEME.air.daylight,
  sun = new THREE.Vector3(0, 1, 0),
  light = 1,
  key = 1,
  fog,
  gain = OUTSIDE_THEME.water.gain,
  chop = OUTSIDE_THEME.water.chop,
  streak = OUTSIDE_THEME.water.streak,
  glint = OUTSIDE_THEME.water.glint,
  shade = 0.8,
  reach = 14,
}) {
  const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
  const keptView = new Float64Array(32).fill(NaN); // the camera's matrixWorld and projection the kept image was drawn from
  let keptAt = -Infinity; // s, performance.now: when the kept image was drawn
  let keptFor = 0; // frames of a move it has been kept for
  const textureMatrix = new THREE.Matrix4();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uMirror: { value: target.texture },
      uMirrorMatrix: { value: textureMatrix },
      uMirrorOn: { value: 0 },
      uTime: { value: 0 },
      uEta: { value: N_AIR / N_WATER },
      uBody: { value: new THREE.Color(body).multiplyScalar(key) },
      uDeep: { value: new THREE.Color(deep).multiplyScalar(key) },
      uSkyTint: { value: new THREE.Color(skyTint) },
      uSkyAmount: { value: skyAmount },
      uPale: { value: new THREE.Color(pale).multiplyScalar(light) },
      uSun: { value: Math.abs(sun.lengthSq() - 1) < 1e-6 ? sun : sun.clone().normalize() }, // a unit one kept: it follows the sun
      uFilm: { value: new THREE.Color(film) },
      uSilt: { value: silt }, // how much of its own hue the reflection loses
      uFilmAmount: { value: filmAmount }, // how much the film tints it
      uSunLight: { value: 5.6 * light * bodyLight }, // how bright the lit water body is
      uGain: { value: gain },
      uShade: { value: shade },
      uChop: { value: chop },
      uStreak: { value: streak }, // painted streaks along the current: how much they lighten
      uGlint: { value: glint }, // sun glints on the ripples facing it: their strength
      uReach: { value: reach },
      uFoam: { value: new THREE.Color(foam).multiplyScalar(light) },
      uShallow: { value: shallow }, // how much lighter the shallows are
      uCaustic: { value: caustic }, // the light net's strength
      uShapes: { value: shapes }, // the white shapes' strength
      uBankFoam: { value: bankFoam },
      uPierFoam: { value: pierFoam },
      uFar: { value: SITE.farLine.map(([x, z]) => new THREE.Vector2(x, z)) },
      uPierA: { value: Array.from({ length: STYLE.piers }, () => new THREE.Vector4()) }, // centre x, z; axis u x, z
      uPierH: { value: Array.from({ length: STYLE.piers }, () => new THREE.Vector2()) }, // half sizes along u, v
      uPiers: { value: 0 },
      uPaint: { value: paint }, // painted reflections: 0 the plain mirror
      uWind: { value: new THREE.Vector2(...WIND.dir).normalize() }, // the way the wind blows
      uWindStrength: { value: WIND.strength },
      uWaveGain: { value: 1 }, // set from the wind (setWind)
      uWindTime: { value: 0 }, // seconds of wind run so far, at strength 1 (setWind and tick keep it)
      uFogColor: { value: fog.color },
      uFogNear: { value: fog.near },
      uFogFar: { value: fog.far },
      uView: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying float vDepth;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vec4 mv = viewMatrix * w;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMirror;
      uniform mat4 uMirrorMatrix;
      uniform float uSilt, uFilmAmount, uMirrorOn, uTime, uEta, uSunLight, uGain, uShade, uChop, uReach, uFogNear, uFogFar, uView, uStreak, uGlint;
      uniform float uSkyAmount;
      uniform vec3 uBody, uDeep, uSkyTint, uFilm, uPale, uSun, uFogColor, uFoam;
      uniform float uShallow, uCaustic, uShapes, uBankFoam, uPierFoam, uPiers, uPaint, uWindStrength, uWaveGain, uWindTime;
      uniform vec2 uWind;
      uniform vec2 uFar[${SITE.farLine.length}];
      uniform vec4 uPierA[${STYLE.piers}];
      uniform vec2 uPierH[${STYLE.piers}];
      varying vec3 vWorld;
      varying float vDepth;
      const vec2 FL = vec2(${f(FLOW.dir[0])}, ${f(FLOW.dir[1])}); // downstream
      const vec2 FP = vec2(${f(-FLOW.dir[1])}, ${f(FLOW.dir[0])}); // across the current
      const float FS = ${f(FLOW.speed)};

      // One band of the shared list. Adds its slope, its part of the normal's y term (the crest
      // metric), and the slope variance the footprint filter removed. Returns what survived.
      float band(vec2 p, vec2 dpx, vec2 dpy, vec2 d, float k, float A, float q, float w, inout vec2 slope, inout float ny, inout float lost) {
        float footprint = max(abs(dot(d, dpx)), abs(dot(d, dpy))); // metres per pixel, across the crests
        float keep = 1.0 - smoothstep(0.0, 1.6, footprint * k);
        A *= uWaveGain;
        float phase = k * dot(d, p) - w * uTime;
        slope += d * (k * A * cos(phase)) * keep;
        ny += q * k * A * sin(phase) * keep;
        lost += 0.5 * k * A * k * A * (1.0 - keep * keep);
        return keep;
      }

      ${valueNoise2Glsl('wH', 'wN')} // 2D value noise (utils/noise.js)

      // Metres to the nearest bank: our waterline (straight along x) or the far one (SITE.farLine).
      float shoreDist(vec2 p) {
        float d = max(${f(SITE.near.waterline)} - p.y, 0.0);
        for (int i = 0; i < ${SITE.farLine.length - 1}; i++) {
          vec2 a = uFar[i], ba = uFar[i + 1] - a, pa = p - a;
          d = min(d, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)));
        }
        return d;
      }

      // A line every 'every' metres of d, 'width' wide, moving out at 'speed': 1 on a line. px: metres per pixel.
      float rings(float d, float every, float width, float speed, float px) {
        float ph = fract((d - uTime * speed) / every);
        return 1.0 - smoothstep(width, width + px, min(ph, 1.0 - ph) * every);
      }

      // The foam round the piers: rim, rings, wake and churn (STYLE.pier).
      float pierFoam(vec2 p, float px) {
        float foam = 0.0;
        for (int i = 0; i < ${STYLE.piers}; i++) {
          if (float(i) >= uPiers) break;
          vec2 c = uPierA[i].xy, u = uPierA[i].zw, v = vec2(-u.y, u.x), h = uPierH[i];
          float round = ${f(STYLE.pier.round)} * min(h.x, h.y); // the foot is a rounded block (an octagon in the model)
          vec2 r = p - c, q = abs(vec2(dot(r, u), dot(r, v))) - h + round;
          float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - round; // metres out from the footprint
          float a = dot(r, FL), b = dot(r, FP);
          float hl = abs(dot(u, FL)) * h.x + abs(dot(v, FL)) * h.y; // half its length along the current
          float hw = abs(dot(u, FP)) * h.x + abs(dot(v, FP)) * h.y; // half its width across
          float bow = smoothstep(0.0, hl, -a); // 1 at the upstream face
          float rr = ${f(STYLE.pier.rim)} * (0.6 + 0.8 * wN(p * 1.1 - FL * uTime * FS * 1.7)) * (1.0 + ${f(STYLE.pier.bow)} * bow);
          float rim = 1.0 - smoothstep(rr - px, rr + px, d);
          float ring = rings(d, ${f(STYLE.pier.every)}, ${f(STYLE.pier.ring)}, ${f(STYLE.pier.speed)}, px)
            * (1.0 - smoothstep(0.0, ${f(STYLE.pier.reach)}, d)) * smoothstep(0.35, 0.5, wN(p * 0.7 + 3.0));
          float down = a - hl; // metres downstream past its back
          float arm = abs(abs(b) - (hw + max(down, 0.0) * ${f(STYLE.pier.spread)}));
          float broken = smoothstep(0.3, 0.45, wN(vec2((a - uTime * FS) * 0.35, b * 0.5)));
          float wake = (1.0 - smoothstep(${f(STYLE.pier.wake)}, ${f(STYLE.pier.wake)} + px, arm)) * smoothstep(-1.0, 1.0, down)
            * (1.0 - smoothstep(0.0, ${f(STYLE.pier.length)} * (0.6 + 0.8 * uWindStrength), down)) * broken;
          float inside = 1.0 - smoothstep(-0.5, 0.5, abs(b) - hw - max(down, 0.0) * ${f(STYLE.pier.spread)});
          float churn = smoothstep(0.55, 0.6, wN((r - FL * uTime * FS) * 0.8)) * smoothstep(-1.0, 0.5, down)
            * (1.0 - smoothstep(0.0, ${f(STYLE.pier.churn)}, down)) * inside;
          foam = max(foam, max(max(rim, ring * 0.85), max(wake, churn)) * step(0.0, d));
        }
        return foam;
      }

      vec3 mirror(vec3 R) {
        vec4 c = uMirrorMatrix * vec4(vWorld + R * uReach, 1.0);
        return texture2D(uMirror, clamp(c.xy / c.w, 0.002, 0.998)).rgb;
      }

      void main() {
        vec2 p = vWorld.xz;
        vec2 dpx = dFdx(p), dpy = dFdy(p);
        vec2 slope = vec2(0.0);
        float ny = 0.0, lost = 0.0, keep = 0.0, crestMax = 0.0;
${WAVES.map((w) => `        keep = band(p, dpx, dpy, vec2(${f(w.dir[0])}, ${f(w.dir[1])}), ${f(w.k)}, ${f(w.amplitude)}, ${f(w.q)}, ${f(w.omega)}, slope, ny, lost); crestMax += ${f(w.q * w.k * w.amplitude)} * keep * uWaveGain;`).join('\n')}
        vec3 n = normalize(vec3(-slope.x, 1.0 - ny, -slope.y));
        float crest = crestMax > 0.0 ? clamp(ny / crestMax, -1.0, 1.0) : 0.0; // -1 trough .. 1 crest, of what is resolved

        vec3 V = normalize(cameraPosition - vWorld);
        float side = V.y < 0.0 ? -1.0 : 1.0; // the camera's side: the normal faces it
        float F0 = pow((1.0 - uEta) / (1.0 + uEta), 2.0);
        float fresnel = clamp(uGain * (F0 + (1.0 - F0) * pow(1.0 - abs(dot(n, V)), 5.0)), 0.0, 1.0);

        // Reflection: the flat mirror, looked up along the wave's reflected ray.
        vec3 nc = normalize(mix(vec3(0.0, 1.0, 0.0), n, uChop)) * side;
        vec3 R = reflect(-V, nc);
        R.y = side * max(side * R.y, 0.03);
        R = normalize(R);
        vec3 refl = uPale;
        if (uMirrorOn > 0.5) {
          float spread = 2.0 * sqrt(lost) * uChop; // the angle the lost slopes would have spread the ray by
          vec3 up = vec3(0.0, spread, 0.0);
          refl = 0.5 * mirror(R) + 0.25 * mirror(normalize(R + up)) + 0.25 * mirror(normalize(R - up * 0.6));
          // Painted: smeared downward in horizontal brush strokes, each stroke its own length and value.
          float brush = wN(p * vec2(${f(STYLE.paint.stroke[0])}, ${f(STYLE.paint.stroke[1])})) * 0.7 + wN(p * vec2(${f(2.3 * STYLE.paint.stroke[0])}, ${f(2.1 * STYLE.paint.stroke[1])}) + 9.0) * 0.3;
          float smear = mix(${f(STYLE.paint.smear[0])}, ${f(STYLE.paint.smear[1])}, brush);
          vec3 painted = vec3(0.0);
          for (int i = 0; i < 9; i++) {
            float t = float(i) / 8.0;
            painted += mirror(normalize(R - vec3(0.0, smear * t, 0.0))) * (1.0 - 0.6 * t);
          }
          painted /= 6.3; // the weights' sum: 9 - 0.6 * 4.5
          painted *= 1.0 + ${f(STYLE.paint.value)} * (brush - 0.5) * 2.0;
          refl = mix(refl, painted, uPaint);
          // Flat painted value: the reflection's lightness stepped into soft bands, its hue kept.
          float lr = dot(refl, vec3(0.2126, 0.7152, 0.0722));
          float lq = lr * ${f(STYLE.posterize.bands)};
          lq = (floor(lq) + smoothstep(0.75, 1.0, fract(lq))) / ${f(STYLE.posterize.bands)};
          refl = mix(refl, refl * lq / max(lr, 1e-4), ${f(STYLE.posterize.amount)});
        }
        refl = mix(refl, vec3(dot(refl, vec3(0.2126, 0.7152, 0.0722))), uSilt) * mix(vec3(1.0), uFilm, uFilmAmount); // the silt film: keeps the value, takes some of the water's hue
        // The open sky in it (the bright part) takes the blue from higher up; less under a low sun.
        float shore = shoreDist(p);
        float open = smoothstep(${f(STYLE.open[0])}, ${f(STYLE.open[1])}, shore); // 0 at the banks .. 1 out in the river
        float day = mix(0.55, 1.0, smoothstep(0.3, 0.7, uSun.y));
        float skyIn = smoothstep(0.35, 0.8, dot(refl, vec3(0.2126, 0.7152, 0.0722)) / max(dot(uPale, vec3(0.2126, 0.7152, 0.0722)), 1e-4));
        refl = mix(refl, refl * uSkyTint, skyIn * uSkyAmount * day * (0.35 + 0.65 * open));

        vec3 body = mix(uBody, uDeep, open * day) * uSunLight * (0.55 + 0.45 * max(dot(n, uSun), 0.0));
        float px = max(length(dpx), length(dpy)); // metres per pixel
        // Shallows (Ghibli): lighter and a touch greener near the banks, in three soft painted
        // bands, with a faint net of light that fades before it is finer than a pixel.
        float sh = 1.0 - smoothstep(0.0, ${f(STYLE.shallow)}, shore);
        float b3 = sh * 3.0;
        float banded = (floor(b3) + smoothstep(0.7, 1.0, fract(b3))) / 3.0;
        body = mix(body, body * vec3(0.96, 1.07, 1.03) * 1.35, banded * uShallow);
        vec2 cq = p * ${f(STYLE.caustic)} + (vec2(wN(p * 0.3 + uTime * 0.15), wN(p * 0.3 - uTime * 0.12 + 5.0)) - 0.5) * 3.0;
        float net = abs(sin(cq.x + sin(cq.y * 0.7 + uTime * 0.5)) * sin(cq.y + sin(cq.x * 0.8 - uTime * 0.4)));
        float caustic = (1.0 - smoothstep(0.0, 0.16, net)) * sh * (1.0 - smoothstep(0.08, 0.3, px));
        body = mix(body, body * 1.6, caustic * uCaustic);
        float lb = dot(body, vec3(0.2126, 0.7152, 0.0722));
        float darker = clamp((lb - dot(refl, vec3(0.2126, 0.7152, 0.0722))) / max(lb, 1e-4), 0.0, 1.0);
        // Gusts (cat's paws): patches that sweep downwind; the ruffled water there mirrors less of
        // the sky, so the body shows through, a little cooler: more and larger as it blows harder.
        vec2 wd = normalize(uWind), wp = vec2(-wd.y, wd.x);
        vec2 gq = (p - wd * uWindTime * ${f(STYLE.gust.speed)}) * ${f(STYLE.gust.scale)};
        float gn = wN(gq * vec2(1.0, 1.6)) * 0.65 + wN(gq * 2.7 + 3.3) * 0.35;
        float gc = mix(${f(STYLE.gust.cutoff[0])}, ${f(STYLE.gust.cutoff[1])}, uWindStrength);
        float gfw = fwidth(gn) + 1e-4;
        float gust = smoothstep(gc - gfw, gc + gfw * 2.0, gn);
        vec3 col = mix(body, refl, max(fresnel * (1.0 - ${f(STYLE.gust.mirror)} * gust), uShade * darker * uMirrorOn));
        // Ripple strokes, from the crest metric of the same waves: pale on the crests, a darker
        // wash in the troughs (paint, in place of glints and foam).
        float strokes = 1.0 - smoothstep(0.0, 1.6, max(length(dpx), length(dpy)) * 2.0); // none where a pixel is wider than the ripples
        col *= 1.0 - 0.16 * strokes * smoothstep(0.55, 0.9, -crest);
        col = mix(col, uPale * uFilm, strokes * smoothstep(0.7, 0.92, crest) * 0.55);
        // Bold toon swells across the wind, rolling downwind: three flat tones, warped by noise.
        float wl = mix(${f(STYLE.swell.length[0])}, ${f(STYLE.swell.length[1])}, uWindStrength);
        float sa = dot(p, wd), sc = dot(p, wp);
        float sph = (sa - uWindTime * ${f(STYLE.swell.speed)}) / wl + (wN(vec2(sa * 0.02, sc * 0.05)) - 0.5) * ${f(STYLE.swell.warp)};
        float sw = sin(sph * 6.2832);
        float sfw = fwidth(sph) * 6.2832 * 1.5 + 1e-4;
        float swellOn = (1.0 - smoothstep(0.3, 0.7, fwidth(sph))) * (0.35 + 0.65 * uWindStrength) * smoothstep(0.25, 0.6, wN(vec2(sa * 0.012, sc * 0.03) + 2.0));
        col *= 1.0 - ${f(STYLE.swell.tone)} * smoothstep(0.55 - sfw, 0.55 + sfw, -sw) * swellOn;
        col = mix(col, max(col, uPale * uFilm * 0.9), ${f(STYLE.swell.tone * 1.6)} * smoothstep(0.75 - sfw, 0.75 + sfw, sw) * swellOn);
        col = mix(col, col * vec3(0.86, 0.9, 0.97), gust * ${f(STYLE.gust.dark)});
        float dash = smoothstep(0.62, 0.7, wN(vec2(dot(p, wd) * 1.4, dot(p, wp) * 0.25) - vec2(uWindTime * 3.0, 0.0)));
        col = mix(col, uPale * uFilm, dash * gust * strokes * 0.35);
        // Painted streaks along the current (the river runs along x): long pale brush marks that
        // drift slowly downstream, stretched 25 to 1, broken up by a second noise (a stylisation).
        vec2 sp = vec2((p.x - uTime * FS) * 0.012, p.y * 0.3);
        float st = smoothstep(0.62, 0.8, wN(sp) * 0.7 + wN(sp * vec2(3.1, 2.3) + 7.0) * 0.3);
        col = mix(col, max(col, uPale * uFilm * 0.85), st * uStreak);
        // Sun glints: where a ripple turns the sun into the eye, a short warm dab, kept to the
        // resolved ripples and broken into dabs by noise.
        float g = pow(max(dot(reflect(-uSun, n * side), V), 0.0), 220.0) * step(0.55, wN(p * 1.7));
        col += uPale * vec3(1.0, 0.93, 0.78) * g * uGlint * strokes;
        // The glare path under a low sun (early and late it is in the window view, timeOfDay.js): the
        // ripples turn its light into the eye over a wide lobe, a column of glitter down the river
        // under it, broken into short dabs across the current that drift with it. None at noon.
        float low = smoothstep(${f(GLARE.high)}, ${f(GLARE.low)}, uSun.y);
        vec3 Rs = reflect(-uSun, n * side);
        float across = max(dot(normalize(Rs.xz + 1e-5), normalize(V.xz + 1e-5)), 0.0); // narrow side to side,
        float path = pow(across, ${f(GLARE.across)}) * exp(-pow((Rs.y - V.y) / ${f(GLARE.along)}, 2.0)); // long up and down the water
        float dabs = smoothstep(0.45, 0.75, wN(vec2((p.x - uTime * FS) * 0.5, p.y * 2.6)));
        col += uPale * vec3(1.0, 0.95, 0.86) * path * dabs * low * ${f(GLARE.strength)};
        // Wind Waker's white: sparse outlined shapes drifting with the current (a thresholded,
        // distorted noise; its edge anti-aliased, faded where the outline is under a pixel), the
        // foam along both banks, and the foam round the piers.
        vec2 sq = vec2((dot(p, FL) - uTime * FS) * ${f(STYLE.shapes.scale[0])}, dot(p, FP) * ${f(STYLE.shapes.scale[1])});
        vec2 dist = (vec2(wN(sq * 0.6 + 3.1), wN(sq * 0.6 + 8.7)) - 0.5) * ${f(2 * STYLE.shapes.distort)};
        float sn = wN(sq + dist) * 0.65 + wN(sq * 2.3 + dist + 4.0) * 0.35;
        float fw = fwidth(sn);
        float c0 = ${f(STYLE.shapes.cutoff)} - 0.08 * (uWindStrength - 0.5), c1 = c0 + max(${f(STYLE.shapes.width)}, 1.3 * fw); // far off, the outline keeps a pixel or so, as an ink line does
        float shape = (smoothstep(c0 - fw, c0 + fw, sn) - smoothstep(c1 - fw, c1 + fw, sn)) + smoothstep(c1 - fw, c1 + fw, sn) * ${f(STYLE.shapes.fill)};
        shape *= 1.0 - smoothstep(${f(4 * STYLE.shapes.width)}, ${f(10 * STYLE.shapes.width)}, fw); // gone where a pixel spans a whole shape
        float bankR = ${f(STYLE.bank.width)} * (0.4 + 0.9 * wN(p * 0.4 - FL * uTime * FS));
        float bank = 1.0 - smoothstep(bankR - px, bankR + px, shore);
        bank = max(bank, 0.8 * rings(shore, ${f(STYLE.bank.every)}, ${f(STYLE.bank.ring)}, ${f(STYLE.bank.speed)}, px)
          * (1.0 - smoothstep(0.0, ${f(STYLE.bank.reach)}, shore)) * smoothstep(0.4, 0.55, wN(p * 0.3 + 11.0)));
        float foam = clamp(max(max(shape * uShapes, bank * uBankFoam), pierFoam(p, px) * uPierFoam), 0.0, 1.0);
        col = mix(col, uFoam, foam);
        col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, vDepth)); // the same haze as the land

        if (uView > 0.5) {
          col = uView < 1.5 ? n * 0.5 + 0.5
              : uView < 2.5 ? vec3(fresnel)
              : uView < 3.5 ? vec3(keep)
              : uView < 4.5 ? refl
              : uView < 5.5 ? body
              : uView < 6.5 ? vec3(crest * 0.5 + 0.5)
              : uView < 7.5 ? vec3(sqrt(lost) * 20.0)
              : uView < 8.5 ? vec3(foam)
              : vec3(gust, 0.5 + 0.5 * sw * swellOn, swellOn);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  // The mirrored camera (after three's Reflector: reflected pose, oblique near plane at the water).
  const cam = new THREE.PerspectiveCamera();
  cam.layers.set(layer);
  const up = new THREE.Vector3(0, 1, 0);
  const point = new THREE.Vector3(0, level, 0);
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const q = new THREE.Vector4();
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  const rot = new THREE.Matrix4();
  const size = new THREE.Vector2();
  const reflectAbout = (v) => v.sub(point).reflect(up).add(point);

  /** Points the mirrored camera as `camera` sees the water, and the water at its picture. Returns it. */
  function aimMirror(camera) {
    eye.setFromMatrixPosition(camera.matrixWorld);
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(eye);
    cam.position.copy(reflectAbout(eye.clone()));
    cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(up);
    cam.lookAt(reflectAbout(look));
    cam.near = camera.near;
    cam.far = camera.far;
    cam.updateMatrixWorld();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    cam.projectionMatrix.copy(camera.projectionMatrix);

    textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    textureMatrix.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    // Oblique near plane, so nothing under the water is drawn into the mirror (Lengyel).
    plane.setFromNormalAndCoplanarPoint(up, point).applyMatrix4(cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    return cam;
  }

  const run = { value: 1 }; // how much of the wind's run there is (the wind's clock: none while the opening fades in)
  return {
    material,
    target,
    run,
    /** The wind: strength 0..1 and, if given, the direction it blows towards [x, z]. */
    setWind(strength, dir) {
      const U = material.uniforms;
      U.uWindStrength.value = THREE.MathUtils.clamp(strength, 0, 1);
      if (dir) U.uWind.value.set(dir[0], dir[1]).normalize();
      U.uWaveGain.value = THREE.MathUtils.lerp(STYLE.wind.waves[0], STYLE.wind.waves[1], U.uWindStrength.value);
    },
    /** Moves the water to time t (s): the wind's run grows by its strength, so a change of wind never jumps. */
    tick(t) {
      const U = material.uniforms;
      U.uWindTime.value += Math.max(0, t - U.uTime.value) * (0.3 + 0.7 * U.uWindStrength.value) * run.value;
      U.uTime.value = t;
    },
    /** The bridge's pier footprints (bridge.js pierFootprints), for the foam round them. */
    setPiers(footprints) {
      const U = material.uniforms;
      footprints.slice(0, STYLE.piers).forEach(({ c, u, h }, i) => {
        U.uPierA.value[i].set(c[0], c[1], u[0], u[1]);
        U.uPierH.value[i].set(h[0], h[1]);
      });
      U.uPiers.value = Math.min(footprints.length, STYLE.piers);
    },
    /** A kept mirror image is drawn again on the next renderMirror. */
    redraw() {
      keptAt = -Infinity;
    },
    aimMirror,
    /** Draws the mirror image for this frame (kept: only when the view moved, see KEPT_REFRESH_S; `moving`: on the way between shots, see MOVING_EVERY). Call before the main render. */
    renderMirror(renderer, scene, camera, moving = false) {
      material.uniforms.uEta.value = camera.position.y < level ? N_WATER / N_AIR : N_AIR / N_WATER;
      if (camera.position.y <= level) {
        material.uniforms.uMirrorOn.value = 0; // no mirror from below: the body and the pale sky only
        return;
      }
      renderer.getDrawingBufferSize(size);
      const w = Math.max(2, Math.round(size.x / 2));
      const h = Math.max(2, Math.round(size.y / 2));
      if (target.width !== w || target.height !== h) {
        target.setSize(w, h);
        keptAt = -Infinity;
      }

      camera.updateMatrixWorld();
      if (keep !== 'live') {
        const now = performance.now() / 1000;
        const same = keptView.every(
          (v, i) => v === (i < 16 ? camera.matrixWorld.elements[i] : camera.projectionMatrix.elements[i - 16]),
        );
        const drawn = keptAt > -Infinity;
        const between = keep === 'still' && drawn && moving && ++keptFor < MOVING_EVERY;
        if (between || (same && (keep === 'still' ? drawn : now - keptAt < KEPT_REFRESH_S))) {
          material.uniforms.uMirrorOn.value = 1;
          return;
        }
        keptView.set(camera.matrixWorld.elements);
        keptView.set(camera.projectionMatrix.elements, 16);
        keptAt = now;
        keptFor = 0;
      }
      aimMirror(camera);

      material.uniforms.uMirrorOn.value = 1;
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, cam);
      dropDepth(renderer); // the river reads the mirror's colour only
      renderer.setRenderTarget(before);
    },
    dispose() {
      target.dispose();
      material.dispose();
    },
  };
}
