// The sky as layers (the user, 2026-12-05: "create a proper cloud god ray approach... rethink the
// whole sky", then "go with A"): the painted dome keeps the blue, the haze and the far scraps of
// cloud low down; the big clouds are cards of their own (each one mass painted as the sky's,
// riverside/cloudPaint.js), at several distances, facing the house (tipped back as they are higher), the
// way anime backgrounds and Genshin's sky layer their clouds. Because each cloud is its own thing,
// the god rays (post/cloudRays.js) are the sun's light let through between them, and a cloud can
// cross the sun.
// - Cover: the Look panel's "Clouds" slider shows a share of them (fewer clouds, a brighter day and
//   fewer rays; none, a clear sky).
// - Drift: they turn round the house the way the wind blows across the view, nearer ones faster
//   (they move at a speed in metres, so their angle changes faster close by).
// - The cover over the sun: read from each card's small copy (its coverage, and how grey it is:
//   thick grey cloud covers, the bright white edges barely).
// - Seen toward the sun, a cloud is lit from behind: its thick body greyer, its thin edges and
//   wisps bright (the silver lining), by how close it is to the sun (each card's thickness map).
// - Overhead: clouds above the house, out of sight from the window (the user, 2026-12-06: "the
//   shadow and reflections on the river and clouds above the house affecting the god rays at the
//   house"). Never drawn; only their shadows: they drift with the wind across the river, the far
//   bank, the bridge and the Assembly (post/cloudRays.js), and over the house they dim its sun (the
//   cover). The far cards sit too far out for their shadows to reach the land in view.
// Every number is a design choice.

import * as THREE from 'three';
import { paintCumulusCard } from './cloudPaint.js';
import { rng } from '../paint/core.js';
import { NO_INK_LAYER, MIRROR_LAYER, CLOUD_LAYER } from '../layers.js';

export const CLOUD_LAYERS = {
  // Three tiers round the sky (the Clouds slider shows the same share of each; counts a power of 2):
  // big banks low over the horizon, and smaller broken clouds higher up, toward the sun, whose
  // gaps the rays come through (they show along the top of the window).
  //   distance: m from the house; base: degrees, the flat base's height above the horizon (nearer
  //   ones higher); width: degrees across; paint: the mass painted (sky px, as the dome's) and its
  //   perspective scale; k: the paint detail, times the dome's (nearer, larger on screen: sharper);
  //   broken: how broken up (0 whole .. 1 in clumps with gaps), from .. to; tall: its height, times
//   the painter's (the low banks flatter).
  tiers: [
    { count: 8, distance: [850, 1200], base: [3, 11], width: [40, 70], paint: { width: [260, 160], scale: [1.1, 0.5], k: 2, broken: [0, 0.35], tall: 0.5 } },
    { count: 32, distance: [600, 1000], base: [9, 26], width: [12, 26], paint: { width: [160, 110], scale: [0.8, 0.4], k: 2, broken: [0.15, 0.6], tall: 1 } },
    // and broken clouds high up round the sun, above the window's frame: the rays come down from their gaps
    { count: 32, distance: [500, 800], base: [30, 62], width: [18, 34], paint: { width: [140, 90], scale: [1.1, 0.5], k: 2.5, broken: [0.5, 1], tall: 0.8 } },
    // The band in front (the user, 2026-12-06: "when looking from the window the clouds in front of
    // the house should be bit more abundant to showcase the god rays... god rays based on the
    // gaps"): broken cumulus round the sun's height early and late, in clumps with clear gaps
    // between them, only across the window's side of the sky (arc: degrees, right of straight
    // out; they fade out over `fade` degrees at its ends and come back in at the other, as they
    // drift). full: the slider shows more of them (its share to this power).
    // gap: the gaps between a cloud's clumps, of its width (wide: the rays come through them).
    { count: 16, distance: [550, 950], base: [4, 14], width: [6, 12], arc: [-62, 52], fade: 10, full: 0.5, paint: { width: [170, 120], scale: [1.0, 0.6], k: 2.5, broken: [0.8, 1], tall: 1.1, gap: [0.12, 0.25] } },
  ],
  // The big heaped cumulus by the sun (refs: the sun behind a towering cloud, its rim lit): its
  // body dark grey, its rim bright, the sun at its upper shoulder (`up`: the sun this share of its
  // height above its base; `side`: degrees its middle is left of the sun). It keeps by the sun
  // through the day (no drift). distance: m; width: degrees.
  // grey: its thick body's brightness, rim: its thin edges' (the sun right behind it).
  hero: { distance: 720, width: 30, up: 0.78, side: -5, grey: 0.5, rim: 1.3, paint: { width: 230, scale: 1.2, k: 2.5, broken: 0.12, tall: 1.6 } },
  speed: [3, 14], // m/s: the drift in a calm .. a full push
  follow: 3, // s: how quickly the drift takes up a change in the wind
  fade: 1.5, // s: a card fading in or out as the slider changes
  thick: [0.58, 0.72], // brightness (linear) that is thick grey (covers) .. lit white (does not)
  coverFollow: 1.2, // s: how quickly the sun's dimming follows the cover
  // Cooler, bluer greys than the dome's lilac (the user: the clouds "looks like it's raining").
  colours: { shade: '#c4d2ec', pool: '#a9b9d8', body: '#eef4ff' },
  // Seen toward the sun (the angle from it: full at near, none past far, degrees): the thick body
  // times grey, the thin edges brighter by rim.
  back: { near: 12, far: 45, grey: 0.55, rim: 0.9 },
  // The clouds overhead (shadows only): how many, m wide, m high (a fair-weather cumulus's base),
  // the m-wide square they repeat in, and how much a thick middle covers the sun.
  overhead: { count: 28, width: [300, 650], height: [700, 1000], tile: 3000, thick: 0.85 },
  // The sun itself, now that it sinks into the window view early and late (timeOfDay.js): a white
  // disc (the real one is half a degree; drawn larger, as painters do) in a soft glow, behind the
  // cards (a cloud in front hides it), seen in the river's mirror too. distance: m; disc, glow:
  // degrees (radius); core, halo: its brightness and the glow's, times the sky's.
  sun: { distance: 1200, disc: 1.3, glow: 10, core: 40, halo: 3 },
};

