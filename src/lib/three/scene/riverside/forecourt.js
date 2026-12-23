// The Assembly's river front on the far bank's embankment (pass e7): a wide stepped slope (the
// musical fountain's cascade) with a pattern of pointed arches, white stepped planters with
// flowers and narrow stairs at its sides, a white lattice plinth at the top with the building's
// name, and three flagpoles behind it.
//
// Reference: the photo "Sarawak State Assembly Building.jpg" by Horatio Wong, CC BY-SA 4.0
// (https://commons.wikimedia.org/wiki/File:Sarawak_State_Assembly_Building.jpg; not in the repo),
// chosen by the user over their own generated renders. The fountain being in front of the
// building is sourced (https://commons.wikimedia.org/wiki/File:Darul_Hana_musical_fountain_in_front_of_the_state_assembly_building.jpg).
// Every size here is an estimate read off that photo, or a design choice to fit the window shot:
// none is survey data. The real cascade is wider; here it is sized so that the window frame shows
// most of it (the frame sees about 26 m of the embankment), and it stands left of the building's
// axis for the same reason. It lies on the embankment's slope (banks.js, SITE.far foot..crest),
// which is straight where it is built, so the slope's height depends on the offset only.
// Writes slots 'paint', 'blade' (the planters' leaves and flowers, two-sided) and 'flag' (the flags:
// two-sided, they move in the wind: scene/wind/).

import { createContract } from './contract.js';
import { SITE, WINDOW_EYE, sampleLine, rgbTable } from '../world/site.js';
import { OUTSIDE_THEME } from '../themes/index.js';
import { lerp } from '../../../utils/vec3.js';
import { mulberry32, range } from '../../../utils/rng.js';
import { letterQuads } from './signLetters.js';
import { WIND } from './water.js';

export const FORECOURT = {
  from: 4, // x of the waterline where the left planter starts: the embankment is full height from here (SITE.far.lawnFrom)
  line: 21, // widths are measured along the line this far inland (m)
  // across the bank, left to right: planter, stair, cheek wall, cascade, cheek, stair, planter (m)
  widths: { planter: 3.5, stair: 1.6, cheek: 0.5, cascade: 22 },
  // arches: slim and pointed, like the arcade (photo); spring and apex: of the slope's depth; line: the pale
  // lines' width; run: m along the bank per piece of step
  cascade: {
    tiers: 12,
    arches: 6,
    spring: 0.3,
    apex: 0.95,
    line: 0.22,
    run: 2.2,
    lift: 0.03,
    raise: 0.015,
    cheek: 0.45,
  },
  // rim: the white edge round each bed (width, height above the soil); the bed's plants are `leaves` flat
  // leaves and `flowers` flowers (their length and width) over a low mound `mound` m high
  planter: {
    steps: 3,
    height: 0.6,
    rim: [0.22, 0.14],
    mound: 0.55,
    leaves: 190,
    leaf: [0.5, 0.27],
    flowers: 60,
    flower: [0.3, 0.26],
  },
  stair: { steps: 18 },
  plinth: {
    width: 11.4,
    height: 2.5,
    depth: 0.8,
    offset: 27.6,
    cap: [0.12, 0.14], // the pale top edge: how far it stands out, its height
    lattice: { cell: 0.55, bar: 0.07 }, // diamonds round the name
    sign: { width: 10.2, height: 1.75, lift: 0.6 },
  },
  // The name in real letters (signLetters.js), one size a line: width, height, from one to the next, stroke (m).
  letters: {
    lines: ['DEWAN UNDANGAN NEGERI', 'SARAWAK'],
    size: [0.33, 0.6],
    pitch: 0.475,
    stroke: 0.1,
    gap: 0.24,
  },
  // flag: m from the pole, m down it; droop: its foot drawn in by this share; grid: cells along it, rows down it (the wind waves them)
  flags: { count: 3, spacing: 3.2, offset: 29.5, height: 12, pole: 0.2, flag: [1.0, 1.6], droop: 0.35, grid: [8, 8] }, // the photo shows three, too small to identify: colours are a design choice
};

