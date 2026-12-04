// The blend: what ties the outside's parts into one painting, beside the colour mix (mix.js), and
// the switches of the Look panel (components/interior/LookPanel.svelte). Every blend setting is
// here. The user's picks from the blend list (2026-12-04): shadows under things and bounce light;
// in-between tones later, in a file of their own.
//
//   shadows  A soft painted shadow on the ground under each tree, bush, hedge and bench outside,
//            leaning away from the sun, the way a painter grounds things. The sun's shadow map
//            covers the room only; a real one outside would draw about 17M triangles a frame.
//            The shapes are painted once, at load, into two top-down maps (near the house and
//            everything else), and the ground's paint reads them by its own x, z: on the toon
//            ground a shadow takes away part of the direct light, on the far bank's grass blades
//            part of the cel shade, so each falls to its own shadow colour. The railing at the
//            water is too fine for a map (2 cm bars) and the steps stand on a slope (a flat map
//            would shade their own treads): the ground's shader traces those two along the sun's
//            ray, and paints a soft dark band where the street meets its kerb, its grass and the
//            steps, so the street sits down instead of looking pasted on.
//   bounce   The outside's bounce light. Outside things were lit by the room's bounce (stage/lights.js:
//            warm white from above, brown from the floor), which is wrong out there. Outside, faces
//            looking down take a little of the lawn's green and faces looking up a little of the
//            sky's blue, at the room bounce's own brightness, so the exposure does not move.
// One outline outside was measured and dropped (2026-12-04, the user: far away, no lines needed).
//
// Nothing here touches the room: only the outside's materials are patched. All values are design
// choices, tuned in the window and street shots.

import * as THREE from 'three';
import { sceneOptions } from '../../utils/urlOptions.js';
import { OUTSIDE_THEME } from './themes/index.js';
import { PLAN } from './world/plan.js';

// --- The Look panel's switches -------------------------------------------------------------------

/**
 * Each switch: its label, a line on what it does and whether changing it reloads the page (the
 * mix changes colours once, at load).
 */
export const LOOK = {
  mix: { label: 'Colour mix', note: 'One light and stronger colours outside (mix.js).', reload: true },
  shadows: { label: 'Shadows under things', note: 'Shadows under trees, bushes, hedges, benches and the railing.' },
  bounce: { label: 'Bounce light', note: 'Green from the grass below, sky blue from above.' },
  tones: { label: 'In-between tones', note: 'Lighter tops on trees and bushes (tones.js).' },
};
const STORE = 'keringkam.look';
const KEYS = Object.keys(LOOK);

/**
 * The switches: all on, as saved in this browser. For captures,
 * ?mix=off and ?blend=none | on | shadows,bounce (the blend switches named are on, the rest off)
 * win over the saved ones without saving.
 */
export function loadLook() {
  const look = Object.fromEntries(KEYS.map((k) => [k, true]));
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}');
    for (const k of KEYS) if (typeof saved[k] === 'boolean') look[k] = saved[k];
  } catch {
    // storage blocked or not there (tools under Node): the defaults
  }
  const p = sceneOptions();
  if (p.get('mix') === 'off') look.mix = false;
  const blend = p.get('blend');
  if (blend != null) {
    const on = new Set(blend.split(','));
    for (const k of KEYS) if (k !== 'mix') look[k] = blend === 'on' || on.has(k);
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
    railing: { dark: 1, soft: 0.01 }, // the railing's traced shadow: darkness (solid iron), and its edge's blur per m of the sun's ray (the sun's disc: about 0.009)
    steps: { dark: 1, soft: 0.02 }, // the steps' traced shadow: darkness (solid concrete), and its edge's blur, m (at least 1.5 px)
    // The soft band where the ground meets something (riverside/waterfront.js nearEdges): how wide
    // it is (m) and how dark at the edge; it fades out across its width.
    edges: { kerb: { width: 0.35, dark: 0.6 }, verge: { width: 0.3, dark: 0.45 }, steps: { width: 0.25, dark: 0.55 } },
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
 * A soft band beside the edge a-b ([x, z]) on its `side` (unit [x, z]): darkest at the edge, fading
 * over `width` m, as the traced edges (edgesShadow) but painted.
 */
function band(a, b, side, width, dark) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const xs = [a[0], b[0], a[0] + side[0] * width, b[0] + side[0] * width], zs = [a[1], b[1], a[1] + side[1] * width, b[1] + side[1] * width];
  return {
    cx: (a[0] + b[0]) / 2, cz: (a[1] + b[1]) / 2,
    box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
    at(x, z) {
      const dx = x - a[0], dz = z - a[1];
      const t = dx * u[0] + dz * u[1], n = dx * side[0] + dz * side[1];
      if (t < -0.02 || t > len + 0.02 || n < 0 || n > width) return 0; // the ends overlap a little: no seams at the bends
      const k = 1 - n / width;
      return dark * k * k;
    },
  };
}

