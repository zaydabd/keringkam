// The blend: what ties the outside's parts into one painting, beside the colour mix (mix.js), and
// the switches of the Look panel (components/interior/LookPanel.svelte). Every blend setting is
// here. The user's picks from the blend list (2026-12-04): shadows under things, bounce light and
// one outline; in-between tones later, in a file of their own.
//
//   shadows  A soft painted shadow on the ground under each tree, bush, hedge and bench outside,
//            leaning away from the sun, the way a painter grounds things. The sun's shadow map
//            covers the room only; a real one outside would draw about 17M triangles a frame.
//            The shapes are painted once, at load, into two top-down maps (near the house and
//            everything else), and the ground's paint reads them by its own x, z: on the toon
//            ground a shadow takes away part of the direct light, on the far bank's grass blades
//            part of the cel shade, so each falls to its own shadow colour.
//   bounce   The outside's bounce light. Outside things were lit by the room's bounce (stage/lights.js:
//            warm white from above, brown from the floor), which is wrong out there. Outside, faces
//            looking down take a little of the lawn's green and faces looking up a little of the
//            sky's blue, at the room bounce's own brightness, so the exposure does not move.
//   outlines One ink weight and colour outside: measured first, built after the user sees the numbers.
//
// Nothing here touches the room: only the outside's materials are patched. All values are design
// choices, tuned in the window and street shots.

import * as THREE from 'three';
import { sceneOptions } from '../../utils/urlOptions.js';
import { OUTSIDE_THEME } from './themes/index.js';
import { PLAN } from './world/plan.js';

// --- The Look panel's switches -------------------------------------------------------------------

/**
 * Each switch: its label, a line on what it does, whether changing it reloads the page (the mix
 * changes colours once, at load) and whether it is built yet.
 */
export const LOOK = {
  mix: { label: 'Colour mix', note: 'One light and stronger colours outside (mix.js).', reload: true },
  shadows: { label: 'Shadows under things', note: 'Soft shadows under trees, bushes, hedges and benches.' },
  bounce: { label: 'Bounce light', note: 'Green from the grass below, sky blue from above.' },
  outlines: { label: 'Same outlines', note: 'After you see the measurements.', ready: false },
};
const STORE = 'keringkam.look';
const KEYS = Object.keys(LOOK);

/**
 * The switches: all on (the outlines once built), as saved in this browser. For captures,
 * ?mix=off and ?blend=none | on | shadows,bounce (the blend switches named are on, the rest off)
 * win over the saved ones without saving.
 */
export function loadLook() {
  const look = Object.fromEntries(KEYS.map((k) => [k, LOOK[k].ready !== false]));
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    for (const k of KEYS) if (typeof saved[k] === 'boolean' && LOOK[k].ready !== false) look[k] = saved[k];
  } catch {
    // storage blocked or not there (tools under Node): the defaults
  }
  const p = sceneOptions();
  if (p.get('mix') === 'off') look.mix = false;
  const blend = p.get('blend');
  if (blend != null) {
    const on = new Set(blend.split(','));
    for (const k of KEYS) if (k !== 'mix') look[k] = LOOK[k].ready !== false && (blend === 'on' || on.has(k));
  }
  return look;
}

export function saveLook(look) {
  try {
    localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, !!look[k]]))));
  } catch {
    // storage blocked: the switches last until the page closes
  }
}

// --- The settings ----------------------------------------------------------------------------------

const SKY = OUTSIDE_THEME.sky[OUTSIDE_THEME.sky.style].colours;

