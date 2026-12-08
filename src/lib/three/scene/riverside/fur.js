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
/**
 * Places the blades. `bank` is buildFarBank's report; `material` the outdoor toon material
 * (vertex colours on; the tuft's green comes in as instanceColor), or createGrassBladeMaterial's (vegetation/grassBlades.js), with
 * `cel` its strength: then each blade also gets its light normal (grassProxy). Returns { mesh, stats }.
 */
export function buildFarFur(bank, { seed = 0, material, density = 1, cel = null }) {
  const F = FAR_FUR;
  const rand = mulberry32(1531 + seed);
  const { stations, place } = bank;
  const [ex, , ez] = WINDOW_EYE;
  const short = F.short.map((h) => new THREE.Color(...rgb(h)));
  const tall = F.tall.map((h) => new THREE.Color(...rgb(h)));
  const matrices = [], colours = [], proxies = [];
  const ground = new THREE.Vector3(), proxy = new THREE.Vector3();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
  const visible = (x, z) => Math.abs((Math.atan2(x - ex, -(z - ez)) * 180) / Math.PI) <= F.bearing;
  const stats = { tufts: 0, tall: 0 };
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1];
    if (Math.hypot(a.x - ex, a.z - ez) > F.reach + 160) continue;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    for (let k = 0; k < F.bands.length - 1; k++) {
      const o0 = F.bands[k], o1 = F.bands[k + 1];
      const mx = (a.x + b.x) / 2 + a.nx * (o0 + o1) / 2, mz = (a.z + b.z) / 2 + a.nz * (o0 + o1) / 2;
      const mid = Math.hypot(mx - ex, mz - ez);
      if (mid > F.reach + 40) continue;
      const sp = THREE.MathUtils.clamp(mid * F.spacing.rate, F.spacing.min, F.spacing.max) / Math.sqrt(density);
      // A jittered grid: `perCell` blades per cell, so the cover has no clumps and no holes.
      const nu = Math.max(1, Math.round(len / sp)), nv = Math.max(1, Math.round((o1 - o0) / sp));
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
          const flowSize = Math.max(S.flowMin, cell * S.flow), lightSize = Math.max(S.lightMin, cell * S.light);
          const flow = (noise01(p[0] / flowSize, p[2] / flowSize, 523 + seed) - 0.5) * 1.6;
          const n = noise01(p[0] / lightSize, p[2] / lightSize, 529 + seed);
          const isTall = n > 0.45; // the light swaths (counted as `tall` in the stats)
          const c = short[Math.floor(rand() * short.length)].clone().lerp(tall[1], Math.max(0, n - 0.45) * 1.2);
          const grow = THREE.MathUtils.clamp(dist / F.height.from, 1, F.height.max);
          const foot = sp / S.spacing; // the test patch's blade, scaled to this cell
          if (cel) {
            // The ground's normal from two nearby points on the bank, then tipped by the noise.
            const px = place(xw + 0.5, o), pz = place(xw, o + 0.5);
            const ax = [px[0] - p[0], px[1] - p[1], px[2] - p[2]], az = [pz[0] - p[0], pz[1] - p[1], pz[2] - p[2]];
            ground.set(ax[1] * az[2] - ax[2] * az[1], ax[2] * az[0] - ax[0] * az[2], ax[0] * az[1] - ax[1] * az[0]).normalize();
            if (ground.y < 0) ground.negate();
            grassProxy(p[0], p[2], ground, { tilt: F.cel.strengths[cel].tilt, size: Math.max(F.cel.tiltMin, cell * F.cel.tiltSize), seed }, proxy);
          }
          for (let k = 0; k < S.perCell; k++) {
            const ox = (rand() - 0.5) * sp, oz = (rand() - 0.5) * sp;
            q.setFromAxisAngle(up, flow + (rand() * 2 - 1) * S.combSpread);
            const h = (S.height[0] + (S.height[1] - S.height[0]) * rand()) * grow;
            m.compose(v.set(p[0] + ox, p[1] + 0.02, p[2] + oz), q, s.set(foot, h, foot));
            matrices.push(m.clone());
            colours.push(c.clone().multiplyScalar(0.92 + 0.14 * rand()));
            if (cel) proxies.push(proxy.x, proxy.y, proxy.z);
          }
          stats.tufts++;
          if (isTall) stats.tall++;
        }
      }
    }
  }
  const S = F.stroke;
  const geometry = bladeGeometry({ seg: S.seg, width: S.width, bend: S.comb, tipLight: S.tip });
  if (cel) geometry.setAttribute('proxyNormal', new THREE.InstancedBufferAttribute(new Float32Array(proxies), 3));
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((mat, j) => mesh.setMatrixAt(j, mat));
  colours.forEach((c, j) => mesh.setColorAt(j, c));
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false; // spread over the whole bank: always partly in view
  mesh.name = 'farFur';
  stats.blades = matrices.length;
  stats.triangles = matrices.length * S.seg * 2;
  return { mesh, stats, mirror: mirrorFur(matrices, colours, cel ? proxies : null, material) };
}

// The river's reflection takes a thinned copy of the grass (the user's ask, 2026-12-08: the
// reflection's budget goes to the trees, the grass gets less): one blade in `every`, each `widen`
// times wider so the bank still reads as covered, `seg` segments a blade. The ripples blur it.
// About 2.2 M triangles in the reflection before, about 0.12 M with every 6; the user then set it to a fifth
// of that (every 30, about 0.025 M, 2026-12-08). The Graphics panel's Reflected grass takes part of these.
export const MIRROR_FUR = { every: 30, widen: 2.4, seg: 1 };

/** A mirror-only copy of the blades (see MIRROR_FUR); its layers are set by the caller. */
function mirrorFur(matrices, colours, proxies, material, M = MIRROR_FUR) {
  const S = FAR_FUR.stroke;
  const keep = matrices.map((_, j) => j).filter((j) => j % M.every === 0);
  // Shuffled, so setAmount (the Graphics panel's Reflected grass) drops blades all over, not one end.
  const rand = mulberry32(4271);
  for (let i = keep.length - 1; i > 0; i--) {
    const k = Math.floor(rand() * (i + 1));
    [keep[i], keep[k]] = [keep[k], keep[i]];
  }
  const geometry = bladeGeometry({ seg: M.seg, width: S.width * M.widen, bend: S.comb, tipLight: S.tip });
  if (proxies) geometry.setAttribute('proxyNormal', new THREE.InstancedBufferAttribute(new Float32Array(keep.flatMap((j) => proxies.slice(j * 3, j * 3 + 3))), 3));
  const mesh = new THREE.InstancedMesh(geometry, material, keep.length);
  keep.forEach((j, i) => {
    mesh.setMatrixAt(i, matrices[j]);
    mesh.setColorAt(i, colours[j]);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.name = 'farFur (mirror)';
  /** 0..1 of the blades drawn in the mirror (0: none). */
  mesh.userData.setAmount = (f) => {
    mesh.count = Math.round(THREE.MathUtils.clamp(f, 0, 1) * keep.length);
    mesh.visible = mesh.count > 0;
  };
  return mesh;
}