/**
 * The shadow shapes of `casters` under the sun `toSun` (world, towards the sun). A caster is
 *   { kind: 'plant', id, at: [x, y, z], height, radius }  a tree or bush (its crown), or
 *   { kind: 'box', at: [x, y, z], hx, hz, h0, h1 }        a footprint between heights h0 and h1 (a bench, a hedge).
 *   { kind: 'band', name, a, b, side }                    a soft band beside an edge (BLEND.shadows.edges[name]).
 *   { kind: 'railing' | 'steps' | 'edge', ... }           not painted: traced (tracedShadows).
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
    if (c.kind === 'band') {
      const E = S.edges[c.name];
      if (E) shapes.push(band(c.a, c.b, c.side, E.width, E.dark));
      continue;
    }
    if (c.kind !== 'plant' && c.kind !== 'box') continue; // traced in the ground's shader (tracedShadows)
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

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(5)));

/**
 * The railing's shadow (riverside/waterfront.js nearRailing: a straight run along x), traced in
 * the ground's shader: its bars are 2 cm wide, finer than the near map's texels. The sun's ray
 * from a ground point meets the railing's plane at a place s along it and a height h above the
 * kerb, and the railing's elevation there (posts, rails, the lattice's bars and circles) says how
 * much of the ray is blocked. Each part's box is widened by its depth seen along the ray, and the
 * edges are box-filtered over the pixel (fwidth) and blurred a little with the ray's length, so
 * the pattern neither shimmers nor turns hard far from the bars. Returns GLSL for
 * blendRailAt(world position), or '' when the sun is on the house's side (the shadow then falls
 * on the water).
 */
