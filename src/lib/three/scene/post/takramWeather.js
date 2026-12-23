// The weather map for takram's clouds (post/takramClouds.js): takram's own map (public/takram/
// local_weather.png: its natural, ragged clouds at many sizes, one cloud layer per channel), copied,
// with two changes round the house (the user, 2026-12-06: the first takram test "was so much
// better" than clouds drawn as round blobs; "go" on keeping takram's map and changing only this):
// - A clear strip along the line from the house to the sun, through each low layer it crosses:
//   the sun stays in sight from the window and the room keeps its sunlight (its own beams).
// - The clouds thinner in the sky round the sun's way, for gaps (crepuscular rays come through the
//   gaps of broken cumulus toward a low sun): OFF, at 0.8 the clouds there went pale and lost
//   their dark grey bodies; takram's map has gaps enough.
// Placed as takram places its map (its own repeat, no offset), so away from the house the sky is
// takram's. Drawn again when the sun moves (the hour). Also: how much the clouds cover the sun
// from the house (the scene's sun dims by it, index.js). Every number is a design choice.

import * as THREE from 'three';
import { valueNoise } from '../../../utils/noise.js';

export const TAKRAM_WEATHER = {
  repeat: 100, // takram's own (one copy of the map per 1/100 of a cube face, about 100 km)
  channels: [0, 1], // the layers (r, g) that get the strip and the thinning; b is the high thin veil
  // the clear strip: m across, m of soft edge, m beyond the layer on both ends
  // ragged: its half width wanders between these shares of itself, over `wander` m, so the cloud
  // beside the sun ends like a cloud, not along a ruler (the least still leaves the sun clear)
  strip: { width: 500, soft: 300, margin: 400, ragged: [0.6, 1.9], wander: 420 },
  // thinner round the sun's way: the weather times `by` (1: off), within `spread` degrees (soft
  // `soft`), m out
  thin: { by: 1, spread: 35, soft: 15, out: [600, 15000] },
};

const BASE = import.meta.env?.BASE_URL ?? '/';

/** takram's cube-sphere uv of an earth point (clouds.glsl getCubeSphereUv). */
function cubeSphereUv(p, out = new THREE.Vector2()) {
  const n = p.clone().normalize();
  const f = new THREE.Vector3(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z));
  const c = n.clone().divideScalar(Math.max(f.x, f.y, f.z));
  let m;
  if (f.y > f.x && f.y > f.z) m = c.y > 0 ? [-n.x, n.z] : [n.x, n.z];
  else if (f.x > f.y && f.x > f.z) m = c.x > 0 ? [n.y, n.z] : [-n.y, n.z];
  else m = c.z > 0 ? [n.x, n.y] : [n.x, -n.y];
  const m2 = [m[0] * m[0], m[1] * m[1]];
  const q = -2 * m2[0] + 2 * m2[1] - 3;
  const q2 = q * q;
  const ux = Math.sqrt(1.5 + m2[0] - m2[1] - 0.5 * Math.sqrt(-24 * m2[0] + q2)) * (m[0] > 0 ? 1 : -1);
  const uy = Math.sqrt(6 / (3 - ux * ux)) * m[1];
  return out.set(ux * 0.5 + 0.5, uy * 0.5 + 0.5);
}

/**
 * The weather map round the house: `enuToEcef` (the house's east-north-up frame on the globe),
 * `toSun` (world, unit; read when update() is called) and `layers` (takram's cloudLayers: altitude,
 * height, coverage filter width, density per layer). Returns { texture (null until takram's map is
 * loaded), ready (a promise of it), update() (draws it again if the sun moved), coverAt(coverage)
 * (the clouds over the sun from the house, 0..1), dispose() }.
 */