// Paint, as vertex colours (themes/outside.js).
export const FORECOURT_PAINT = rgbTable(OUTSIDE_THEME.forecourt);

const F = SITE.far;
const footY = F.roughY + 0.1; // banks.js: the path's level at the embankment's foot
/** Height of the built embankment's surface at an offset inland (banks.js cross-section where it is built). */
export const slopeAt = (o) =>
  o <= F.foot
    ? footY
    : o <= F.crest
      ? lerp(footY, F.crestY, (o - F.foot) / (F.crest - F.foot))
      : lerp(F.crestY, F.backY, (o - F.crest) / (F.back - F.crest));

/**
 * The river front's frame along the bank: dense stations of the far waterline, and `at(u, o)`,
 * the point `o` inland at `u` metres along the line `FORECOURT.line` inland from where it starts.
 * Shared with banks.js, which keeps its grass ticks out of the footprint.
 */
export function forecourtFrame(R = FORECOURT) {
  const st = sampleLine(SITE.farLine, { landOnLeft: false, step: () => 0.5 });
  const i0 = st.findIndex((s) => s.x >= R.from);
  const u = [0];
  for (let i = i0 + 1; i < st.length; i++) {
    const a = st[i - 1],
      b = st[i];
    u.push(
      u[u.length - 1] +
        Math.hypot(b.x + b.nx * R.line - a.x - a.nx * R.line, b.z + b.nz * R.line - a.z - a.nz * R.line),
    );
  }
  const W = R.widths,
    total = 2 * (W.planter + W.stair + W.cheek) + W.cascade;
  const frameAt = (uu) => {
    let k = 1;
    while (k < u.length - 1 && u[k] < uu) k++;
    const t = (uu - u[k - 1]) / (u[k] - u[k - 1]);
    const a = st[i0 + k - 1],
      b = st[i0 + k];
    const nx = lerp(a.nx, b.nx, t),
      nz = lerp(a.nz, b.nz, t),
      l = Math.hypot(nx, nz);
    return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), nx: nx / l, nz: nz / l };
  };
  const at = (uu, o, y = slopeAt(o)) => {
    const f = frameAt(uu);
    return [f.x + f.nx * o, y, f.z + f.nz * o];
  };
  const xEnd = frameAt(total).x;
  return { at, frameAt, total, xRange: [R.from, xEnd] };
}

