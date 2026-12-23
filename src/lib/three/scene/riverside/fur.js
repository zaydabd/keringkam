// The far bank's grass as fur (?flora=stylised only), the user's ask: "it is supposed to cover the
// entire thing.. like fully like fur". One InstancedMesh of broad blades combed one way like brush
// marks (the blades and their look: vegetation/grassBlades.js), packed so close that neighbours
// overlap and no ground shows between them. Cells further from
// the eye stand further apart and their blades are drawn bigger by the same factor, so the cover
// looks about equally dense at any distance (a stylisation). Blades run from a dark root to a
// light tip in the rain tree's leaf greens, lighter in broad swaths.
// Every number here is a design choice tuned by eye, not a measurement.

import * as THREE from 'three';
import { SITE, WINDOW_EYE, rgb } from '../world/site.js';
import { mulberry32 } from '../../../utils/rng.js';
import { underForecourt } from './forecourt.js';
import { OUTSIDE_THEME } from '../themes/index.js';
import { GRASS_BLADE, bladeGeometry, grassProxy, noise01 } from '../../vegetation/grassBlades.js';
import { takeReady } from '../../readyMade.js';

export const FAR_FUR = {
  bands: [SITE.far.rough, 11, SITE.far.foot, 20, SITE.far.crest, 40, 60, 85, SITE.far.back, 135, 160], // offsets inland (m); spacing is set per band
  reach: 460, // m from the window's eye
  bearing: 72, // degrees either side of straight out (-z): what the window and the seat can see
  spacing: { rate: 0.003, min: 0.12, max: 1.5 }, // m between cells: distance from the eye times rate (finer far off: the user asked for the far grass "a bit more detailed like the near")
  height: { from: 60, max: 3 }, // blades drawn taller beyond `from` m, up to `max` times
  short: OUTSIDE_THEME.fur.short, // colours: themes/outside.js
  tall: OUTSIDE_THEME.fur.tall,
  clear: { centre: [SITE.assembly.x, SITE.assembly.z], radius: 46 }, // none under the Assembly building
  stroke: GRASS_BLADE.stroke, // the blades' look (vegetation/grassBlades.js)
  cel: GRASS_BLADE.cel, // their cel shading (vegetation/grassBlades.js)
};
/** The bank's grass as the site shows it: what the ready-made file holds (assets/readymade/grass.bin). */
export const READY_GRASS = { seed: 0, density: 1, cel: FAR_FUR.cel.default };

/**
 * Places the blades. `bank` is buildFarBank's report; `material` the outdoor toon material
 * (vertex colours on; the tuft's green comes in as instanceColor), or createGrassBladeMaterial's (vegetation/grassBlades.js), with
 * `cel` its strength: then each blade also gets its light normal (grassProxy). The blades come from
 * the ready-made file when it is there and was made for these options. Returns { meshes, setGrass,
 * stats, mirror }: the view's two meshes and their Graphics settings (farFurGrass).
 */
export function buildFarFur(bank, { seed = 0, material, density = 1, cel = null }) {
  const asReady = seed === READY_GRASS.seed && density === READY_GRASS.density && cel === READY_GRASS.cel;
  const { view, mirror, stats } = (asReady && takeReady('grass')) || placeFarFur(bank, { seed, density, cel });
  const grass = farFurGrass(view, material);
  stats.blades = grass.built;
  stats.triangles = stats.blades * FAR_FUR.stroke.seg * 2;
  return { meshes: grass.meshes, setGrass: grass.setGrass, stats, mirror: mirrorFur(mirror, material) };
}

/**
 * Works out every blade: about a second of the load, so the site reads it from a file made ahead
 * (scripts/ready-made.mjs). Returns { view, mirror, stats }: the blades kept for the view and for
 * the river's copy, as Float32Arrays (builtBlades, mirrorBlades).
 */