export const BLEND = {
  shadows: {
    toon: 0.72, // the share of the direct light a shadow takes from the toon ground (1: all of it)
    cel: 0.55, // the share of the cel shade it takes from the far bank's grass blades
    up: [0.3, 0.75], // only faces turned up this far (n·up) take it on the ground paint: walls, posts and bench backs do not
    soft: 0.5, // a crown shadow's soft edge: the share of its radius that fades
    edge: 0.18, // a box's soft edge, m (benches, hedges)
    crownDark: 0.85, // a crown's shadow: some light comes through the leaves
    boxDark: 0.9, // a bench's or hedge's
    // The height a plant's leaves fill, as shares of its height [bottom, top]: a tree's shadow is its
    // crown's, a bush's starts at the ground. By plant (vegetation/stylised.js ids; mound: a garden bush).
    crown: { kuchingTree: [0.38, 1], pedada: [0.3, 1], nipah: [0.05, 0.95], oakBush: [0, 1], bougainvillea: [0, 1], mound: [0, 1], other: [0.25, 1] },
    trunk: { radius: 0.035, dark: 0.7 }, // a tree's trunk shadow: radius as a share of its height, darkness
    contact: { radius: 0.32, dark: 0.95 }, // the dark spot at a tree's foot, m
    near: { within: 60, texel: 0.06 }, // the map near the house: shapes whose middle is within this many m of the room, m a texel at best
    far: { texel: 0.25 }, // the map of the rest
    maxSize: 2048, // texels a side, at most (then the texels grow)
  },
  bounce: {
    sky: SKY.gradient.at(-1)[1], // the sky's light blue (its lowest band, themes/outside.js sky)
    skyAmount: 0.2, // how much of its colour faces looking up take (0: the room bounce's own white)
    groundAmount: 0.5, // how much of the lawn's green faces looking down take (the lawn's colour, after the mix)
  },
};

// --- 1. Shadows under things ---------------------------------------------------------------------

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** An ellipse: centre (cx, cz), `along` the unit (dx, dz) and `across` it, radii in m. */
function ellipse(cx, cz, dx, dz, along, across, dark, soft) {
  const r = Math.max(along, across);
  return {
    cx, cz,
    box: [cx - r, cz - r, cx + r, cz + r],
    at(x, z) {
      const px = x - cx, pz = z - cz;
      const a = (px * dx + pz * dz) / along, c = (pz * dx - px * dz) / across;
      return dark * (1 - smooth(1 - soft, 1, Math.hypot(a, c)));
    },
  };
}

/**
 * A box's footprint (half sizes hx, hz along x and z, round the centre) swept from offset o0 to o1
 * ([x, z], m): a bench's or a hedge's shadow. `edge`: the soft edge, m.
 */
function swept(cx, cz, hx, hz, o0, o1, dark, edge) {
  const steps = Math.min(32, 2 + Math.ceil(Math.hypot(o1[0] - o0[0], o1[1] - o0[1]) / Math.max(0.05, Math.min(hx, hz))));
  const xs = [cx + o0[0], cx + o1[0]], zs = [cz + o0[1], cz + o1[1]];
  return {
    cx: (xs[0] + xs[1]) / 2, cz: (zs[0] + zs[1]) / 2,
    box: [Math.min(...xs) - hx - edge, Math.min(...zs) - hz - edge, Math.max(...xs) + hx + edge, Math.max(...zs) + hz + edge],
    at(x, z) {
      let best = 0;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const dx = Math.abs(x - (cx + o0[0] + (o1[0] - o0[0]) * t)) - hx;
        const dz = Math.abs(z - (cz + o0[1] + (o1[1] - o0[1]) * t)) - hz;
        const d = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0); // the box's signed distance
        best = Math.max(best, 1 - smooth(-edge, edge, d));
        if (best >= 1) break;
      }
      return dark * best;
    },
  };
}

/**
 * The shadow shapes of `casters` under the sun `toSun` (world, towards the sun). A caster is
 *   { kind: 'plant', id, at: [x, y, z], height, radius }  a tree or bush (its crown), or
 *   { kind: 'box', at: [x, y, z], hx, hz, h0, h1 }        a footprint between heights h0 and h1 (a bench, a hedge).
 * The shapes lean away from the sun: a point h m up falls h·(−sx, −sz)/sy away on flat ground.
 */