function railingShadow(r, L) {
  if (!r || L.z > -0.05) return '';
  const R = r.R, S = BLEND.shadows.railing;
  const kx = L.x / L.z, ky = L.y / L.z; // per m inland: along the railing, and up it (ky < 0)
  const wide = (half, depthHalf, k) => half + depthHalf * Math.abs(k); // a box's half size seen along the ray
  const post = wide(R.post / 2, R.post / 2, kx), foot = wide(R.foot[0] / 2, R.foot[0] / 2, kx), cap = wide(R.cap[0] / 2, R.cap[0] / 2, kx), knob = wide(R.knob / 2, R.knob / 2, kx);
  const top = R.height + R.cap[1] + R.knob;
  const reach = (top + wide(R.knob / 2, R.knob / 2, ky) + 0.1) / Math.abs(ky); // m inland the shadow can reach
  const rail = (y, th) => [y - wide(th / 2, th / 2, ky), y + wide(th / 2, th / 2, ky)];
  const [t0, t1] = rail(R.height - R.topRail / 2, R.topRail), [b0, b1] = rail(R.bottomRail[0], R.bottomRail[1]);
  const [y0, y1] = R.panel, ym = (y0 + y1) / 2, sp = R.spacing, bar = R.bar / 2;
  const hz = (y, half, k) => [y - wide(half, half, k), y + wide(half, half, k)];
  const [c0, c1] = hz(R.height + R.cap[1] / 2, R.cap[1] / 2, ky), [k0, k1] = hz(R.height + R.cap[1] + R.knob / 2, R.knob / 2, ky);
  return /* glsl */ `
float blendBand( float u, float lo, float hi, float fw ) {
  return clamp( ( min( u + 0.5 * fw, hi ) - max( u - 0.5 * fw, lo ) ) / fw, 0.0, 1.0 );
}
float blendRing( vec2 p, vec2 c, float fw ) {
  return blendBand( length( p - c ) - ${f(R.ring)}, ${f(-bar)}, ${f(bar)}, fw );
}
float blendRailAt( vec3 p ) {
  float back = p.z - ${f(r.z)}; // m inland of the railing's plane
  float s = p.x - ${f(r.x0)} - back * ${f(kx)}; // where the ray meets it: m from the first post
  float h = p.y - ${f(r.base)} - back * ${f(ky)}; // and how high above the kerb
  float fs = max( fwidth( s ), 1e-5 ), fh = max( fwidth( h ), 1e-5 ); // before any branch
  if ( back <= 0.0 || back > ${f(reach)} || h < 0.0 || s < -0.2 || s > ${f(r.x1 - r.x0 + 0.2)} ) return 0.0;
  float blur = ${f(S.soft / Math.abs(L.z))} * back; // the ray's length times the sun disc's blur
  fs = max( fs, blur );
  fh = max( fh, blur );
  float sp = s - ${f(sp)} * floor( s / ${f(sp)} + 0.5 ); // from the nearest post's middle
  float c = blendBand( sp, ${f(-post)}, ${f(post)}, fs ) * blendBand( h, -1.0, ${f(R.height)}, fh );
  c = max( c, blendBand( sp, ${f(-foot)}, ${f(foot)}, fs ) * blendBand( h, -1.0, ${f(R.foot[1])}, fh ) );
  c = max( c, blendBand( sp, ${f(-cap)}, ${f(cap)}, fs ) * blendBand( h, ${f(c0)}, ${f(c1)}, fh ) );
  c = max( c, blendBand( sp, ${f(-knob)}, ${f(knob)}, fs ) * blendBand( h, ${f(k0)}, ${f(k1)}, fh ) );
  float run = blendBand( s, 0.0, ${f(r.x1 - r.x0)}, fs ); // the rails and lattice: between the first and last posts
  c = max( c, run * blendBand( h, ${f(t0)}, ${f(t1)}, fh ) );
  c = max( c, run * blendBand( h, ${f(b0)}, ${f(b1)}, fh ) );
  float sb = s - ${f(sp)} * floor( s / ${f(sp)} ); // within the bay
  float bay = run * blendBand( sb, ${f(R.post / 2)}, ${f(sp - R.post / 2)}, fs );
  float panel = run * blendBand( h, ${f(y0)}, ${f(y1)}, fh );
  c = max( c, bay * max( blendBand( h, ${f(y0 - bar)}, ${f(y0 + bar)}, fh ), max( blendBand( h, ${f(y1 - bar)}, ${f(y1 + bar)}, fh ), blendBand( h, ${f(ym - bar)}, ${f(ym + bar)}, fh ) ) ) );
  c = max( c, panel * max( blendBand( sb, ${f(sp * 0.25 - bar)}, ${f(sp * 0.25 + bar)}, fs ), max( blendBand( sb, ${f(sp * 0.5 - bar)}, ${f(sp * 0.5 + bar)}, fs ), blendBand( sb, ${f(sp * 0.75 - bar)}, ${f(sp * 0.75 + bar)}, fs ) ) ) );
  vec2 q = vec2( sb, h );
  float fr = max( fs, fh );
  float rings = max( blendRing( q, vec2( ${f(sp * 0.25)}, ${f(ym)} ), fr ), blendRing( q, vec2( ${f(sp * 0.75)}, ${f(ym)} ), fr ) );
  rings = max( rings, blendRing( q, vec2( ${f(sp * 0.5)}, ${f(y0)} ), fr ) * blendBand( h, ${f(y0)}, 9.0, fh ) );
  rings = max( rings, blendRing( q, vec2( ${f(sp * 0.5)}, ${f(y1)} ), fr ) * blendBand( h, -9.0, ${f(y1)}, fh ) );
  c = max( c, run * rings );
  return ${f(S.dark)} * c;
}`;
}