export function createTakramWeather(enuToEcef, toSun, layers) {
  const W = TAKRAM_WEATHER;
  const R = W.repeat;
  // The uv's change per metre east and north at the house (the map is near enough flat here).
  const at = (e, n) => cubeSphereUv(new THREE.Vector3(e, n, 0).applyMatrix4(enuToEcef));
  const uv0 = at(0, 0);
  const d = 1000;
  const ue = at(d, 0).sub(uv0).divideScalar(d);
  const un = at(0, d).sub(uv0).divideScalar(d);
  // the house in the map (0..1 across one copy)
  const s0 = THREE.MathUtils.euclideanModulo(uv0.x * R, 1);
  const t0 = THREE.MathUtils.euclideanModulo(uv0.y * R, 1);
  const det = (ue.x * un.y - un.x * ue.y) * R;
  // map coordinates (0..1) to metres east and north of the house (the nearest copy)
  const wrap = (x) => x - Math.round(x);
  const toMetres = (s, t, out) => {
    const du = wrap(s - s0);
    const dv = wrap(t - t0);
    out[0] = (du * un.y - dv * un.x) / det;
    out[1] = (dv * ue.x - du * ue.y) / det;
    return out;
  };
  // ... and metres to map coordinates
  const toMap = (e, n) => [s0 + (ue.x * e + un.x * n) * R, t0 + (ue.y * e + un.y * n) * R];

  let N = 0;
  let base = null; // takram's map, rows from v = 0 up
  let data = null;
  let texture = null;
  let metresOf = null; // per texel: m east, m north of the house
  const drawnFor = new THREE.Vector3(0, -2, 0);
  const smooth = THREE.MathUtils.smoothstep;
  const draw = () => {
    if (!base) return;
    data.set(base);
    const h = Math.hypot(toSun.x, toSun.z) || 1;
    const se = toSun.x / h; // the sun's way: east, north (unit)
    const sn = -toSun.z / h;
    const tanEl = Math.max(toSun.y / h, 0.03);
    const S = W.strip;
    const T = W.thin;
    const spread = THREE.MathUtils.degToRad(T.spread);
    const soft = THREE.MathUtils.degToRad(T.soft);
    // where the sun's line crosses each layer (m along the sun's way)
    const spans = W.channels.map((c) => [
      layers[c].altitude / tanEl - S.margin,
      (layers[c].altitude + layers[c].height) / tanEl + S.margin,
    ]);
    for (let i = 0; i < N * N; i++) {
      const e = metresOf[i * 2];
      const n = metresOf[i * 2 + 1];
      const along = e * se + n * sn;
      if (along < 0) continue;
      const across = e * sn - n * se;
      const dist = Math.hypot(e, n);
      // thinner round the sun's way
      const ang = Math.abs(Math.atan2(across, along));
      const near =
        (1 - smooth(ang, spread, spread + soft)) *
        smooth(dist, T.out[0] * 0.5, T.out[0]) *
        (1 - smooth(dist, T.out[1], T.out[1] * 1.3));
      const thin = 1 - (1 - T.by) * near;
      const half =
        S.width * 0.5 * THREE.MathUtils.lerp(...S.ragged, valueNoise(along / S.wander, across > 0 ? 0 : 7, 3));
      const inAcross = 1 - smooth(Math.abs(across), half, half + S.soft);
      for (let k = 0; k < W.channels.length; k++) {
        const [a, b] = spans[k];
        const inAlong = smooth(along, a - S.soft, a) * (1 - smooth(along, b, b + S.soft));
        const j = i * 4 + W.channels[k];
        data[j] = Math.round(data[j] * thin * (1 - inAlong * inAcross));
      }
    }
    texture.needsUpdate = true;
    drawnFor.copy(toSun);
  };

  const ready = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      N = img.width;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = N;
      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, N, N).data;
      // takram loads it as an image (flipped on upload): the top row is v = 1
      base = new Uint8Array(N * N * 4);
      for (let y = 0; y < N; y++) base.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4);
      data = base.slice();
      metresOf = new Float32Array(N * N * 2);
      const m = [0, 0];
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          toMetres((x + 0.5) / N, (y + 0.5) / N, m);
          metresOf[(y * N + x) * 2] = m[0];
          metresOf[(y * N + x) * 2 + 1] = m[1];
        }
      texture = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = true;
      texture.colorSpace = THREE.NoColorSpace;
      texture.name = 'takram weather (a clear strip to the sun)';
      draw();
      resolve(texture);
    };
    img.onerror = () => resolve(null);
    img.src = `${BASE}takram/local_weather.png`;
  });

  /** A layer's density at height fraction f for weather w (clouds.glsl sampleWeather). */
  const density = (w, f, coverage, width) => {
    const x = THREE.MathUtils.clamp(Math.pow(Math.max(f, 1e-4), 0.35) * 2 - 1, -1, 1);
    const factor = 1 - coverage * (1 - x * x);
    return THREE.MathUtils.clamp((w + (1 - w) * width - factor) / width, 0, 1);
  };

  return {
    get texture() {
      return texture;
    },
    ready,
    /** Draws it again if the sun moved (more than about half a degree). */
    update() {
      if (texture && toSun.dot(drawnFor) < 0.99996) draw();
    },
    /** How much the low layers cover the sun seen from the house (0..1), at takram's coverage. */
    coverAt(coverage) {
      if (!base || toSun.y <= 0.02) return 0;
      let od = 0;
      const step = 50;
      for (const c of W.channels) {
        const L = layers[c];
        for (let a = L.altitude + step / 2; a < L.altitude + L.height; a += step) {
          const t = a / toSun.y;
          const [s, tt] = toMap(toSun.x * t, -toSun.z * t);
          const x = Math.floor(THREE.MathUtils.euclideanModulo(s, 1) * N);
          const y = Math.floor(THREE.MathUtils.euclideanModulo(tt, 1) * N);
          const w = data[(y * N + x) * 4 + c] / 255;
          od +=
            density(w, (a - L.altitude) / L.height, coverage, L.coverageFilterWidth) *
            L.densityScale *
            (step / toSun.y) *
            0.02;
        }
      }
      return 1 - Math.exp(-od);
    },
    dispose() {
      texture?.dispose();
    },
  };
}
