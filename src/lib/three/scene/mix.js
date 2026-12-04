// The mix: the pass that makes the outside read as one painting (2026-12-03, the user's ask after
// all the layers landed). Every mix setting lives here; the layers keep their own colours and this
// pass adjusts what they built, once, after the scene is made (scene/index.js calls applyMix).
// Off in the Look panel (blend.js LOOK) or with ?mix=off, to compare.
//
// The user's rules for it (2026-12-03):
//   - no haze for now;
//   - never bleach: every colour stays strong in its own colour; nothing is made lighter, and
//     nothing is pushed towards another colour (not everything has to be green);
//   - balance by bringing colours out: the dull parts are lifted until they sit at about the
//     strength of the strong ones, which are lifted only a little; never calm the strong ones;
//   - the outside is lit by the sun; the room keeps its own lights (nothing in the room changes).
//
// What it does, all to the outside only (the riverside, the garden, the house's grass):
//   1. One light: every plant's shadow tone takes the same cool sky-light tint, and one cool
//      white balance (MIX.cool) goes over every outside colour (a multiply, as light does).
//   2. Balance: each colour's saturation s becomes s + k·s·(1 − s). A dull colour (low s) gains
//      the most for its size, a strong one (s near 1) almost nothing, so the gap closes from below.
//      k is set per part (PARTS). Hue and lightness are never touched. The railing keeps its black.
// All values are design choices, tuned in the window and street shots.

import * as THREE from 'three';
import { loadLook } from './blend.js';

export const MIX = {
  on: loadLook().mix, // the Look panel's Colour mix switch (blend.js), or ?mix=off
  // 1. One light: linear RGB multipliers on the plants' ramp (1 = as built)
  light: {
    shadow: [0.94, 0.98, 1.08], // the sky's cool light in the shadows
    sun: [1.0, 1.0, 1.0], // the sun's light on the lit side: neutral (was warm 1.06, 1.02, 0.94; the user found it all too yellow)
  },
  // White balance over every outside colour: less yellow, a little blue (the user, 2026-12-03:
  // "everything kinda looks yellow.. less yellow more blueish"). Linear RGB multipliers.
  cool: [0.95, 0.99, 1.1],
  // 3. The outside's own grade, after the tone map (post/watercolour.js FINISH_SHADER; the room
  // keeps its own, themes/interior.js grade). The room's is warm (cream paper, brown blacks) and
  // takes 38% of the colour out; the outside's whites lean a little blue, its blacks are a cool
  // dark, and it keeps nearly all its colour (the user, 2026-12-03: less yellow, more blueish,
  // never bleach; each category its own grade).
  grade: {
    blackLift: '#16191f',
    paper: '#f4f8ff',
    saturation: 0.95,
    contrast: 1.08, // as the room's
    midLift: 0.86, // as the room's
    blueKeep: 0, // the room's grade needed it to keep the sky blue; this one does not grey it
  },
  // 2. Balance: how much each part is brought out (k above; 0 = as built). Dull parts get more.
  // Smaller since the outside has its own grade (3.), which no longer takes 38% of the colour out.
  parts: {
    lawn: 0.2, // the grass round the house: dull yellow-green
    ground: 0.3, // the riverside's painted ground ('paint'): street edge, banks, far bank, forecourt
    paving: 0.3, // the waterfront street's bricks (their painted map)
    assembly: 0.3, // the Assembly's cream walls and glass (their painted map is left as it is)
    river: 0.5, // the river's body and silt film
    gold: 0.1, // the Assembly's gold roof: already strong
    plants: 0.15, // every plant (trees, bushes, grass, bougainvillea, the pink tree): already strong
  },
};

/**
 * The scene buffer's alpha on the outside: the finish pass grades those pixels with MIX.grade.
 * The fabrics write 0 and everything else 1; 0.98 is far enough from both in the half-float buffer.
 */
export const OUTSIDE_ALPHA = 0.98;

/**
 * Marks an opaque material as outside: its shader ends by writing OUTSIDE_ALPHA. Transparent
 * materials are left alone (their alpha blends). Chains any onBeforeCompile already set.
 */
function markOutside(m) {
  if (m.transparent || m.userData.outside) return false;
  m.userData.outside = true;
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    before?.call(m, shader, renderer);
    const fs = shader.fragmentShader;
    const end = fs.lastIndexOf('}');
    shader.fragmentShader = `${fs.slice(0, end)}  gl_FragColor.a = ${OUTSIDE_ALPHA.toFixed(3)};
}`;
  };
  m.customProgramCacheKey = () => `${key.call(m)}|outside`;
  m.needsUpdate = true;
  return true;
}