const vec3 = (v) => `vec3( ${v.map(f).join(', ')} )`;

/**
 * The steps' shadow (riverside/waterfront.js nearStepBoxes): the sun's ray from each ground point
 * near them is tested against their boxes, so a side wall shades its treads and the grass slope
 * beside it, and no tread shades itself (a flat map would). How far the ray runs inside a box
 * softens the edge over a pixel or two. Returns GLSL for blendStepsAt(world position), or ''.
 */
function stepsShadow(st, L) {
  if (!st?.boxes.length || Math.min(Math.abs(L.x), Math.abs(L.y), Math.abs(L.z)) < 1e-3) return '';
  const S = BLEND.shadows.steps, B = st.boxes, n = B.length;
  const lo = [0, 1, 2].map((k) => Math.min(...B.map((b) => b[k]))), hi = [3, 4, 5].map((k) => Math.max(...B.map((b) => b[k])));
  const fall = hi[1] - lo[1], off = [(-L.x / L.y) * fall, (-L.z / L.y) * fall]; // the farthest a shadow reaches
  const x0 = lo[0] + Math.min(0, off[0]), x1 = hi[0] + Math.max(0, off[0]), z0 = lo[2] + Math.min(0, off[1]), z1 = hi[2] + Math.max(0, off[1]);
  return /* glsl */ `
const vec3 blendBoxLo[ ${n} ] = vec3[ ${n} ]( ${B.map((b) => vec3(b.slice(0, 3))).join(', ')} );
const vec3 blendBoxHi[ ${n} ] = vec3[ ${n} ]( ${B.map((b) => vec3(b.slice(3))).join(', ')} );
float blendStepsAt( vec3 p ) {
  float soft = max( ${f(S.soft)}, 1.5 * length( fwidth( p ) ) ); // before any branch
  if ( p.x < ${f(x0)} || p.x > ${f(x1)} || p.z < ${f(z0)} || p.z > ${f(z1)} || p.y > ${f(hi[1])} ) return 0.0;
  const vec3 toSun = ${vec3([L.x, L.y, L.z])};
  vec3 o = p + toSun * 0.01; // just off the surface
  float c = 0.0;
  for ( int i = 0; i < ${n}; i++ ) {
    vec3 t0 = ( blendBoxLo[ i ] - o ) / toSun, t1 = ( blendBoxHi[ i ] - o ) / toSun;
    vec3 tn = min( t0, t1 ), tf = max( t0, t1 );
    float a = max( max( tn.x, tn.y ), max( tn.z, 0.0 ) ), b = min( min( tf.x, tf.y ), tf.z );
    c = max( c, clamp( ( b - a ) / soft, 0.0, 1.0 ) ); // the ray's run inside the box
  }
  return ${f(S.dark)} * c;
}`;
}

/**
 * The soft bands where the ground meets something (riverside/waterfront.js nearEdges): darkest at
 * the edge, fading over the band's width on its shaded side, with short soft ends. Returns GLSL
 * for blendEdgesAt(world x, z), or ''.
 */