export function placeFarFur(bank, { seed = 0, density = 1, cel = null } = READY_GRASS) {
  const F = FAR_FUR;
  const rand = mulberry32(1531 + seed);
  const { stations, place } = bank;
  const [ex, , ez] = WINDOW_EYE;
  const short = F.short.map((h) => new THREE.Color(...rgb(h)));
  const tall = F.tall.map((h) => new THREE.Color(...rgb(h)));
  const matrices = [],
    colours = [],
    proxies = [];
  // Each blade's place, turn, height and width, its distance from the eye, and a fixed random
  // number (its own generator, so the layout is the same as before): farFurGrass.
  const blades = { x: [], y: [], z: [], angle: [], h: [], foot: [], dist: [], pick: [] };
  const pickRand = mulberry32(2203 + seed);
  const ground = new THREE.Vector3(),
    proxy = new THREE.Vector3();
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    v = new THREE.Vector3(),
    s = new THREE.Vector3();
  const visible = (x, z) => Math.abs((Math.atan2(x - ex, -(z - ez)) * 180) / Math.PI) <= F.bearing;
  const stats = { tufts: 0, tall: 0 };
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i],
      b = stations[i + 1];
    if (Math.hypot(a.x - ex, a.z - ez) > F.reach + 160) continue;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    for (let k = 0; k < F.bands.length - 1; k++) {
      const o0 = F.bands[k],
        o1 = F.bands[k + 1];
      const mx = (a.x + b.x) / 2 + (a.nx * (o0 + o1)) / 2,
        mz = (a.z + b.z) / 2 + (a.nz * (o0 + o1)) / 2;
      const mid = Math.hypot(mx - ex, mz - ez);
      if (mid > F.reach + 40) continue;
      const sp = THREE.MathUtils.clamp(mid * F.spacing.rate, F.spacing.min, F.spacing.max) / Math.sqrt(density);
      // A jittered grid: `perCell` blades per cell, so the cover has no clumps and no holes.
      const nu = Math.max(1, Math.round(len / sp)),
        nv = Math.max(1, Math.round((o1 - o0) / sp));
      for (let u = 0; u < nu; u++) {
        for (let w = 0; w < nv; w++) {
          const xw = a.x + (b.x - a.x) * ((u + rand()) / nu);
          const o = o0 + (o1 - o0) * ((w + rand()) / nv);
          if (underForecourt(xw, o)) continue;
          const p = place(xw, o);
          const dist = Math.hypot(p[0] - ex, p[2] - ez);
          if (dist > F.reach || !visible(p[0], p[2])) continue;
          if (Math.hypot(p[0] - F.clear.centre[0], p[2] - F.clear.centre[1]) < F.clear.radius) continue;
          // Brush strokes (FAR_FUR.stroke): combed by a slow noise, lighter in broad swaths.
          const S = F.stroke;
          const cell = THREE.MathUtils.clamp(dist * F.spacing.rate, F.spacing.min, F.spacing.max); // smooth with distance, unlike sp (per band)
          const flowSize = Math.max(S.flowMin, cell * S.flow),
            lightSize = Math.max(S.lightMin, cell * S.light);
          const flow = (noise01(p[0] / flowSize, p[2] / flowSize, 523 + seed) - 0.5) * 1.6;
          const n = noise01(p[0] / lightSize, p[2] / lightSize, 529 + seed);
          const isTall = n > 0.45; // the light swaths (counted as `tall` in the stats)
          const c = short[Math.floor(rand() * short.length)].clone().lerp(tall[1], Math.max(0, n - 0.45) * 1.2);
          const grow = THREE.MathUtils.clamp(dist / F.height.from, 1, F.height.max);
          const foot = sp / S.spacing; // the test patch's blade, scaled to this cell
          if (cel) {
            // The ground's normal from two nearby points on the bank, then tipped by the noise.
            const px = place(xw + 0.5, o),
              pz = place(xw, o + 0.5);
            const ax = [px[0] - p[0], px[1] - p[1], px[2] - p[2]],
              az = [pz[0] - p[0], pz[1] - p[1], pz[2] - p[2]];
            ground
              .set(ax[1] * az[2] - ax[2] * az[1], ax[2] * az[0] - ax[0] * az[2], ax[0] * az[1] - ax[1] * az[0])
              .normalize();
            if (ground.y < 0) ground.negate();
            grassProxy(
              p[0],
              p[2],
              ground,
              { tilt: F.cel.strengths[cel].tilt, size: Math.max(F.cel.tiltMin, cell * F.cel.tiltSize), seed },
              proxy,
            );
          }
          for (let k = 0; k < S.perCell; k++) {
            const ox = (rand() - 0.5) * sp,
              oz = (rand() - 0.5) * sp;
            const turn = flow + (rand() * 2 - 1) * S.combSpread;
            q.setFromAxisAngle(up, turn);
            const h = (S.height[0] + (S.height[1] - S.height[0]) * rand()) * grow;
            m.compose(v.set(p[0] + ox, p[1] + 0.02, p[2] + oz), q, s.set(foot, h, foot));
            matrices.push(m.clone());
            colours.push(
              ...c
                .clone()
                .multiplyScalar(0.92 + 0.14 * rand())
                .toArray(),
            );
            const b = blades;
            b.x.push(v.x);
            b.y.push(v.y);
            b.z.push(v.z);
            b.angle.push(turn);
            b.h.push(h);
            b.foot.push(foot);
            b.dist.push(Math.hypot(v.x - ex, v.z - ez));
            b.pick.push(pickRand());
            if (cel) proxies.push(proxy.x, proxy.y, proxy.z);
          }
          stats.tufts++;
          if (isTall) stats.tall++;
        }
      }
    }
  }
  stats.placed = blades.dist.length;
  const sorted = Float32Array.from(blades.dist).sort();
  stats.distance = [0, 0.1, 0.5, 0.9, 1].map((f) =>
    Math.round(sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))]),
  ); // m from the eye: nearest, 10%, half, 90%, furthest
  return {
    view: builtBlades(blades, colours, cel ? proxies : null),
    mirror: mirrorBlades(matrices, colours, cel ? proxies : null),
    stats,
  };
}