export function shadowShapes(casters, toSun) {
  const S = BLEND.shadows;
  const L = toSun.clone().normalize();
  const off = [-L.x / L.y, -L.z / L.y]; // m along the ground per m of height
  const len = Math.hypot(off[0], off[1]);
  const dir = len > 1e-6 ? [off[0] / len, off[1] / len] : [1, 0];
  const sinEl = L.y, cosEl = Math.sqrt(Math.max(0, 1 - L.y * L.y));
  const shapes = [];
  for (const c of casters) {
    const [x, , z] = c.at;
    if (c.kind === 'box') {
      shapes.push(swept(x, z, c.hx, c.hz, [off[0] * c.h0, off[1] * c.h0], [off[0] * c.h1, off[1] * c.h1], S.boxDark, S.edge));
      continue;
    }
    const [b0, b1] = S.crown[c.id] ?? S.crown.other;
    const bottom = b0 * c.height, top = b1 * c.height;
    const hc = (bottom + top) / 2, rv = (top - bottom) / 2, r = c.radius;
    // An upright ellipsoid's shadow on flat ground: as wide as the crown, longer along the sun's way.
    const along = Math.hypot(r * sinEl, rv * cosEl) / Math.max(sinEl, 0.05);
    shapes.push(ellipse(x + off[0] * hc, z + off[1] * hc, dir[0], dir[1], along, r, S.crownDark, S.soft));
    if (bottom > 0.3) {
      // A trunk below the crown: a narrow shadow from its foot to the crown's, and a dark spot at its foot.
      const tr = Math.max(0.08, S.trunk.radius * c.height);
      shapes.push(swept(x, z, tr, tr, [0, 0], [off[0] * bottom, off[1] * bottom], S.trunk.dark, tr));
      shapes.push(ellipse(x, z, 1, 0, S.contact.radius, S.contact.radius, S.contact.dark, 0.8));
    }
  }
  return shapes;
}

/**
 * Paints `shapes` into a top-down map: one byte a texel (the shadow's darkness, the darkest shape
 * wins, as shadows do not add up). Returns { texture, rect: [x0, z0, 1/width, 1/depth], size } or null.
 */
function paintMap(shapes, texel, maxSize) {
  if (!shapes.length) return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const s of shapes) {
    x0 = Math.min(x0, s.box[0]); z0 = Math.min(z0, s.box[1]);
    x1 = Math.max(x1, s.box[2]); z1 = Math.max(z1, s.box[3]);
  }
  x0 -= texel; z0 -= texel; x1 += texel; z1 += texel;
  const w = Math.max(2, Math.min(maxSize, Math.ceil((x1 - x0) / texel)));
  const h = Math.max(2, Math.min(maxSize, Math.ceil((z1 - z0) / texel)));
  const sx = (x1 - x0) / w, sz = (z1 - z0) / h;
  const data = new Uint8Array(w * h);
  for (const s of shapes) {
    const i0 = Math.max(0, Math.floor((s.box[0] - x0) / sx)), i1 = Math.min(w - 1, Math.ceil((s.box[2] - x0) / sx));
    const j0 = Math.max(0, Math.floor((s.box[1] - z0) / sz)), j1 = Math.min(h - 1, Math.ceil((s.box[3] - z0) / sz));
    for (let j = j0; j <= j1; j++) {
      const z = z0 + (j + 0.5) * sz;
      for (let i = i0; i <= i1; i++) {
        const v = s.at(x0 + (i + 0.5) * sx, z);
        if (v <= 0) continue;
        const k = j * w + i, b = Math.round(v * 255);
        if (b > data[k]) data[k] = b;
      }
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  texture.unpackAlignment = 1;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return { texture, rect: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)), size: [w, h], texel: +Math.max(sx, sz).toFixed(3) };
}

// --- The shader patches ----------------------------------------------------------------------------