function edgesShadow(edges) {
  const E = BLEND.shadows.edges;
  const list = edges.filter((e) => E[e.name]);
  if (!list.length) return '';
  const pad = Math.max(...list.map((e) => E[e.name].width));
  const xs = list.flatMap((e) => [e.a[0], e.b[0]]), zs = list.flatMap((e) => [e.a[1], e.b[1]]);
  const body = list.map((e) => {
    const { width, dark } = E[e.name];
    const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), u = [(e.b[0] - e.a[0]) / len, (e.b[1] - e.a[1]) / len];
    return `  d = xz - vec2( ${f(e.a[0])}, ${f(e.a[1])} );
  t = dot( d, vec2( ${f(u[0])}, ${f(u[1])} ) );
  k = clamp( 1.0 - dot( d, vec2( ${f(e.side[0])}, ${f(e.side[1])} ) ) / ${f(width)}, 0.0, 1.0 ) * step( 0.0, dot( d, vec2( ${f(e.side[0])}, ${f(e.side[1])} ) ) );
  c = max( c, ${f(dark)} * k * k * smoothstep( 0.0, 0.08, t ) * smoothstep( 0.0, 0.08, ${f(len)} - t ) );`;
  });
  return /* glsl */ `
float blendEdgesAt( vec2 xz ) {
  if ( xz.x < ${f(Math.min(...xs) - pad)} || xz.x > ${f(Math.max(...xs) + pad)} || xz.y < ${f(Math.min(...zs) - pad)} || xz.y > ${f(Math.max(...zs) + pad)} ) return 0.0;
  vec2 d;
  float t, k, c = 0.0;
${body.join('\n')}
  return c;
}`;
}

/**
 * The traced shadows (railing, steps, edges) of `casters` under the sun `toSun`: GLSL for
 * blendTracedAt(world position), or '' when there are none.
 */
function tracedShadows(casters, toSun) {
  const L = toSun.clone().normalize();
  const parts = [
    [railingShadow(casters.find((c) => c.kind === 'railing'), L), 'blendRailAt( p )'],
    [stepsShadow(casters.find((c) => c.kind === 'steps'), L), 'blendStepsAt( p )'],
    [edgesShadow(casters.filter((c) => c.kind === 'edge')), 'blendEdgesAt( p.xz )'],
  ].filter(([glsl]) => glsl);
  if (!parts.length) return { glsl: '', parts: [] };
  return {
    glsl: `${parts.map(([glsl]) => glsl).join('\n')}
float blendTracedAt( vec3 p ) {
  float c = 0.0;
${parts.map(([, call]) => `  c = max( c, ${call} );`).join('\n')}
  return c;
}`,
    parts: parts.map(([, call]) => call.slice(5, call.indexOf('At'))),
  };
}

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

const WORLD_VERTEX = /* glsl */ `
  {
    vec4 blendP = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
    blendP = instanceMatrix * blendP;
    #endif
    blendP = modelMatrix * blendP;
    vBlendXZ = blendP.xz;
    vBlendY = blendP.y;
  }`;

/**
 * A built-in lit material (toon, standard) on the ground: shadows take part of its direct light.
 * `traced`: the traced shadows' GLSL (tracedShadows), or ''.
 */
function shadeToon(m, uniforms, { up, traced }) {
  if (m.userData.blendShadow) return false;
  m.userData.blendShadow = true;
  const [u0, u1] = BLEND.shadows.up;
  chain(m, `shadow${up ? 'Up' : ''}${traced ? 'Traced' : ''}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBlendXZ;\nvarying float vBlendY;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${WORLD_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float blendShade;\nvarying float vBlendY;\n${SHADOW_GLSL}\n${traced}`)
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
  {
    float blendS = blendShade * ${traced ? 'max( blendShadowAt( vBlendXZ ), blendTracedAt( vec3( vBlendXZ.x, vBlendY, vBlendXZ.y ) ) )' : 'blendShadowAt( vBlendXZ )'};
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

  const traced = tracedShadows(casters, toSun);
  const stats = { casters: casters.length, shapes: shapes.length, near: near && { size: near.size, texel: near.texel }, far: far && { size: far.size, texel: far.texel }, traced: traced.parts, shadowed: 0, bounced: 0 };
  for (const m of ground.toonUp ?? []) stats.shadowed += shadeToon(m, shadowUniforms, { up: true, traced: traced.glsl }) ? 1 : 0;
  for (const m of ground.toon ?? []) stats.shadowed += shadeToon(m, shadowUniforms, { up: false, traced: '' }) ? 1 : 0;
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