// The grass is built thinner than placed (the user, 2026-12-08: "this was the new max ... i want
// you to cut"): a fifth of the blades (`keep.density`), the whole cover up to `keep.full` m from
// the eye (by the stairs, nearest the eye) and fewer further off (`keep.thin`: a blade at twice
// that distance kept 1 time in 2^thin). Blades left are drawn wider (up to `maxWiden` times) so the
// bank stays covered. The Graphics panel then takes part of these (setGrass: Grass density), and
// Grass detail Low draws the blades beyond `detailFrom` m with one segment (2 triangles, not 6).
// The river's mirror copy is made from all the blades, as before (MIRROR_FUR). Design choices.
export const FAR_FUR_LOD = {
  keep: { density: 0.2, thin: 3, full: 110 }, // the user's settings (Grass density 20%, thinning 100%, full grass up to 110 m)
  detailFrom: 120, // m from the eye: beyond it Grass detail Low draws one segment a blade
  maxWiden: 2.5,
};

/** The built blades (FAR_FUR_LOD.keep) out of all the placed ones, each with its `share` of them. */
function builtBlades(blades, colours, proxies, K = FAR_FUR_LOD.keep) {
  const built = [],
    share = [];
  blades.dist.forEach((dist, j) => {
    const kept = K.density * (dist <= K.full ? 1 : Math.pow(K.full / dist, K.thin));
    if (blades.pick[j] < kept) {
      built.push(j);
      share.push(kept);
    }
  });
  const take = (list) => Float32Array.from(built, (j) => list[j]);
  return {
    ...Object.fromEntries(Object.entries(blades).map(([k, list]) => [k, take(list)])),
    share: Float32Array.from(share),
    colours: threes(colours, built),
    ...(proxies && { proxies: threes(proxies, built) }),
  };
}

/** The x, y, z of each of `picked` out of a flat list. */
const threes = (list, picked) =>
  Float32Array.from({ length: picked.length * 3 }, (_, i) => list[picked[Math.floor(i / 3)] * 3 + (i % 3)]);

/**
 * Two InstancedMeshes of the far grass, the full blades (`fine`) and the one-segment ones
 * (`coarse`), filled by setGrass({ density, detail }): density 0..1 of the built blades drawn;
 * detail 'high' | 'low'. A blade is kept while its own fixed random number is below its share,
 * so the same blades come and go as the slider moves.
 */