const SHADOW_GLSL = /* glsl */ `
uniform sampler2D blendShadowNear;
uniform sampler2D blendShadowFar;
uniform vec4 blendRectNear;
uniform vec4 blendRectFar;
varying vec2 vBlendXZ;
float blendShadowIn( sampler2D map, vec4 rect, vec2 xz ) {
  vec2 uv = ( xz - rect.xy ) * rect.zw;
  if ( uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0 ) return 0.0;
  return texture2D( map, uv ).r;
}
float blendShadowAt( vec2 xz ) {
  return max( blendShadowIn( blendShadowNear, blendRectNear, xz ), blendShadowIn( blendShadowFar, blendRectFar, xz ) );
}`;

const BOUNCE_GLSL = /* glsl */ `
uniform vec3 blendBounceSky;
uniform vec3 blendBounceGround;
uniform float blendBounceOn;
#if NUM_HEMI_LIGHTS > 0
vec3 blendBounce( const in HemisphereLight hemi, const in vec3 n ) {
  vec3 room = getHemisphereLightIrradiance( hemi, n );
  const vec3 Y = vec3( 0.2126, 0.7152, 0.0722 );
  float w = 0.5 * dot( n, hemi.direction ) + 0.5;
  vec3 outside = mix( dot( hemi.groundColor, Y ) * blendBounceGround, dot( hemi.skyColor, Y ) * blendBounceSky, w );
  return mix( room, outside, blendBounceOn );
}
#endif`;

const HEMI_CALL = 'getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )';

/** Chains `patch(shader)` after any onBeforeCompile already on `m`, and keys its program by `tag`. */
function chain(m, tag, patch) {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    before?.call(m, shader, renderer);
    patch(shader);
  };
  m.customProgramCacheKey = () => `${key.call(m)}|${tag}`;
  m.needsUpdate = true;
}

const WORLD_XZ_VERTEX = /* glsl */ `
  {
    vec4 blendP = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
    blendP = instanceMatrix * blendP;
    #endif
    vBlendXZ = ( modelMatrix * blendP ).xz;
  }`;

/** A built-in lit material (toon, standard) on the ground: shadows take part of its direct light. */
function shadeToon(m, uniforms, { up }) {
  if (m.userData.blendShadow) return false;
  m.userData.blendShadow = true;
  const [u0, u1] = BLEND.shadows.up;
  chain(m, `shadow${up ? 'Up' : ''}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBlendXZ;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${WORLD_XZ_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float blendShade;\n${SHADOW_GLSL}`)
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
  {
    float blendS = blendShade * blendShadowAt( vBlendXZ );
    ${up ? `blendS *= smoothstep( ${u0.toFixed(3)}, ${u1.toFixed(3)}, dot( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) );` : ''}
    reflectedLight.directDiffuse *= 1.0 - blendS;
  }`,
      );
  });
  return true;
}

/** A cel ShaderMaterial (the far bank's grass blades, celFoliage.js): shadows take part of its shade. */
function shadeCel(m, uniforms) {
  if (m.userData.blendShadow || !/float shade = [^;]*;/.test(m.fragmentShader)) return false;
  m.userData.blendShadow = true;
  chain(m, 'shadowCel', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec2 vBlendXZ;\nvoid main() {')
      .replace(/(gl_Position = [^;]*;)/, `$1\n  vBlendXZ = ( modelMatrix * instanceMatrix * vec4( position, 1.0 ) ).xz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform float blendCel;\n${SHADOW_GLSL}\nvoid main() {`)
      .replace(/(float shade = [^;]*;)/, '$1\n        shade *= 1.0 - blendCel * blendShadowAt( vBlendXZ );');
  });
  return true;
}

/** A built-in lit material outside: its hemisphere (bounce) light becomes the outside's. */
function bounceOutside(m, uniforms) {
  if (m.userData.blendBounce || m.isShaderMaterial) return false;
  if (!(m.isMeshToonMaterial || m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return false;
  m.userData.blendBounce = true;
  chain(m, 'bounce', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${BOUNCE_GLSL}`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(HEMI_CALL, 'blendBounce( hemisphereLights[ i ], geometryNormal )'));
  });
  return true;
}

