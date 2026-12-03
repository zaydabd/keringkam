// Grass blades for instanced grass: the blade and tuft shapes, the look the user picked on the test
// patch (plants/grassPatch.js), and the trees' cel shading carried over to the blades. The far
// bank's fur (scene/riverside/fur.js) places them; the test patch shows them on their own.
// Every number here is a design choice tuned by eye, not a measurement.

import * as THREE from 'three';
import { latticeFbm } from '../../utils/noise.js';
import { createCelGrassMaterial } from './celFoliage.js';
import { RAIN_LEAVES } from './plants/treeStudies.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const GRASS_BLADE = {
  blade: { width: 0.34, lean: 0.35 }, // tuftGeometry: per unit of footprint; lean outward per unit of height
  root: 0.38, // vertex colour at a blade's root (times the tuft's green): the dark under-fur
  // The look the user chose on the test patch (plants/grassPatch.js, variant C, 26 Nov
  // 2026): broad blades combed one way like brush marks, with light tips. Sizes in m at `spacing`
  // m between cells; the bank scales them with its own spacing. `comb`: how far a blade lies over;
  // `combSpread`: rad of scatter round the combing direction; `tip`: tip brightness; `perCell`:
  // blades per cell. `flow`/`light`: m per unit of the noise that turns the combing and lays the
  // light swaths, as a multiple of the cell spacing at that distance (so they keep their look far off),
  // with `flowMin`/`lightMin` in m near the eye.
  // The user (26 Nov 2026): "the grass looks like it is always pushed by the wind". So the blades
  // stand up more (`comb` 0.9 to 0.32) and lean any way (`combSpread` 0.35 to pi), not all one way.
  stroke: { spacing: 0.16, height: [0.28, 0.42], width: 0.16, comb: 0.32, combSpread: Math.PI, tip: 1.35, seg: 3, perCell: 2, flow: 25, flowMin: 4, light: 14, lightMin: 2.2 },
  // The user (3 Dec 2026): "stylze the grass bit like the trees follow the guides". The trees'
  // cel shading (celFoliage.js), carried over to the blades: the rain tree's leaf ramp, each blade
  // lit from the ground under it (tilted by a slow noise, so the bank shades in broad patches)
  // instead of from itself. `proxyWeight`: how much of a blade's light comes from the ground;
  // `tilt`: how far the noise tips the ground's normal; `tiltSize`: m per unit of that noise, as
  // a multiple of the cell spacing (min `tiltMin` m); `paintRef`: the instance colour drawn as the
  // ramp's own colours; `paintMix`: how much of the instance colour shows; `shadeScale`: the
  // blade's root-to-tip shade, scaled so only some patches reach the light tone. `strengths` are the
  // two looks tried on the test patch.
  cel: {
    tones: RAIN_LEAVES.tones,
    paintRef: '#3b6229',
    paintMix: 0.5,
    shadeScale: 0.62,
    tiltSize: 30,
    tiltMin: 5,
    default: 'strong', // the bank's look (the user: "seems great", 3 Dec 2026)
    strengths: { soft: { proxyWeight: 0.6, tilt: 0.25 }, strong: { proxyWeight: 0.9, tilt: 0.5 } },
  },
};

/** One tuft in unit space: three blades round the origin, 1 m tall, leaning outward. */
export function tuftGeometry() {
  const B = GRASS_BLADE;
  const pos = [], col = [], nor = [];
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI * 2 + 0.4;
    const out = [Math.cos(a), Math.sin(a)];
    const side = [-out[1], out[0]];
    const r = 0.22; // root off the centre
    const root = [out[0] * r, out[1] * r];
    const w = B.blade.width / 2;
    pos.push(root[0] - side[0] * w, 0, root[1] - side[1] * w);
    pos.push(root[0] + side[0] * w, 0, root[1] + side[1] * w);
    pos.push(root[0] + out[0] * B.blade.lean, 1, root[1] + out[1] * B.blade.lean);
    col.push(B.root, B.root, B.root, B.root, B.root, B.root, 1, 1, 1);
    // Lit as ground cover: normals mostly up, so the fur shades like the lawn it replaces.
    for (let k = 0; k < 3; k++) nor.push(out[0] * 0.3, 1, out[1] * 0.3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.normalizeNormals();
  return g;
}

/**
 * One blade in unit space: a tapered strip of `seg` sections, root at the origin, 1 m tall,
 * curving over towards +x by `bend` m. Dark root to light tip (GRASS_BLADE.root to `tipLight`).
 */
export function bladeGeometry({ seg = 4, width = 1, bend = 0.35, tipLight = 1 } = {}) {
  const pos = [], col = [], nor = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = bend * t * t; // curved over: the lean grows towards the tip
    const w = (width / 2) * (1 - t * 0.92);
    const c = GRASS_BLADE.root + (tipLight - GRASS_BLADE.root) * Math.pow(t, 0.8);
    pos.push(x, t, -w, x, t, w);
    col.push(c, c, c, c, c, c);
    // Lit as ground cover, as the tufts: normals mostly up, so the mass shades like a lawn.
    nor.push(0.25, 1, 0, 0.25, 1, 0);
    if (i < seg) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.normalizeNormals();
  return g;
}

/** The cel grass material (GRASS_BLADE.cel) at one of its `strengths` ('soft' or 'strong'). */
export function createGrassBladeMaterial(strength = 'soft') {
  const C = GRASS_BLADE.cel;
  const { proxyWeight } = C.strengths[strength] ?? C.strengths.soft;
  return createCelGrassMaterial({ tones: C.tones, paintRef: C.paintRef, paintMix: C.paintMix, shadeScale: C.shadeScale, proxyWeight });
}

// latticeFbm is about -0.5..0.5 (5th to 95th percentile); this maps it to about 0..1.
export const noise01 = (x, z, s) => clamp(0.5 + latticeFbm(x, z, s), 0, 1);

/**
 * A blade's light normal (GRASS_BLADE.cel): the ground's normal `ground` (unit Vector3) tipped by a
 * slow noise of `size` m, by `tilt`. Written into `out`.
 */
export function grassProxy(x, z, ground, { tilt, size, seed = 0 }, out) {
  const tx = (noise01(x / size, z / size, 541 + seed) - 0.5) * 2 * tilt;
  const tz = (noise01(x / size, z / size, 547 + seed) - 0.5) * 2 * tilt;
  return out.set(ground.x + tx, ground.y, ground.z + tz).normalize();
}
