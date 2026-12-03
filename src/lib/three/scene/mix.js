// The mix: the pass that makes the outside read as one painting (2026-12-03, the user's ask after
// all the layers landed). Every mix setting lives here; the layers keep their own colours and this
// pass adjusts what they built, once, after the scene is made (scene/index.js calls applyMix).
// ?mix=off skips it, to compare.
//
// The user's rules for it (2026-12-03):
//   - no haze for now;
//   - never bleach: every colour stays strong in its own colour, and nothing is pushed towards
//     another colour (not everything has to be green);
//   - balance by making the weak parts more colourful and stronger, never by calming strong ones;
//   - the outside is lit by the sun; the room keeps its own lights (nothing in the room changes).
//
// What it does, all to the outside only (the riverside, the garden, the house's grass):
//   1. One light: every plant's shadow tone takes the same cool sky-light tint and its light tone
//      the same warm sunlight tint (a multiply, as light does: each keeps its own colour).
//   2. Strength: each plant's colours, the ground paint and the house's lawn get more saturation
//      in their own hue; the street's bricks a little lighter. The railing keeps its black.
// All values are design choices, tuned in the window and street shots.

import * as THREE from 'three';
import { sceneOptions } from '../../utils/urlOptions.js';

export const MIX = {
  on: sceneOptions().get('mix') !== 'off',
  // 1. One light: linear RGB multipliers on the plants' ramp (1 = as built)
  light: {
    shadow: [0.94, 0.98, 1.08], // the sky's cool light in the shadows
    sun: [1.06, 1.02, 0.94], // the sun's warm light on the lit side
  },
  // 2. Strength: saturation and lightness multipliers, each colour in its own hue (1 = as built)
  foliage: { saturation: 1.3, sunLight: 1.06 }, // sunLight: the lit tone a little brighter, so sunlit leaves glow
  ground: { saturation: 1.35 }, // the riverside's painted ground: street, banks, forecourt, bridge, Assembly
  lawn: { saturation: 1.35 }, // the grass round the house
  paving: { gain: 1.3 }, // the waterfront street's painted bricks: lighter
};

const hsl = { h: 0, s: 0, l: 0 };
/** Saturation and lightness scaled; the hue is never touched. */
function strengthen(c, saturation = 1, light = 1) {
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * saturation), Math.min(1, hsl.l * light));
  return c;
}
const tint = (c, t) => c.setRGB(c.r * t[0], c.g * t[1], c.b * t[2]);

/** A plant's cel ramp (tone0 shadow, tone1 mid, tone2 light), mixed. */
function mixTones(u) {
  const F = MIX.foliage;
  strengthen(tint(u.tone0.value, MIX.light.shadow), F.saturation);
  strengthen(u.tone1.value, F.saturation);
  strengthen(tint(u.tone2.value, MIX.light.sun), F.saturation, F.sunLight);
}

/** Vertex colours made stronger in their own hue, in place. */
function strengthenVertexColours(attr, saturation) {
  const c = new THREE.Color();
  for (let i = 0; i < attr.count; i++) {
    strengthen(c.fromBufferAttribute(attr, i), saturation);
    attr.setXYZ(i, c.r, c.g, c.b);
  }
  attr.needsUpdate = true;
}

/**
 * Applies the mix to the outside: `roots` are the groups built outside (the riverside, the
 * garden); `ground` is the house's grass material (or null) and `groundRoot` the group it is used
 * in. Each material and geometry is changed once, however many meshes share it. Returns counts,
 * for the console.
 */
export function applyMix({ roots, ground, groundRoot }) {
  const stats = { plants: 0, painted: 0, paving: 0, lawn: 0 };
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
            strengthenVertexColours(attr, MIX.ground.saturation);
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
  // The house's lawn: its colour is in the vertices (the material's own colour is white).
  if (ground && groundRoot) {
    groundRoot.traverse((o) => {
      const attr = o.material === ground ? o.geometry?.attributes?.color : null;
      if (!attr || seenG.has(attr)) return;
      seenG.add(attr);
      strengthenVertexColours(attr, MIX.lawn.saturation);
      stats.lawn++;
    });
  }
  return stats;
}
