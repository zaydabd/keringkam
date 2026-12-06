// The weather map for takram's clouds (post/takramClouds.js), drawn here round the house instead of
// takram's own (the user, 2026-12-06: "okay go" on making the rays show): takram's clouds are where
// its weather map says, read over the globe (a cube-sphere's uv, repeated). This draws one tile of
// it in metres round the house, so the clouds can be placed by design:
// - Broken heaped cumulus: separate clumps with clear sky between them (crepuscular rays come
//   through the gaps of broken cumulus toward a low sun: Met Office; Atmospheric Optics), more of
//   them in the window's part of the sky, round the sun's way.
// - A clear lane along the line from the house to the sun through the cloud layer: the sun stays
//   in sight and the room keeps its sunlight (its own beams).
// - A big cumulus either side of that lane: the sun in the gap between them, so the rays come off
//   their rims and their shadows lie either side of the sunlit air.
// Drawn again when the sun moves (the hour). Also: how much the clouds cover the sun from the
// house (the scene's sun dims by it, index.js). Every number is a design choice.

import * as THREE from 'three';
import { rng } from '../paint/core.js';

export const TAKRAM_WEATHER = {
  size: 512, // px a side
  tile: 16000, // m a side (it repeats)
  layer: { altitude: 800, height: 700 }, // m: the heaped layer (red channel); fair-weather cumulus are wider than tall
  // the scattered clumps: how many, their discs' radius (m), discs in a clump, the least m between
  // two clumps' middles (clear sky between them)
  clumps: { count: 30, radius: [350, 800], discs: [3, 6], gap: 2600 },
  // more clumps in the window's sky: degrees either side of the sun's way, m out, how many
  front: { spread: 50, out: [2500, 12000], count: 10 },
  lane: { width: 260, out: [1200, 6000] }, // m: the clear lane to the sun
  // the big cumulus either side of the lane (the sun in the gap between them): m; its middle, times
  // the lane's middle distance
  heroes: [
    { radius: 900, discs: 6, side: 1, out: 1.05 },
    { radius: 650, discs: 5, side: -1, out: 0.9 },
  ],
};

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
 * The weather map round the house: `enuToEcef` (the house's east-north-up frame on the globe) and
 * `toSun` (world, unit; read when update() is called). Returns { texture, repeat (Vector2),
 * offset (Vector2), update() (draws it again if the sun moved), coverAt(coverage) (the clouds over
 * the sun from the house, 0..1) }.
 */
export function createTakramWeather(enuToEcef, toSun, seed = 11) {
  const W = TAKRAM_WEATHER;
  const N = W.size;
  // The uv's change per metre east and north at the house (the map is near enough flat here).
  const at = (e, n) => cubeSphereUv(new THREE.Vector3(e, n, 0).applyMatrix4(enuToEcef));
  const uv0 = at(0, 0);
  const d = 1000;
  const ue = at(d, 0).sub(uv0).divideScalar(d);
  const un = at(0, d).sub(uv0).divideScalar(d);
  // repeat: one tile is W.tile m (along east); offset: the house at the tile's middle
  const perMetre = ue.length();
  const r = 1 / (perMetre * W.tile);
  const repeat = new THREE.Vector2(r, r);
  const offset = new THREE.Vector2(0.5 - THREE.MathUtils.euclideanModulo(uv0.x * r, 1), 0.5 - THREE.MathUtils.euclideanModulo(uv0.y * r, 1));
  // tile coordinates (0..1 across the tile, the house at 0.5) to metres east and north
  const det = ue.x * un.y - un.x * ue.y;
  const toMetres = (s, t, out) => {
    const du = (s - 0.5) / r;
    const dv = (t - 0.5) / r;
    out[0] = (du * un.y - dv * un.x) / det;
    out[1] = (dv * ue.x - du * ue.y) / det;
    return out;
  };
  // ... and back: metres to texel coordinates (fractions of the tile)
  const toTile = (e, n) => [0.5 + (ue.x * e + un.x * n) * r, 0.5 + (ue.y * e + un.y * n) * r];

  const data = new Uint8Array(N * N * 4);
  const field = new Float32Array(N * N);
  const texture = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.NoColorSpace;
  texture.name = 'takram weather (round the house)';

  /** Adds a soft disc at metres (e, n), radius rad, into the field (the most of each). */
  const metres = [0, 0];
  const disc = (e, n, rad) => {
    const [s, t] = toTile(e, n);
    const px = (rad * perMetre * r) * N * 1.2; // its radius in texels (a little over: the map is not quite square)
    const cx = s * N, cy = t * N;
    for (let y = Math.floor(cy - px); y <= Math.ceil(cy + px); y++)
      for (let x = Math.floor(cx - px); x <= Math.ceil(cx + px); x++) {
        const xi = ((x % N) + N) % N, yi = ((y % N) + N) % N;
        toMetres((x + 0.5) / N, (y + 0.5) / N, metres);
        const q = ((metres[0] - e) ** 2 + (metres[1] - n) ** 2) / (rad * rad);
        if (q >= 1) continue;
        const v = 1 - q;
        const i = yi * N + xi;
        if (v > field[i]) field[i] = v;
      }
  };
  const clump = (rand, e, n, rad, discs) => {
    disc(e, n, rad);
    for (let k = 1; k < discs; k++) {
      const a = rand() * Math.PI * 2;
      const o = rad * (0.5 + rand() * 0.5);
      disc(e + Math.cos(a) * o, n + Math.sin(a) * o, rad * (0.5 + rand() * 0.4));
    }
  };

  // Clump middles placed so far (m east, north): a new one is kept only if it is W.clumps.gap from
  // all of them (and from the lane), so the clumps stay apart.
  const placed = [];
  const free = (e, n, gap, along0, laneHalf) => {
    for (const [pe, pn] of placed) if ((pe - e) ** 2 + (pn - n) ** 2 < gap * gap) return false;
    const along = e * sunEN[0] + n * sunEN[1];
    const across = Math.abs(e * sunEN[1] - n * sunEN[0]);
    return !(along > along0 && across < laneHalf);
  };

  const drawnFor = new THREE.Vector3(0, -2, 0);
  const sunEN = [0, 1]; // the sun's way: east, north (unit)
  const draw = () => {
    const rand = rng(seed);
    field.fill(0);
    const C = W.clumps;
    const lerp = THREE.MathUtils.lerp;
    // the sun's way over the ground (world: east x, north -z)
    const h = Math.hypot(toSun.x, toSun.z) || 1;
    sunEN[0] = toSun.x / h;
    sunEN[1] = -toSun.z / h;
    const sunAz = Math.atan2(sunEN[0], sunEN[1]);
    placed.length = 0;
    // the big cumulus either side of the lane: where the sun's line crosses the layer's middle
    const tanEl = toSun.y / h;
    const mid = (W.layer.altitude + W.layer.height * 0.5) / Math.max(tanEl, 0.05);
    for (const H of W.heroes) {
      const side = [sunEN[1] * H.side, -sunEN[0] * H.side]; // right of the sun's way (side 1)
      const he = sunEN[0] * mid * H.out + side[0] * (H.radius + W.lane.width * 0.5);
      const hn = sunEN[1] * mid * H.out + side[1] * (H.radius + W.lane.width * 0.5);
      clump(rand, he, hn, H.radius, H.discs);
      placed.push([he, hn]);
    }
    const discs = () => C.discs[0] + Math.floor(rand() * (C.discs[1] - C.discs[0] + 1));
    const laneHalf = W.lane.width * 0.5 + C.radius[1];
    // more in the window's sky, round the sun's way (kept apart, and off the lane)
    const F = W.front;
    for (let i = 0, tries = 0; i < F.count && tries < F.count * 40; tries++) {
      const a = sunAz + THREE.MathUtils.degToRad((rand() * 2 - 1) * F.spread);
      const o = lerp(F.out[0], F.out[1], rand());
      const e = Math.sin(a) * o, n = Math.cos(a) * o;
      if (!free(e, n, C.gap, 0, laneHalf)) continue;
      clump(rand, e, n, lerp(C.radius[0], C.radius[1], rand() ** 1.5), discs());
      placed.push([e, n]);
      i++;
    }
    // scattered clumps over the rest of the tile
    for (let i = 0, tries = 0; i < C.count && tries < C.count * 40; tries++) {
      const e = (rand() - 0.5) * W.tile, n = (rand() - 0.5) * W.tile;
      if (!free(e, n, C.gap, 0, laneHalf)) continue;
      clump(rand, e, n, lerp(C.radius[0], C.radius[1], rand() ** 1.5), discs());
      placed.push([e, n]);
      i++;
    }
    // the clear lane to the sun (the house's line through the layer, a little wider each side)
    const L = W.lane;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        toMetres((x + 0.5) / N, (y + 0.5) / N, metres);
        const along = metres[0] * sunEN[0] + metres[1] * sunEN[1];
        if (along < L.out[0] - 400 || along > L.out[1] + 400) continue;
        const across = Math.abs(metres[0] * sunEN[1] - metres[1] * sunEN[0]);
        const inAlong = THREE.MathUtils.smoothstep(along, L.out[0] - 400, L.out[0]) * (1 - THREE.MathUtils.smoothstep(along, L.out[1], L.out[1] + 400));
        const inAcross = 1 - THREE.MathUtils.smoothstep(across, L.width * 0.5, L.width * 0.5 + 250);
        field[y * N + x] *= 1 - inAlong * inAcross;
      }
    for (let i = 0; i < N * N; i++) {
      data[i * 4] = Math.round(Math.min(field[i], 1) * 255); // red: the heaped layer
      data[i * 4 + 1] = 0; // green, blue: the other layers, none
      data[i * 4 + 2] = 0;
      data[i * 4 + 3] = 255;
    }
    texture.needsUpdate = true;
    drawnFor.copy(toSun);
  };
  draw();

  /** The heaped layer's density at height fraction f for weather w (clouds.glsl sampleWeather). */
  const density = (w, f, coverage, width) => {
    const x = THREE.MathUtils.clamp(Math.pow(Math.max(f, 1e-4), 0.35) * 2 - 1, -1, 1);
    const factor = 1 - coverage * (1 - x * x);
    return THREE.MathUtils.clamp((w + (1 - w) * width - factor) / width, 0, 1);
  };

  return {
    texture,
    repeat,
    offset,
    layer: W.layer,
    /** Draws it again if the sun moved (more than about half a degree). */
    update() {
      if (toSun.dot(drawnFor) < 0.99996) draw();
    },
    /** How much the heaped layer covers the sun seen from the house (0..1), at takram's coverage. */
    coverAt(coverage, width) {
      if (toSun.y <= 0.02) return 0;
      let od = 0;
      const step = 50;
      for (let a = W.layer.altitude + step / 2; a < W.layer.altitude + W.layer.height; a += step) {
        const t = a / toSun.y;
        const [s, tt] = toTile(toSun.x * t, -toSun.z * t);
        const x = Math.floor(THREE.MathUtils.euclideanModulo(s, 1) * N), y = Math.floor(THREE.MathUtils.euclideanModulo(tt, 1) * N);
        od += density(field[y * N + x], (a - W.layer.altitude) / W.layer.height, coverage, width) * (step / toSun.y) * 0.004;
      }
      return 1 - Math.exp(-od);
    },
    dispose() {
      texture.dispose();
    },
  };
}
