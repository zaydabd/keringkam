// The mix: the pass that makes the outside read as one painting (2026-12-03, the user's ask after
// all the layers landed). Every mix setting lives here; the layers keep their own colours and this
// pass adjusts what they built, once, after the scene is made (scene/index.js calls applyMix).
// ?mix=off skips it, to compare.
//
// The user's rules for it (2026-12-03): no haze for now; balance by making the weak parts more
// colourful and stronger, never by calming the strong ones; the outside is lit by the sun, and the
// room keeps its own lights (nothing in the room changes here).
//
// What it does, all to the outside only (the riverside, the garden, the house's grass):
//   1. One light: every plant's shadow tone leans to one shared cool shadow hue, and its light
//      tone to one warm sunlight hue, so all plants sit under the same sky and sun.
//   2. One palette: the greens are pulled towards one family of hues (shadow, mid, light), so the
//      far trees, the bushes, the grass and the garden read as the same paint box.
//   3. Balance: the dull parts (ground, paving, railing, grass) get more colour and strength.
// Hues are 0..1 round the colour wheel (three.js HSL); all values are design choices, tuned in
// the window and street shots.

import * as THREE from 'three';
import { sceneOptions } from '../../utils/urlOptions.js';

export const MIX = {
  on: sceneOptions().get('mix') !== 'off',
  // 1. One light
  light: {
    shadowHue: 0.47, // the shared shadow: a cool blue-green, as under a clear tropical sky
    shadowPull: 0.35, // how far each plant's shadow tone turns towards it (0..1)
    sunHue: 0.17, // the shared sunlight: warm yellow
    sunPull: 0.3, // how far each plant's light tone turns towards it
  },
  // 2. One palette: greens are hues between these (0..1); only they are pulled
  greens: { from: 0.14, to: 0.48 },
  family: { mid: 0.28, pull: 0.4 }, // the mid tone's shared hue, and how far greens turn to it
  // 3. Balance: saturation and lightness multipliers (1 = as built)
  foliage: { saturation: 1.4, light: 1.0, sunLight: 1.08 }, // sunLight: the light tone a little brighter, so sunlit leaves glow
  ground: { saturation: 1.5, light: 1.0, pull: 0.5 }, // the street, banks, forecourt and the house's grass; pull: greens turn to the family's mid
  grass: { hue: 0.28, pull: 0.7, saturation: 1.6, light: 0.95 }, // the house's lawn: from flat lime to the trees' richer mid green
  paving: { gain: 1.45 }, // the waterfront street's painted bricks: lighter and warmer
  iron: { below: 0.02, colour: '#2b3a3c' }, // near-black vertex paint (the railing) becomes a deep painted green-grey
};

const hsl = { h: 0, s: 0, l: 0 };
const turn = (h, to, k) => {
  let d = to - h;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return (h + d * k + 1) % 1;
};
const isGreen = (h) => h >= MIX.greens.from && h <= MIX.greens.to;

/** Saturation and lightness scaled, and the hue turned towards `to` by `k` (greens only when `greensOnly`). */
function adjust(c, { saturation = 1, light = 1, to = null, k = 0, greensOnly = false }) {
  c.getHSL(hsl);
  let h = hsl.h;
  if (to != null && (!greensOnly || isGreen(h))) h = turn(h, to, k);
  c.setHSL(h, Math.min(1, hsl.s * saturation), Math.min(1, hsl.l * light));
  return c;
}

/** A plant's cel ramp (tone0 shadow, tone1 mid, tone2 light), mixed. */
function mixTones(u) {
  const F = MIX.foliage;
  adjust(u.tone0.value, { saturation: F.saturation, light: F.light, to: MIX.light.shadowHue, k: MIX.light.shadowPull });
  adjust(u.tone1.value, { saturation: F.saturation, light: F.light, to: MIX.family.mid, k: MIX.family.pull, greensOnly: true });
  adjust(u.tone2.value, { saturation: F.saturation, light: F.light * F.sunLight, to: MIX.light.sunHue, k: MIX.light.sunPull });
}

/** The painted ground's vertex colours (riverside toon paint), mixed in place. */
function mixVertexColours(attr) {
  const c = new THREE.Color();
  const iron = new THREE.Color(MIX.iron.colour);
  const G = MIX.ground;
  for (let i = 0; i < attr.count; i++) {
    c.fromBufferAttribute(attr, i);
    if (c.r + c.g + c.b < MIX.iron.below * 3) c.copy(iron);
    else adjust(c, { saturation: G.saturation, light: G.light, to: MIX.family.mid, k: G.pull, greensOnly: true });
    attr.setXYZ(i, c.r, c.g, c.b);
  }
  attr.needsUpdate = true;
}

/**
 * Applies the mix to the outside: `roots` are the groups built outside (the riverside, the
 * garden), `ground` the house's grass material (or null) and `groundRoot` the group it is used in. Each material and geometry is changed
 * once, however many meshes share it. Returns counts, for the console.
 */
export function applyMix({ roots, ground, groundRoot }) {
  const stats = { plants: 0, painted: 0, paving: 0, ground: 0 };
  if (!MIX.on) return stats;
  const seenU = new Set();
  const seenG = new Set();
  const seenM = new Set();
  for (const root of roots) {
    root?.traverse((o) => {
      for (const m of [o.material].flat()) {
        if (!m) continue;
        const u = m.uniforms;
        if (u?.tone0 && u.tone1 && u.tone2 && !seenU.has(u.tone0.value)) {
          seenU.add(u.tone0.value);
          mixTones(u);
          stats.plants++;
        }
        if (m.isMeshToonMaterial) {
          const attr = o.geometry?.attributes?.color;
          if (m.vertexColors && attr && !seenG.has(attr)) {
            seenG.add(attr);
            mixVertexColours(attr);
            stats.painted++;
          }
          if (o.name === 'paving' && !seenM.has(m)) {
            seenM.add(m);
            m.color.multiplyScalar(MIX.paving.gain);
            stats.paving++;
          }
        }
      }
    });
  }
  // The house's lawn: its colour is in the vertices (the material's own colour is white), so
  // each mesh painted with the ground material has its vertex colours turned.
  if (ground && groundRoot) {
    const g = MIX.grass;
    const c = new THREE.Color();
    groundRoot.traverse((o) => {
      const attr = o.material === ground ? o.geometry?.attributes?.color : null;
      if (!attr || seenG.has(attr)) return;
      seenG.add(attr);
      for (let i = 0; i < attr.count; i++) {
        adjust(c.fromBufferAttribute(attr, i), { saturation: g.saturation, light: g.light, to: g.hue, k: g.pull, greensOnly: true });
        attr.setXYZ(i, c.r, c.g, c.b);
      }
      attr.needsUpdate = true;
      stats.ground++;
    });
  }
  return stats;
}