const SUN_DISC = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv * 2.0 - 1.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 colour;
    uniform vec3 shape; // disc radius (of the glow's), core, halo
    varying vec2 vUv;
    void main() {
      float r = length(vUv);
      if (r > 1.0) discard;
      float d = 1.0 - smoothstep(shape.x * 0.8, shape.x, r);
      float g = exp(-r * r * 9.0) * (1.0 - r * r) + 0.35 * exp(-r * 24.0);
      gl_FragColor = vec4(colour * (d * shape.y + g * shape.z), 1.0);
    }`,
};

/** A cumulus seen from below as a footprint: lumpy, soft at the edge. Returns { texture, alpha {w, h, data} }. */
function paintFootprint(r) {
  const N = 96;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  const lumps = 4 + Math.floor(r() * 4);
  for (let i = 0; i < lumps; i++) {
    const a = r() * Math.PI * 2;
    const d = i === 0 ? 0 : (0.12 + r() * 0.18) * N;
    const x = N / 2 + Math.cos(a) * d;
    const y = N / 2 + Math.sin(a) * d;
    const rad = (i === 0 ? 0.3 : 0.14 + r() * 0.12) * N;
    const k = g.createRadialGradient(x, y, 0, x, y, rad);
    k.addColorStop(0, 'rgba(255,255,255,1)');
    k.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    k.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = k;
    g.fillRect(0, 0, N, N);
  }
  const img = g.getImageData(0, 0, N, N).data;
  const data = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) data[i] = img[i * 4 + 3] / 255;
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.NoColorSpace;
  return { texture, alpha: { w: N, h: N, data } };
}

// Each card's material: the painted card, lit from behind by how close it is to the sun.
const BACKLIT = {
  head: /* glsl */ `
    uniform sampler2D tThick;
    uniform float back;
    uniform vec2 backLight; // grey, rim`,
  body: /* glsl */ `
    float thick = smoothstep(0.35, 0.95, texture2D(tThick, vMapUv).a);
    diffuseColor.rgb *= mix(1.0, backLight.x, back * thick) * (1.0 + back * backLight.y * (1.0 - thick));`,
};

/**
 * The cloud cards for the sky (OUTSIDE_THEME.sky's colours and pattern `style`), each drawn at
 * `colour` (the dome's keyed brightness). Returns { group, cards, overhead (the clouds above the
 * house, shadows only: each { texture, x, z, w, y, shown }), setCover(c), update(t, dt,
 * { wind, camera, toSun }), cover() (0 clear .. 1 behind a thick cloud, eased in update), dispose }.
 */