function farFurGrass(blades, material, L = FAR_FUR_LOD) {
  const S = FAR_FUR.stroke;
  const { x, y, z, angle, h, foot, dist, pick, share: baseShare, colours, proxies } = blades;
  const n = dist.length;
  const far = dist.reduce((c, d) => c + (d > L.detailFrom ? 1 : 0), 0);
  const make = (seg, size, name) => {
    const geometry = bladeGeometry({ seg, width: S.width, bend: S.comb, tipLight: S.tip });
    if (proxies)
      geometry.setAttribute('proxyNormal', new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3));
    const mesh = new THREE.InstancedMesh(geometry, material, size);
    mesh.setColorAt(0, new THREE.Color()); // makes instanceColor
    mesh.frustumCulled = false; // spread over the whole bank: always partly in view
    mesh.name = name;
    return mesh;
  };
  const fine = make(S.seg, Math.max(1, n), 'farFur');
  const coarse = make(1, Math.max(1, far), 'farFur (coarse)');
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    v = new THREE.Vector3(),
    s = new THREE.Vector3();
  function setGrass({ density = 1, detail = 'high' } = {}) {
    const counts = [0, 0];
    for (let j = 0; j < n; j++) {
      const share = baseShare[j] * density;
      if (pick[j] >= share) continue;
      const k = detail === 'low' && dist[j] > L.detailFrom ? 1 : 0;
      const mesh = k ? coarse : fine;
      const i = counts[k]++;
      const widen = Math.min(L.maxWiden, 1 / Math.sqrt(share));
      q.setFromAxisAngle(up, angle[j]);
      m.compose(v.set(x[j], y[j], z[j]), q, s.set(foot[j], h[j], foot[j] * widen));
      mesh.setMatrixAt(i, m);
      mesh.instanceColor.setXYZ(i, colours[j * 3], colours[j * 3 + 1], colours[j * 3 + 2]);
      if (proxies)
        mesh.geometry.attributes.proxyNormal.setXYZ(i, proxies[j * 3], proxies[j * 3 + 1], proxies[j * 3 + 2]);
    }
    [fine, coarse].forEach((mesh, k) => {
      mesh.count = counts[k];
      mesh.visible = counts[k] > 0;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, counts[k] * 16);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.clearUpdateRanges();
      mesh.instanceColor.addUpdateRange(0, counts[k] * 3);
      mesh.instanceColor.needsUpdate = true;
      const p = mesh.geometry.attributes.proxyNormal;
      if (p) {
        p.clearUpdateRanges();
        p.addUpdateRange(0, counts[k] * 3);
        p.needsUpdate = true;
      }
    });
    return { fine: counts[0], coarse: counts[1], triangles: counts[0] * S.seg * 2 + counts[1] * 2 };
  }
  setGrass();
  return { meshes: [fine, coarse], setGrass, built: n };
}

// The river's reflection takes a thinned copy of the grass (the user's ask, 2026-12-08: the
// reflection's budget goes to the trees, the grass gets less): one blade in `every`, each `widen`
// times wider so the bank still reads as covered, `seg` segments a blade. The ripples blur it.
// About 2.2 M triangles in the reflection before, about 0.12 M with every 6; the user then set it to a fifth
// of that (every 30, about 0.025 M, 2026-12-08). The Graphics panel's Reflected grass takes part of these.
export const MIRROR_FUR = { every: 30, widen: 2.4, seg: 1 };

/** The blades of the river's copy (MIRROR_FUR.every), out of all the placed ones. */
function mirrorBlades(matrices, colours, proxies, M = MIRROR_FUR) {
  const keep = matrices.map((_, j) => j).filter((j) => j % M.every === 0);
  // Shuffled, so setAmount (the Graphics panel's Reflected grass) drops blades all over, not one end.
  const rand = mulberry32(4271);
  for (let i = keep.length - 1; i > 0; i--) {
    const k = Math.floor(rand() * (i + 1));
    [keep[i], keep[k]] = [keep[k], keep[i]];
  }
  const placed = new Float32Array(keep.length * 16);
  keep.forEach((j, i) => matrices[j].toArray(placed, i * 16));
  return {
    matrices: placed,
    colours: threes(colours, keep),
    ...(proxies && { proxies: threes(proxies, keep) }),
  };
}

/** A mirror-only copy of the blades (see MIRROR_FUR); its layers are set by the caller. */
function mirrorFur({ matrices, colours, proxies }, material, M = MIRROR_FUR) {
  const S = FAR_FUR.stroke;
  const count = matrices.length / 16;
  const geometry = bladeGeometry({ seg: M.seg, width: S.width * M.widen, bend: S.comb, tipLight: S.tip });
  if (proxies) geometry.setAttribute('proxyNormal', new THREE.InstancedBufferAttribute(proxies, 3));
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.copyArray(matrices).needsUpdate = true;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colours, 3);
  mesh.frustumCulled = false;
  mesh.name = 'farFur (mirror)';
  /** 0..1 of the blades drawn in the mirror (0: none). */
  mesh.userData.setAmount = (f) => {
    mesh.count = Math.round(THREE.MathUtils.clamp(f, 0, 1) * count);
    mesh.visible = mesh.count > 0;
  };
  return mesh;
}