/** A colour of unit luminance (linear), `amount` of the way from white to `c`'s hue. */
function tintOf(c, amount) {
  const Y = (v) => 0.2126 * v.r + 0.7152 * v.g + 0.0722 * v.b;
  const hue = c.clone().multiplyScalar(1 / Math.max(1e-4, Y(c)));
  const t = new THREE.Color(1, 1, 1).lerp(hue, amount);
  return t.multiplyScalar(1 / Y(t));
}

// --- Applying it ---------------------------------------------------------------------------------

/**
 * Applies the blend to the outside, once, after the scene is made (scene/index.js).
 *   casters    the shadow casters (see shadowShapes)
 *   ground     { toon: [materials], toonUp: [materials], cel: [materials] }: what takes the shadows
 *              (toonUp: only faces turned up)
 *   roots      the outside's roots, whose lit materials take the outside's bounce
 *   materials  more lit materials outside (the house's outside), for the bounce
 *   lawn       the lawn's colour: the green the bounce brings up from below
 *   toSun      the direction to the sun (world)
 *   look       the Look switches (loadLook)
 * Returns { stats, set(look), dispose() }: set switches shadows and bounce at once.
 */
export function applyBlend({ casters, ground, roots, materials = [], lawn, toSun, look }) {
  const S = BLEND.shadows;
  const shapes = shadowShapes(casters, toSun);
  const centre = [(PLAN.room.x0 + PLAN.room.x1) / 2, (PLAN.room.z0 + PLAN.room.z1) / 2];
  const isNear = (s) => Math.hypot(s.cx - centre[0], s.cz - centre[1]) < S.near.within;
  const near = paintMap(shapes.filter(isNear), S.near.texel, S.maxSize);
  const far = paintMap(shapes.filter((s) => !isNear(s)), S.far.texel, S.maxSize);
  const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
  none.unpackAlignment = 1;
  none.needsUpdate = true;
  const empty = new THREE.Vector4(0, 0, 0, 0); // uv stays 0: outside the map
  const shadowUniforms = {
    blendShadowNear: { value: near?.texture ?? none },
    blendShadowFar: { value: far?.texture ?? none },
    blendRectNear: { value: near?.rect ?? empty },
    blendRectFar: { value: far?.rect ?? empty },
    blendShade: { value: 0 },
    blendCel: { value: 0 },
  };
  const B = BLEND.bounce;
  const bounceUniforms = {
    blendBounceSky: { value: tintOf(new THREE.Color(B.sky), B.skyAmount) },
    blendBounceGround: { value: tintOf(lawn ?? new THREE.Color(OUTSIDE_THEME.fur.ground.lawn), B.groundAmount) },
    blendBounceOn: { value: 0 },
  };

  const stats = { casters: casters.length, shapes: shapes.length, near: near && { size: near.size, texel: near.texel }, far: far && { size: far.size, texel: far.texel }, shadowed: 0, bounced: 0 };
  for (const m of ground.toonUp ?? []) stats.shadowed += shadeToon(m, shadowUniforms, { up: true }) ? 1 : 0;
  for (const m of ground.toon ?? []) stats.shadowed += shadeToon(m, shadowUniforms, { up: false }) ? 1 : 0;
  for (const m of ground.cel ?? []) stats.shadowed += shadeCel(m, shadowUniforms) ? 1 : 0;
  const lit = new Set(materials);
  for (const root of roots) root?.traverse((o) => o.isMesh && [o.material].flat().forEach((m) => m && lit.add(m)));
  for (const m of lit) stats.bounced += bounceOutside(m, bounceUniforms) ? 1 : 0;

  const set = (l) => {
    shadowUniforms.blendShade.value = l.shadows ? S.toon : 0;
    shadowUniforms.blendCel.value = l.shadows ? S.cel : 0;
    bounceUniforms.blendBounceOn.value = l.bounce ? 1 : 0;
  };
  set(look);
  return {
    stats,
    set,
    dispose() {
      near?.texture.dispose();
      far?.texture.dispose();
      none.dispose();
    },
  };
}