const hsl = { h: 0, s: 0, l: 0 };
/** Brings a colour out by `k`: s + k·s·(1 − s). Hue and lightness are never touched. */
function bringOut(c, k) {
  if (!k) return c;
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s + k * hsl.s * (1 - hsl.s)), hsl.l);
  return c;
}
const tint = (c, t) => c.setRGB(c.r * t[0], c.g * t[1], c.b * t[2]);
const cool = (c) => tint(c, MIX.cool);

/** A plant's cel ramp (tone0 shadow, tone1 mid, tone2 light), mixed. */
function mixTones(u) {
  const k = MIX.parts.plants;
  bringOut(cool(tint(u.tone0.value, MIX.light.shadow)), k);
  bringOut(cool(u.tone1.value), k);
  bringOut(cool(tint(u.tone2.value, MIX.light.sun)), k);
}

/** Vertex colours brought out by `k`, in place. */
function bringOutVertexColours(attr, k) {
  const c = new THREE.Color();
  for (let i = 0; i < attr.count; i++) {
    bringOut(cool(c.fromBufferAttribute(attr, i)), k);
    attr.setXYZ(i, c.r, c.g, c.b);
  }
  attr.needsUpdate = true;
}

/** A painted canvas texture brought out by `k`, in place (sRGB pixels; HSL is close enough here). */
function bringOutCanvas(texture, k) {
  const img = texture?.image;
  const g = img?.getContext?.('2d');
  if (!g) return false;
  const data = g.getImageData(0, 0, img.width, img.height);
  const d = data.data;
  const c = new THREE.Color();
  for (let i = 0; i < d.length; i += 4) {
    c.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.LinearSRGBColorSpace); // raw values, no conversion
    bringOut(cool(c), k);
    d[i] = Math.round(c.r * 255);
    d[i + 1] = Math.round(c.g * 255);
    d[i + 2] = Math.round(c.b * 255);
  }
  g.putImageData(data, 0, 0);
  texture.needsUpdate = true;
  return true;
}

// The riverside's meshes by name (riverside/index.js materials) and the part each belongs to.
const NAMED = { paint: 'ground', blade: 'ground', paving: 'paving', assembly: 'assembly', gold: 'gold' };

/**
 * Applies the mix to the outside: `roots` are the groups built outside (the riverside, the
 * garden); `ground` is the house's grass material (or null). Each material, texture and geometry is changed once, however many meshes share it. The
 * bridge is left out: its paint is drawn in its shader (riverside/bridge.js paintBridge) and its
 * geometry arrives later. Returns counts, for the console.
 */
export function applyMix({ roots, ground }) {
  const stats = { plants: 0, painted: 0, maps: 0, river: 0, lawn: 0, marked: 0 };
  if (!MIX.on) return stats;
  const P = MIX.parts;
  const seen = new Set();
  const once = (x) => (x && !seen.has(x) ? (seen.add(x), true) : false);
  for (const root of roots) {
    root?.traverse((o) => {
      for (const m of [o.material].flat()) {
        if (!m) continue;
        if (markOutside(m)) stats.marked++;
        const u = m.uniforms;
        // Plants: every cel material has a three-tone ramp.
        if (u?.tone0 && u.tone1 && u.tone2 && once(u.tone0.value)) {
          mixTones(u);
          stats.plants++;
        }
        // The river: its body colour and silt film (riverside/water.js).
        if (o.name === 'water' && u?.uBody && once(u.uBody.value)) {
          bringOut(cool(u.uBody.value), P.river);
          bringOut(cool(u.uFilm.value), P.river);
          stats.river++;
        }
        // The riverside's toon paint: vertex colours, and the painted maps (bricks).
        const part = NAMED[o.name];
        if (m.isMeshToonMaterial && part) {
          const attr = o.geometry?.attributes?.color;
          if (m.vertexColors && once(attr)) {
            bringOutVertexColours(attr, P[part]);
            stats.painted++;
          }
          if (part === 'paving' && once(m.map) && bringOutCanvas(m.map, P.paving)) stats.maps++;
        }
      }
    });
  }
  // The house's lawn: its colour is the material's own (house/index.js; the vertices carry only
  // shading), shared by every mesh of grass round the house.
  if (ground && once(ground)) {
    bringOut(cool(ground.color), P.lawn);
    if (markOutside(ground)) stats.marked++;
    stats.lawn++;
  }
  return stats;
}
