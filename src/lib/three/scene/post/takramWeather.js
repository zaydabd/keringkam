// The weather map for takram's clouds (post/takramClouds.js): takram's own map (public/takram/
// local_weather.png: its natural, ragged clouds at many sizes, one cloud layer per channel), copied,
// with one change round the house (the user, 2026-12-06: the first takram test "was so much
// better" than clouds drawn as round blobs; "go" on keeping takram's map and changing only this):
// a clear strip along the line from the house to the sun, through each low layer it crosses:
// the sun stays in sight from the window and the room keeps its sunlight (its own beams).
// Placed as takram places its map (its own repeat), so away from the house the sky is takram's. When
// the clouds drift (takramClouds.js drift) the map slides over the house and the strip is drawn again in it,
// so it stays on the sun. Drawn again too when the sun moves (the hour). Also: how much the clouds cover the sun
// from the house (the scene's sun dims by it, index.js). Every number is a design choice.

import * as THREE from 'three';

export const TAKRAM_WEATHER = {
  repeat: 100, // takram's own (one copy of the map per 1/100 of a cube face, about 100 km)
  channels: [0, 1], // the layers (r, g) that get the strip; b is the high thin veil
  // the clear strip: m across, m of soft edge, m beyond the layer on both ends
  strip: { width: 500, soft: 300, margin: 400 },
  redraw: 20, // m the clouds drift before the strip is drawn again: far less than its soft edge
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
 * loaded), ready (a promise of it), slide(east, north) (m the clouds have drifted), offset (the same as
 * takram's map offset), update() (draws the strip again if the sun or the clouds moved), coverAt(coverage)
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
  const offset = new THREE.Vector2(); // the map's, for how far the clouds have drifted
  // metres east and north of the house to map coordinates, and back
  const toMap = (e, n) => [s0 + offset.x + (ue.x * e + un.x * n) * R, t0 + offset.y + (ue.y * e + un.y * n) * R];
  const toMetres = (s, t) => {
    const du = s - s0 - offset.x;
    const dv = t - t0 - offset.y;
    return [(du * un.y - dv * un.x) / det, (dv * ue.x - du * ue.y) / det];
  };

  let N = 0;
  let base = null; // takram's map, rows from v = 0 up
  let data = null;
  let texture = null;
  let stripped = []; // the texels the strip changed
  const drawnFor = new THREE.Vector3(0, -2, 0);
  const slid = new THREE.Vector2(); // m the clouds have drifted: east, north
  const drawnAt = new THREE.Vector2();
  const smooth = THREE.MathUtils.smoothstep;
  const draw = () => {
    if (!base) return;
    for (const j of stripped) data[j] = base[j];
    stripped = [];
    const h = Math.hypot(toSun.x, toSun.z) || 1;
    const se = toSun.x / h; // the sun's way: east, north (unit)
    const sn = -toSun.z / h;
    const tanEl = Math.max(toSun.y / h, 0.03);
    const S = W.strip;
    // where the sun's line crosses each layer (m along the sun's way)
    const spans = W.channels.map((c) => [
      layers[c].altitude / tanEl - S.margin,
      (layers[c].altitude + layers[c].height) / tanEl + S.margin,
    ]);
    const half = S.width * 0.5 + S.soft;
    W.channels.forEach((c, k) => {
      const [a, b] = spans[k];
      // the part of the map the strip lies in
      const from = Math.max(a - S.soft, 0);
      const corners = [from, b + S.soft].flatMap((along) =>
        [-half, half].map((across) => toMap(along * se + across * sn, along * sn - across * se)),
      );
      const range = (i) => {
        const v = corners.map((p) => p[i] * N);
        return [Math.floor(Math.min(...v)) - 1, Math.ceil(Math.max(...v)) + 1];
      };
      const [x0, x1] = range(0);
      const [y0, y1] = range(1);
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const [e, n] = toMetres((x + 0.5) / N, (y + 0.5) / N);
          const along = e * se + n * sn;
          if (along < 0) continue;
          const across = e * sn - n * se;
          const inAcross = 1 - smooth(Math.abs(across), S.width * 0.5, half);
          const inAlong = smooth(along, a - S.soft, a) * (1 - smooth(along, b, b + S.soft));
          if (!(inAlong * inAcross)) continue;
          const j = (THREE.MathUtils.euclideanModulo(y, N) * N + THREE.MathUtils.euclideanModulo(x, N)) * 4 + c;
          data[j] = Math.round(base[j] * (1 - inAlong * inAcross));
          stripped.push(j);
        }
    });
    texture.needsUpdate = true;
    drawnFor.copy(toSun);
    drawnAt.copy(slid);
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
    offset,
    /** The clouds have drifted this many metres east and north. */
    slide(east, north) {
      slid.set(east, north);
      offset.set(-(ue.x * east + un.x * north) * R, -(ue.y * east + un.y * north) * R);
    },
    /** Draws the strip again if the sun moved (more than about half a degree) or the clouds did. */
    update() {
      if (texture && (toSun.dot(drawnFor) < 0.99996 || slid.distanceTo(drawnAt) > W.redraw)) draw();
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