/** The river front into `w` (slot 'paint'). Returns { contract, stats }. */
export function buildForecourt(w, R = FORECOURT) {
  const C = FORECOURT_PAINT;
  const { at, frameAt, total, xRange } = forecourtFrame(R);
  const W = R.widths;
  const stats = {
    width: +total.toFixed(1),
    xRange: xRange.map((v) => +v.toFixed(1)),
    quads: 0,
    pale: 0,
    leaves: 0,
    flipped: 0,
  };
  const contract = createContract('river front');

  // A quad that faces `want` (a direction, or 'up'): flipped if its winding says otherwise.
  const face = (a, b, c, d, colour, want) => {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const d0 = want === 'up' ? n[1] : n[0] * want[0] + n[1] * want[1] + n[2] * want[2];
    if (d0 < 0) {
      w.quad('paint', d, c, b, a, colour);
      stats.flipped++;
    } else w.quad('paint', a, b, c, d, colour);
    stats.quads++;
  };
  // A block over [u0, u1] x [o0, o1] from yb up to its top (a number, or (u, o) => y); its sides face out.
  const block = (u0, u1, o0, o1, yb, top, colour, sideColour = colour) => {
    const yt = typeof top === 'function' ? top : () => top;
    const T = (u, o) => at(u, o, yt(u, o)),
      B = (u, o) => at(u, o, yb);
    const mid = at((u0 + u1) / 2, (o0 + o1) / 2, 0);
    const out = (p) => [p[0] - mid[0], 0, p[2] - mid[2]];
    face(T(u0, o0), T(u1, o0), T(u1, o1), T(u0, o1), colour, 'up');
    const side = (ua, oa, ub, ob) => {
      const p = at((ua + ub) / 2, (oa + ob) / 2, 0);
      face(B(ua, oa), B(ub, ob), T(ub, ob), T(ua, oa), sideColour, out(p));
    };
    side(u0, o0, u1, o0); // river side
    side(u1, o0, u1, o1);
    side(u1, o1, u0, o1);
    side(u0, o1, u0, o0);
  };

  // Across the bank: where each part starts.
  const uStair = W.planter,
    uCheek = uStair + W.stair,
    uCascade = uCheek + W.cheek,
    uCascadeEnd = uCascade + W.cascade;
  const uc = uCascade + W.cascade / 2;
  const K = R.cascade,
    depth = F.crest - F.foot,
    d = depth / K.tiers;
  const tierTop = (k) => slopeAt(F.foot + (k + 1) * d) + K.lift;

  // --- The cascade: tiers of tread and riser, cut in cells; pale cells draw the arches ----------
  const a = W.cascade / (2 * K.arches),
    vs = K.spring * depth,
    H = K.apex * depth - vs,
    Rr = (a * a + H * H) / (2 * a);
  /** An arch's half-width at v m up the slope: its legs below the spring, a point at the apex. */
  const archAt = (v) => {
    const rise = Math.min(H, Math.max(0, v - vs));
    return a - Rr + Math.sqrt(Rr * Rr - rise * rise);
  };
  const toRiver = (u) => {
    const f = frameAt(u);
    return [-f.nx, 0, -f.nz];
  };
  const runs = Math.max(1, Math.round(W.cascade / K.run));
  let paleArea = 0;
  for (let k = 0; k < K.tiers; k++) {
    const o0 = F.foot + k * d,
      o1 = o0 + d,
      y = tierTop(k),
      yLow = k ? tierTop(k - 1) : slopeAt(F.foot) - 0.05;
    for (let i = 0; i < runs; i++) {
      const u0 = uCascade + (i * W.cascade) / runs,
        u1 = uCascade + ((i + 1) * W.cascade) / runs;
      face(at(u0, o0, y), at(u1, o0, y), at(u1, o1, y), at(u0, o1, y), C.cascade, 'up');
      face(at(u0, o0, yLow), at(u1, o0, yLow), at(u1, o0, y), at(u0, o0, y), C.cascadeRiser, toRiver(u0));
    }
    // The arch lines, a hair (`raise`) off the steps. Over a tread they run straight away from the window
    // (`away`), and the risers take the rest of their slant: from there the treads are edge-on, and each line
    // still reads as one.
    const away = (u) => {
      const f = frameAt(u),
        [x, , z] = at(u, o0);
      const [ex, ez] = [x - WINDOW_EYE[0], z - WINDOW_EYE[2]];
      return (d * (ez * f.nx - ex * f.nz)) / (ex * f.nx + ez * f.nz); // m along the bank per tread
    };
    const rise = y - yLow,
      top = y + K.raise,
      f = o0 - K.raise;
    const halfAt = (kk) => archAt(Math.max(0, kk) * d); // its place on the tread of tier kk - 0.5
    const widthOf = (shift) => (K.line / 2) * Math.min(2.4, Math.hypot(1, shift / rise));
    for (let j = 0; j < K.arches; j++)
      for (const side of [-1, 1]) {
        // below the spring neighbours share a leg: drawn once; past the apex there is none
        if ((k + 0.5) * d > vs + H + d / 2 || (side < 0 && j > 0 && (k + 0.5) * d <= vs)) continue;
        const centre = uCascade + (2 * j + 1) * a;
        const [h0, h1, h2] = [halfAt(k - 0.5), halfAt(k + 0.5), halfAt(k + 1.5)];
        const [c1, turn] = [centre + side * h1, away(centre + side * h1)];
        const c0 = centre + side * h0 + (k ? turn : 0); // where the line over the tread below comes in
        const [w0, w1] = [widthOf(c1 - c0), widthOf(centre + side * h2 + turn - c1)];
        face(at(c0 - w0, f, yLow), at(c0 + w0, f, yLow), at(c1 + w1, f, top), at(c1 - w1, f, top), C.patternShade, toRiver(c0)); // prettier-ignore
        face(
          at(c1 - w1, f, top),
          at(c1 + w1, f, top),
          at(c1 + turn + w1, o1, top),
          at(c1 + turn - w1, o1, top),
          C.pattern,
          'up',
        );
        paleArea += 2 * w1 * d;
      }
  }
  stats.pale = +(paleArea / (W.cascade * depth)).toFixed(3);
  contract.range('cascade: rise per tier (m)', tierTop(1) - tierTop(0), 0.15, 0.4);
  contract.range('cascade: share of its treads under the arch lines', stats.pale, 0.05, 0.25);
  contract.max('cascade: highest tread above the crest (m)', tierTop(K.tiers - 1) - F.crestY, 0.1);

  // --- Cheek walls along both edges: one smooth slope each --------------------------------------
  for (const [u0, u1] of [
    [uCheek, uCascade],
    [uCascadeEnd, uCascadeEnd + W.cheek],
  ])
    block(
      u0,
      u1,
      F.foot,
      F.crest,
      slopeAt(F.foot) - 0.3,
      (u, o) => slopeAt(o) + d * 0.3 + K.cheek,
      C.white,
      C.whiteShade,
    );

  // --- Narrow stairs beside the cheeks, then the stepped planters with flowers --------------------
  const S = R.stair,
    ds = depth / S.steps;
  for (const [u0, u1] of [
    [uStair, uCheek],
    [uCascadeEnd + W.cheek, uCascadeEnd + W.cheek + W.stair],
  ]) {
    for (let k = 0; k < S.steps; k++) {
      const o0 = F.foot + k * ds,
        top = slopeAt(o0 + ds) + K.lift;
      block(u0, u1, o0, o0 + ds, slopeAt(o0) - 0.2, top, k % 2 ? C.white : C.whiteStep, C.whiteShade);
    }
  }
  stats.stair = { rise: +((F.crestY - footY) / S.steps).toFixed(3), tread: +ds.toFixed(2) };
  contract.range('side stairs: rise per step (m)', stats.stair.rise, 0.12, 0.2);
  const P = R.planter,
    dp = depth / P.steps;
  // A bed's plants: flat leaves with flowers among them over a low mound, each a four-cornered leaf shape,
  // shaded by the mound so the bed reads as one soft shape. Slot 'blade' (two-sided).
  const rand = mulberry32(823);
  const greens = [C.leaves, C.leavesLight, C.leavesDeep];
  const bed = (u0, u1, o0, o1, y) => {
    const n = P.leaves + P.flowers;
    for (let i = 0; i < n; i++) {
      const flower = i >= P.leaves;
      const s = range(rand, -0.94, 0.94),
        t = range(rand, -0.94, 0.94);
      const h = P.mound * (1 - s ** 4) * (1 - t ** 4) * range(rand, 0.75, 1.1) + (flower ? 0.08 : 0);
      const c = at(lerp(u0, u1, (s + 1) / 2), lerp(o0, o1, (t + 1) / 2), y + 0.03 + h);
      const f = frameAt(lerp(u0, u1, (s + 1) / 2));
      // the mound's own way up there: along the bank (the normal turned a quarter) and inland
      const lean = [-f.nz * s ** 3 * 0.8 + f.nx * t ** 3 * 0.8, 1, f.nx * s ** 3 * 0.8 + f.nz * t ** 3 * 0.8];
      const l = Math.hypot(...lean);
      const N = lean.map((v) => v / l);
      const a = rand() * Math.PI * 2,
        tip = range(rand, -0.35, 0.75); // how far it stands up
      const [L, B] = (flower ? P.flower : P.leaf).map((v) => (v / 2) * range(rand, 0.85, 1.2));
      const ax = [Math.cos(a) * L, tip * L, Math.sin(a) * L],
        bx = [-Math.sin(a) * B, 0, Math.cos(a) * B];
      const p = (i, j) => [0, 1, 2].map((m) => c[m] + ax[m] * i + bx[m] * j);
      const colour = flower ? (rand() < 0.6 ? C.flowers : C.flowersDeep) : greens[Math.floor(rand() * 3)];
      w.smoothTri('blade', [p(-1, 0), p(0.1, 1), p(1, 0)], [N, N, N], null, colour);
      w.smoothTri('blade', [p(-1, 0), p(1, 0), p(0.1, -1)], [N, N, N], null, colour);
      stats.leaves++;
    }
  };
  for (const [u0, u1] of [
    [0, uStair],
    [uCascadeEnd + W.cheek + W.stair, total],
  ]) {
    for (let k = 0; k < P.steps; k++) {
      const o0 = F.foot + k * dp,
        o1 = o0 + dp,
        top = slopeAt(o1) + P.height;
      const [rim, lip] = P.rim;
      block(u0, u1, o0, o1, slopeAt(o0) - 0.3, top, C.leavesDeep, C.whiteShade); // its top is the bed under the plants
      for (const [ua, ub, oa, ob] of [
        [u0, u1, o0, o0 + rim],
        [u0, u1, o1 - rim, o1],
        [u0, u0 + rim, o0 + rim, o1 - rim],
        [u1 - rim, u1, o0 + rim, o1 - rim],
      ])
        block(ua, ub, oa, ob, top - 0.02, top + lip, C.white);
      bed(u0 + rim, u1 - rim, o0 + rim, o1 - rim, top);
    }
  }

  // --- The plinth at the crest: a white lattice wall with the name panel in the middle -----------
  const Q = R.plinth,
    base = slopeAt(Q.offset) - 0.2,
    o0 = Q.offset,
    o1 = Q.offset + Q.depth;
  block(uc - Q.width / 2, uc + Q.width / 2, o0, o1, base, base + Q.height + 0.2, C.white, C.whiteShade);
  const [capOut, capH] = Q.cap;
  const plinthTop = base + Q.height + 0.2;
  block(
    uc - Q.width / 2 - capOut,
    uc + Q.width / 2 + capOut,
    o0 - capOut,
    o1 + capOut,
    plinthTop,
    plinthTop + capH,
    C.white,
  );
  // its river face, a hair in front: a lattice of diamonds round the plain panel with the name
  const front = o0 - 0.02;
  const onFront = (quad, lift, colour) =>
    face(...quad.map(([u, y]) => at(u, front - lift, y)), colour, toRiver(quad[0][0]));
  const signL = uc - Q.sign.width / 2,
    signR = uc + Q.sign.width / 2,
    signB = base + 0.2 + Q.sign.lift,
    signT = signB + Q.sign.height;
  const { cell, bar } = Q.lattice;
  const lattice = (u0, u1, y0, y1) => {
    const n = Math.max(1, Math.round((u1 - u0) / cell)),
      m = Math.max(1, Math.round((y1 - y0) / cell));
    const [cu, cy] = [(u1 - u0) / n, (y1 - y0) / m];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        // one bar a cell, turned the other way in the next: together they make diamonds
        const [ua, ub] = (i + j) % 2 ? [u0 + (i + 1) * cu, u0 + i * cu] : [u0 + i * cu, u0 + (i + 1) * cu];
        const ya = y0 + j * cy;
        onFront([[ua - bar / 2, ya], [ua + bar / 2, ya], [ub + bar / 2, ya + cy], [ub - bar / 2, ya + cy]], 0, C.lattice); // prettier-ignore
      }
  };
  lattice(uc - Q.width / 2 + bar, signL, base + 0.25, plinthTop - 0.05);
  lattice(signR, uc + Q.width / 2 - bar, base + 0.25, plinthTop - 0.05);
  lattice(signL, signR, base + 0.25, signB);
  // the name, centred, two lines
  const Lt = R.letters;
  const [gw, gh] = Lt.size;
  let glyphs = 0;
  Lt.lines.forEach((text, li) => {
    const y0 = signT - 0.15 - (li + 1) * gh - li * Lt.gap;
    const left = uc - (text.length * Lt.pitch) / 2;
    [...text].forEach((ch, k) => {
      if (ch === ' ') return;
      const u0 = left + k * Lt.pitch + (Lt.pitch - gw) / 2;
      const quads = letterQuads(ch, gw, gh, Lt.stroke);
      for (const quad of quads) onFront(quad.map(([x, y]) => [u0 + x, y0 + y]), 0.02, C.sign); // prettier-ignore
      if (quads.length) glyphs++;
    });
  });
  contract.is('name: letters drawn', glyphs, Lt.lines.join('').replace(/ /g, '').length);
  contract.max(
    'name: widest line within the panel (m)',
    Math.max(...Lt.lines.map((t) => t.length * Lt.pitch)) - Q.sign.width,
    0,
  );

  // --- Flagpoles behind the plinth, flags drooping downwind (the river's wind, water.js WIND):
  // the wind lifts them out and waves them (scene/wind/). Their own slot, drawn two-sided; uv:
  // 2 x the flag's number + s (s along it from the pole, 0 .. 1), t down it (0 .. 1). ------------
  const G = R.flags;
  const schemes = [
    [C.flagRed, C.flagWhite],
    [C.flagYellow, C.flagRed],
    [C.flagRed, C.flagWhite],
  ];
  const wl = Math.hypot(WIND.dir[0], WIND.dir[1]);
  const [wx, wz] = [WIND.dir[0] / wl, WIND.dir[1] / wl];
  const [cols, rows] = G.grid,
    bands = 4;
  for (let i = 0; i < G.count; i++) {
    const u = uc + (i - (G.count - 1) / 2) * G.spacing,
      y0 = slopeAt(G.offset) - 0.1;
    block(u - G.pole / 2, u + G.pole / 2, G.offset, G.offset + G.pole, y0, y0 + G.height, C.pole);
    const top = at(u, G.offset + G.pole / 2, y0 + G.height - 0.2);
    const [fw, fh] = G.flag,
      [c0, c1] = schemes[i % schemes.length];
    const p = (s, t) => [
      top[0] + wx * s * fw * (1 - G.droop * t),
      top[1] - t * fh,
      top[2] + wz * s * fw * (1 - G.droop * t),
    ];
    for (let r = 0; r < rows; r++) {
      const t0 = r / rows,
        t1 = (r + 1) / rows;
      const col = Math.floor((r * bands) / rows) % 2 ? c1 : c0; // four bands down it
      for (let k = 0; k < cols; k++) {
        const s0 = k / cols,
          s1 = (k + 1) / cols;
        w.quad('flag', p(s0, t0), p(s1, t0), p(s1, t1), p(s0, t1), col, [
          [2 * i + s0, t0],
          [2 * i + s1, t0],
          [2 * i + s1, t1],
          [2 * i + s0, t1],
        ]);
        stats.quads++;
      }
    }
  }

  // --- Checks -------------------------------------------------------------------------------------
  contract.range('total width along the bank (m)', total, 25, 45);
  contract.min('starts where the embankment is full height (waterline x)', xRange[0] - F.lawnFrom[1], 0);
  contract.max(
    'ends before the last station of the waterline (waterline x)',
    xRange[1] - SITE.farLine[SITE.farLine.length - 2][0],
    0,
  );
  const assemblyFront = SITE.assembly.z + 82; // ASSEMBLY.kiosks.rowZ: the kiosks' row in front of the building
  const far = at(uc, R.flags.offset + 1);
  contract.min('stands in front of the Assembly kiosks (m)', far[2] - assemblyFront, 10);
  stats.triangles = w.triangles().paint ?? 0;
  contract.range('triangles (river front)', (stats.quads + stats.leaves) * 2, 2000, 8000);
  return { contract: contract.assert(), stats };
}

/** Is a point of the far bank, given by its waterline x and offset inland, under the river front? */
export function underForecourt(xWater, offset, R = FORECOURT) {
  const { xRange } = FRAME ?? (FRAME = forecourtFrame(R));
  return (
    xWater >= xRange[0] - 0.5 && xWater <= xRange[1] + 0.5 && offset >= F.foot - 0.5 && offset <= R.flags.offset + 1
  );
}
let FRAME = null;