export function createCloudLayers({ seed, style, colour, sun = null }) {
  const L = CLOUD_LAYERS;
  const r = rng(seed);
  const group = new THREE.Group();
  group.name = 'clouds';
  const geometry = new THREE.PlaneGeometry(1, 1);
  const colours = { ...style.colours, ...L.colours };
  const f = new THREE.Vector3();
  const local = new THREE.Vector3();
  const toSun = sun ?? new THREE.Vector3(0, 1, 0); // unit; follows the sun (timeOfDay.js)
  const aim = new THREE.Object3D();
  const cards = [];
  for (const T of L.tiers) {
    const bits = Math.log2(T.count);
    for (let i = 0; i < T.count; i++) {
      const near = r(); // 0 far .. 1 near
      const distance = THREE.MathUtils.lerp(T.distance[1], T.distance[0], near);
      const seedOf = Math.floor(r() * 1e6);
      const width = T.paint.width[0] + r() * T.paint.width[1];
      const scale = T.paint.scale[0] + r() * T.paint.scale[1];
      const across = THREE.MathUtils.degToRad(T.width[0] + r() * (T.width[1] - T.width[0]));
      const base = THREE.MathUtils.degToRad(T.base[0] + (T.base[1] - T.base[0]) * (0.3 * r() + 0.7 * near));
      const arc = T.arc ? T.arc.map(THREE.MathUtils.degToRad) : [0, Math.PI * 2];
      const azimuth = arc[0] + ((i + r() * 0.7) / T.count) * (arc[1] - arc[0]);
      const broken = THREE.MathUtils.lerp(T.paint.broken[0], T.paint.broken[1], r());
      // The light on the card: the sun's way across it (where it starts; the drift is slow), mostly from above.
      aim.position.set(Math.sin(azimuth) * distance, Math.tan(base) * distance, -Math.cos(azimuth) * distance);
      aim.lookAt(0, 0, 0);
      const lx = toSun.dot(local.set(1, 0, 0).applyQuaternion(aim.quaternion));
      const ly = Math.max(toSun.dot(local.set(0, 1, 0).applyQuaternion(aim.quaternion)), 0.6);
      const ll = Math.hypot(lx, ly);
      const painted = paintCumulusCard(seedOf, colours, { width, scale, k: T.paint.k, light: [lx / ll, -ly / ll], broken, tall: T.paint.tall, gap: T.paint.gap });
      const back = { value: 0 };
      const material = new THREE.MeshBasicMaterial({ map: painted.texture, color: colour, transparent: true, depthWrite: false, fog: false, opacity: 0 });
      material.onBeforeCompile = (sh) => {
        sh.uniforms.tThick = { value: painted.thick };
        sh.uniforms.back = back;
        sh.uniforms.backLight = { value: new THREE.Vector2(L.back.grey, L.back.rim) };
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${BACKLIT.head}`).replace('#include <map_fragment>', `#include <map_fragment>\n${BACKLIT.body}`);
      };
      material.customProgramCacheKey = () => 'cloud card';
      const mesh = new THREE.Mesh(geometry, material);
      const w = 2 * distance * Math.tan(across / 2);
      const h = w * painted.aspect;
      mesh.scale.set(w, h, 1);
      mesh.layers.set(NO_INK_LAYER);
      mesh.layers.enable(MIRROR_LAYER);
      mesh.layers.enable(CLOUD_LAYER);
      group.add(mesh);
      // Spread round the sky, and shown in an order that keeps the ones showing spread out too (the
      // bits of i reversed: 0, 8, 4, 12, 2, ...), as a share of the tier.
      const rank = (parseInt(i.toString(2).padStart(bits, '0').split('').reverse().join(''), 2) + r() * 0.5) / T.count;
      cards.push({ mesh, material, painted, distance, w, h, base, azimuth, rank, back, shown: 0, want: 0, arc: T.arc ? arc : null, fade: THREE.MathUtils.degToRad(T.fade ?? 0), full: T.full ?? 1, edge: 1 });
    }
  }
  // The big cumulus by the sun.
  const hero = (() => {
    const Hc = L.hero;
    const P = Hc.paint;
    const az = Math.atan2(toSun.x, -toSun.z);
    aim.position.set(Math.sin(az) * Hc.distance, toSun.y * Hc.distance, -Math.cos(az) * Hc.distance);
    aim.lookAt(0, 0, 0);
    const lx = toSun.dot(local.set(1, 0, 0).applyQuaternion(aim.quaternion));
    const ly = Math.max(toSun.dot(local.set(0, 1, 0).applyQuaternion(aim.quaternion)), 0.6);
    const ll = Math.hypot(lx, ly);
    const painted = paintCumulusCard(Math.floor(r() * 1e6), colours, { width: P.width, scale: P.scale, k: P.k, light: [lx / ll, -ly / ll], broken: P.broken, tall: P.tall });
    const back = { value: 0 };
    const material = cards[0].material.clone();
    material.map = painted.texture;
    material.onBeforeCompile = (sh) => {
      sh.uniforms.tThick = { value: painted.thick };
      sh.uniforms.back = back;
      sh.uniforms.backLight = { value: new THREE.Vector2(Hc.grey, Hc.rim) };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${BACKLIT.head}`).replace('#include <map_fragment>', `#include <map_fragment>\n${BACKLIT.body}`);
    };
    material.customProgramCacheKey = () => 'cloud card';
    const mesh = new THREE.Mesh(geometry, material);
    const w = 2 * Hc.distance * Math.tan(THREE.MathUtils.degToRad(Hc.width) / 2);
    const h = w * painted.aspect;
    mesh.scale.set(w, h, 1);
    mesh.layers.set(NO_INK_LAYER);
    mesh.layers.enable(MIRROR_LAYER);
    mesh.layers.enable(CLOUD_LAYER);
    group.add(mesh);
    const c = { mesh, material, painted, distance: Hc.distance, w, h, base: 0, azimuth: az, rank: -1, back, shown: 0, want: 0, arc: null, fade: 0, full: 0.3, edge: 1, hero: true };
    cards.push(c);
    return c;
  })();
  /** The big cumulus at the sun: the sun at its upper shoulder. */
  const placeHero = () => {
    const Hc = L.hero;
    hero.azimuth = Math.atan2(toSun.x, -toSun.z) + THREE.MathUtils.degToRad(Hc.side);
    const sunY = (toSun.y / Math.max(Math.hypot(toSun.x, toSun.z), 1e-3)) * hero.distance;
    hero.base = Math.atan2(sunY - Hc.up * hero.h * hero.painted.base, hero.distance);
  };
  placeHero();
  // The clouds overhead: scattered over a square that repeats, its middle above the house along the
  // sunlight (so their shadows always fall round the house), shown in an order as the cards.
  const O = L.overhead;
  const looks = [0, 1, 2, 3].map(() => paintFootprint(r));
  const overhead = [];
  for (let i = 0; i < O.count; i++) {
    const w = THREE.MathUtils.lerp(O.width[0], O.width[1], r());
    overhead.push({ ...looks[i % looks.length], u: r() * O.tile, v: r() * O.tile, x: 0, z: 0, w, d: w * (0.7 + r() * 0.5), y: THREE.MathUtils.lerp(O.height[0], O.height[1], r()), rank: (i + r() * 0.5) / O.count, shown: 0, want: 0 });
  }
  const drift = new THREE.Vector2(); // m the overhead clouds have moved, x z
  const local2 = new THREE.Vector2();
  const wrap = (a, mid) => mid + THREE.MathUtils.euclideanModulo(a - mid + O.tile / 2, O.tile) - O.tile / 2;
  /** The overhead clouds in place over the house along `sunWay`. */
  const placeOverhead = (sunWay) => {
    const lift = 1 / Math.max(sunWay.y, 0.15);
    for (const o of overhead) {
      o.x = wrap(o.u + drift.x, sunWay.x * o.y * lift);
      o.z = wrap(o.v + drift.y, sunWay.z * o.y * lift);
    }
  };
  /** How much the overhead clouds cover the sun seen from the house (0..1). */
  const overheadCover = (sunWay) => {
    if (sunWay.y <= 0.05) return 0;
    let most = 0;
    for (const o of overhead) {
      if (o.shown <= 0) continue;
      const t = o.y / sunWay.y;
      const u = (sunWay.x * t - o.x) / o.w + 0.5;
      const v = (sunWay.z * t - o.z) / o.d + 0.5;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const A = o.alpha;
      most = Math.max(most, A.data[Math.min(A.h - 1, Math.floor(v * A.h)) * A.w + Math.min(A.w - 1, Math.floor(u * A.w))] * O.thick * o.shown);
    }
    return most;
  };
  placeOverhead(toSun);

  // The sun's disc and glow (added on, after the sky dome and before the cards).
  const S = L.sun;
  const sunColour = new THREE.Color(1, 1, 1);
  const sunMaterial = new THREE.ShaderMaterial({
    ...SUN_DISC,
    uniforms: { colour: { value: sunColour }, shape: { value: new THREE.Vector3(S.disc / S.glow, S.core, S.halo) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const sunDisc = new THREE.Mesh(geometry, sunMaterial);
  sunDisc.name = 'sun';
  sunDisc.scale.setScalar(2 * S.distance * Math.tan(THREE.MathUtils.degToRad(S.glow)));
  sunDisc.renderOrder = -0.95;
  sunDisc.frustumCulled = false;
  sunDisc.layers.set(NO_INK_LAYER);
  sunDisc.layers.enable(MIRROR_LAYER);
  group.add(sunDisc);
  const placeSun = () => {
    sunDisc.position.copy(toSun).multiplyScalar(S.distance);
    sunDisc.lookAt(0, 0, 0);
    sunDisc.visible = toSun.y > -0.02;
  };
  placeSun();

  const cosNear = Math.cos(THREE.MathUtils.degToRad(L.back.near));
  const cosFar = Math.cos(THREE.MathUtils.degToRad(L.back.far));
  /** How close the card is to the sun, seen from the house (0 far .. 1 near): its light from behind. */
  const backOf = (c) => THREE.MathUtils.smoothstep(f.copy(c.mesh.position).normalize().dot(toSun), cosFar, cosNear);
  const count = cards.length;
  // The slider shows the cards in a fixed order (by rank), so more clouds adds to the same sky.
  const order = [...cards].sort((a, b) => a.rank - b.rank);
  // Drawn far to near, in a fixed order (after the sky, before everything else): left to three.js,
  // overlapping cards swap as the view turns (its sort is by depth along the view), a flicker.
  [...cards].sort((a, b) => b.distance - a.distance).forEach((c, i) => (c.mesh.renderOrder = -0.9 + i * 1e-3));
  let speed = 0;
  let cover = 0;
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const place = (c) => {
    // The flat base at its height on the circle of its distance (azimuth 0: ahead, toward -z; it
    // grows to the right), the card's centre above it; facing the house.
    c.mesh.position.set(Math.sin(c.azimuth) * c.distance, Math.tan(c.base) * c.distance + c.h * (c.painted.base - 0.5), -Math.cos(c.azimuth) * c.distance);
    c.mesh.lookAt(0, 0, 0); // tipped back as it is higher, so the ones overhead face the house too
  };
  for (const c of cards) place(c);
  /** A card in an arc (the band in front): kept in it (round to its other end), faded at its ends. */
  const arcEdge = (c) => {
    if (!c.arc) return;
    const [a0, a1] = c.arc;
    c.azimuth = a0 + THREE.MathUtils.euclideanModulo(c.azimuth - a0, a1 - a0);
    c.edge = THREE.MathUtils.smoothstep(Math.min(c.azimuth - a0, a1 - c.azimuth), 0, c.fade);
  };

  /** How much of the card `c` covers the direction `dir` from the house (0..1: coverage times thickness). */
  const coverOf = (c, dir) => {
    if (c.shown <= 0) return 0;
    // Where the line from the house along dir meets the card's plane.
    const m = c.mesh;
    const n = local.set(0, 0, 1).applyQuaternion(m.quaternion); // the card's normal (toward the house)
    const denom = dir.dot(n);
    if (denom > -1e-4) return 0;
    const t = m.position.dot(n) / denom;
    if (t <= 0) return 0;
    const hit = f.copy(dir).multiplyScalar(t).sub(m.position);
    const right = side.set(1, 0, 0).applyQuaternion(m.quaternion);
    const u = hit.dot(right) / c.w + 0.5;
    const v = 0.5 - hit.dot(up.set(0, 1, 0).applyQuaternion(m.quaternion)) / c.h;
    if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
    const A = c.painted.alpha;
    const i = (Math.min(A.h - 1, Math.floor(v * A.h)) * A.w + Math.min(A.w - 1, Math.floor(u * A.w))) * 2;
    const thick = 1 - THREE.MathUtils.smoothstep(A.data[i + 1], L.thick[0], L.thick[1]);
    return A.data[i] * thick * c.shown * c.edge;
  };

  return {
    group,
    cards,
    overhead,
    /** The Clouds slider: 0 a clear sky .. 1 all the cards. */
    setCover(k) {
      const n = THREE.MathUtils.clamp(k, 0, 1) * count;
      order.forEach((c, i) => (c.want = THREE.MathUtils.clamp(n - i, 0, 1)));
      // the band in front and the big cumulus show more (their own share, to their power)
      for (const T of [...new Set(cards.filter((c) => c.full < 1).map((c) => c.full))]) {
        const set = order.filter((c) => c.full === T);
        const m = Math.pow(THREE.MathUtils.clamp(k, 0, 1), T) * set.length;
        set.forEach((c, i) => (c.want = k > 0 ? THREE.MathUtils.clamp(m - i, 0, 1) : 0));
      }
      const m = THREE.MathUtils.clamp(k, 0, 1) * O.count;
      overhead.forEach((o, i) => (o.want = THREE.MathUtils.clamp(m - i, 0, 1)));
    },
    /** The share of the sky's clouds now showing (0..1). */
    amount: () => cards.reduce((s, c) => s + c.shown, 0) / count,
    /** The sun's colour (the light's, times the sky's brightness: `colour`'s own), for its disc. */
    setSunColour(c) {
      sunColour.copy(c).multiply(colour);
    },
    update(t, dt, { wind = null, camera = null, toSun = null } = {}) {
      placeSun();
      if (!(dt > 0)) {
        placeHero();
        for (const c of cards) {
          c.shown = c.want;
          arcEdge(c);
          place(c);
          c.material.opacity = c.shown * c.edge;
          c.mesh.visible = c.shown * c.edge > 0.002;
          c.back.value = backOf(c);
        }
        for (const o of overhead) o.shown = o.want;
        if (toSun) {
          placeOverhead(toSun);
          cover = Math.max(overheadCover(toSun), ...cards.map((c) => coverOf(c, toSun)));
        }
        return;
      }
      dt = Math.min(dt, 0.1);
      // The way across the view the wind blows: + turns the cards clockwise seen from above.
      let along = 1;
      if (wind && camera) {
        camera.getWorldDirection(f);
        const way = wind.way();
        if (way) along = Math.sign(-f.z * way.x + f.x * way.y) || 1; // the wind's part along the view's right
      }
      const push = wind ? THREE.MathUtils.clamp(wind.strengthAt(wind.window.x, wind.window.z), 0, 1) : 0;
      const target = THREE.MathUtils.lerp(L.speed[0], L.speed[1], push) * along;
      speed += (target - speed) * (1 - Math.exp(-dt / L.follow));
      for (const c of cards) {
        c.shown += THREE.MathUtils.clamp(c.want - c.shown, -dt / L.fade, dt / L.fade);
        if (c.hero) placeHero();
        else c.azimuth += (speed * dt) / c.distance;
        arcEdge(c);
        c.material.opacity = c.shown * c.edge;
        c.mesh.visible = c.shown * c.edge > 0.002;
        place(c);
        c.back.value = backOf(c);
      }
      // The clouds overhead go the wind's own way (world x z), at the same speed.
      const way = wind?.way();
      const wl = way ? Math.hypot(way.x, way.y) : 0;
      if (wl > 1e-6) drift.addScaledVector(local2.set(way.x, way.y), (Math.abs(speed) * dt) / wl);
      else drift.x += Math.abs(speed) * dt;
      for (const o of overhead) o.shown += THREE.MathUtils.clamp(o.want - o.shown, -dt / L.fade, dt / L.fade);
      if (toSun) {
        placeOverhead(toSun);
        const now = Math.max(overheadCover(toSun), ...cards.map((c) => coverOf(c, toSun)));
        cover += (now - cover) * (1 - Math.exp(-dt / L.coverFollow));
      }
    },
    /** The cover over the sun (0 clear .. 1 behind a thick cloud), eased. */
    cover: () => cover,
    dispose() {
      geometry.dispose();
      sunMaterial.dispose();
      for (const c of cards) {
        c.material.dispose();
        c.painted.texture.dispose();
        c.painted.thick.dispose();
      }
      for (const o of looks) o.texture.dispose();
    },
  };
}
