// The settee, armchairs and tables (PLAN.settee, chairs, tables), and the check that their
// footprints do not overlap. Materials: wood, top. The carving is real relief: a meandering
// tendril (sulur) with flowers (bunga), as on Malay house carving; our own design, not a copy.

import * as THREE from 'three';
import { PLAN } from '../world/plan.js';
import { V, Q, ONE, M, roundedBoxWithGrainUVs } from './builder.js';
import {
  ss,
  join,
  loft,
  roundRect,
  smooth,
  bent,
  turned,
  sawn,
  slabEdge,
  stroke,
  leaf,
  boss,
  flower,
  tendril,
} from './shapes.js';
import { legProfile, postProfile, spindleProfile, finialProfile } from './turning.js';
import { SEAT } from './seat.js';

export { SEAT };

/** A sanded furniture part: a box with edges rounded by up to 6 mm (a quarter of its thinnest side). */
const part = (w, h, d) => roundedBoxWithGrainUVs(w, h, d, Math.min(0.006, Math.min(w, h, d) / 4));

/** Points of a curve y = f(x) from x0 to x1, for a sawn outline. */
const curveOf = (f, x0, x1, n) =>
  Array.from({ length: n + 1 }, (_, k) => x0 + ((x1 - x0) * k) / n).map((x) => [x, f(x)]);

/**
 * A front leg and what stands on it: a turned leg up to a square block (where the rails meet it),
 * and above the block, if `post` is given, a turned post up to that height.
 */
function legWithBlock(r, block, post = null) {
  const [y0, y1] = block;
  const side = r * 1.8;
  const parts = [turned(legProfile(r, y0)), part(side, y1 - y0, side).translate(0, (y0 + y1) / 2, 0)];
  if (post) parts.push(turned(postProfile(r * 0.84, post - y1)).translate(0, y1, 0));
  return join(parts);
}

/** How deep an apron hangs, at t = 0 (its middle) to 1 (its ends): a point, a hollow and a bracket. */
const apronDrop = (t) => 0.64 + 0.36 * ss(t, 0.7, 1) + 0.2 * Math.exp(-((t / 0.13) ** 2));

/** An apron `width` long and up to `depth` deep, hanging from y = 0, with a flower and tendrils if `carved`. */
function apron(width, depth, thick, carved) {
  const h = width / 2;
  const low = (x) => -depth * apronDrop(Math.abs(x) / h);
  const board = sawn([[h, 0], [-h, 0], ...curveOf(low, -h, h, 36)], thick);
  if (!carved) return [board];
  const mid = -depth * 0.37;
  const r = depth * 0.27;
  const relief = join([
    flower([0, mid], r, 0.005, { segs: 3 }),
    tendril({
      x0: r * 1.05,
      x1: h * 0.93,
      waves: Math.max(2, Math.round((h - r) / 0.062)),
      mid: (x) => mid - depth * 0.1 * ss(x / h, 0.75, 1),
      amp: () => depth * 0.21,
      width: 0.0032,
      height: 0.004,
      mirror: true,
      curlSegs: 9,
    }),
  ]).translate(0, 0, thick / 2);
  return [board, relief];
}

/**
 * The crest rail: a board with a swelling top (the settee's is wider and flatter), standing on
 * y = 0 in the x-y plane, front face towards +z: a bead under its top edge and, carved in the
 * middle, a flower with a tendril running out either way.
 */
function crestRail(width, ends, peak, settee) {
  const h = width / 2;
  const [from, to] = settee ? [0.5, 0.97] : [0.42, 0.97];
  const top = (x) => ends + (peak - ends) * (1 - ss(Math.abs(x) / h, from, to));
  const thick = 0.02;
  const face = thick / 2;
  const board = sawn([[-h, 0], [h, 0], ...curveOf(top, h, -h, 40)], thick, SEAT.crest.bevel);
  const bead = stroke(
    curveOf((x) => top(x) - 0.0125, -h + 0.012, h - 0.012, 36),
    { width: () => 0.0036, height: () => 0.0035 },
  );
  const y = peak * 0.44;
  const r = peak * 0.26;
  const reach = h - 0.03;
  const carving = join([
    flower([0, y], r, 0.006, { petals: 8, segs: 3 }),
    flower([0, y], r * 0.52, 0.0085, { petals: 6, segs: 3, turn: 0.3 }),
    tendril({
      x0: r * 1.02,
      x1: reach,
      waves: settee ? 7 : 3,
      mid: (x) => 0.006 + (top(x) - 0.018) * 0.47,
      amp: (x) => (top(x) - 0.024) * 0.42,
      width: 0.0042,
      height: 0.0055,
      mirror: true,
    }),
  ]);
  return [board, bead.translate(0, 0, face), carving.translate(0, 0, face)];
}

/**
 * The pierced panel of the back, w x h about the origin in the x-y plane: two straps that cross
 * and make a row of pointed windows, each with a flower, and a three-leafed bud in every gap.
 */
function piercedPanel(w, h) {
  const n = Math.round(w / (h * 1.02));
  const pitch = w / n;
  const parts = [];
  const back = 0.009; // the carving's thickness behind its ground
  const amp = h / 2 - 0.004;
  for (const s of [1, -1]) {
    const pts = curveOf((x) => s * amp * Math.sin((Math.PI * (x + w / 2)) / pitch), -w / 2, w / 2, n * 9);
    parts.push(
      stroke(pts, {
        width: () => 0.0068,
        height: () => 0.005,
        section: 'strap',
        // over and under by turns where they cross
        lift: (t) => 0.0014 * s * Math.cos(Math.PI * t * n),
        back,
      }),
    );
  }
  const r = Math.min(h, pitch) * 0.25;
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + (k + 0.5) * pitch;
    parts.push(flower([x, 0], r, 0.006));
    for (const s of [1, -1]) {
      parts.push(leaf([x, s * r * 0.9], (s * Math.PI) / 2, amp - r * 0.9, 0.0085, 0.005, { segs: 3, back }));
      parts.push(
        leaf([x + s * r * 0.9, 0], s > 0 ? 0 : Math.PI, pitch * 0.47 - r * 0.9, 0.0055, 0.005, { segs: 3, back }),
      );
    }
  }
  for (let k = 1; k < n; k++)
    for (const s of [1, -1]) {
      const at = [-w / 2 + k * pitch, (s * h) / 2];
      const down = (-s * Math.PI) / 2;
      parts.push(leaf(at, down, h * 0.33, 0.009, 0.005, { segs: 3, back }));
      for (const t of [1, -1])
        parts.push(leaf(at, down + t * 0.95, h * 0.24, 0.0065, 0.004, { segs: 3, bend: -t * 0.7, back }));
    }
  return join(parts);
}

/**
 * A curved arm: from the back post it dips a little, runs forward and widens into a hand rest, then
 * rolls over the front post in a scroll. `points` are [y, z].
 */
function scrolledArm(points) {
  const [hw, hh] = SEAT.arm;
  return bent(smooth(points, 24), (t) => {
    const roll = ss(t, 0.72, 1);
    const wide = hw * (0.98 + 0.42 * ss(t, 0.3, 0.72)) * (1 - 0.12 * roll);
    const high = hh * (0.62 - 0.26 * roll);
    return roundRect(wide, high, high * 0.75, 2);
  });
}

/**
 * One seat board, `length` along z and w wide, its top at y = 0: hollowed a few millimetres where
 * one sits (`hollow(z)`), and rounded over at both ends.
 */
function seatBoard(w, length, thick, hollow) {
  const half = length / 2;
  const at = [0, 0.004, 0.012, ...[0.14, 0.3, 0.5, 0.7, 0.86].map((k) => k * length)];
  at.push(length - 0.014, length - 0.005, length);
  return loft(
    at.map((s) => {
      const round = Math.min(1, 0.45 + 0.55 * Math.sqrt(Math.min(1, Math.min(s, length - s) / 0.012)));
      const hh = (thick / 2) * round;
      return roundRect(w / 2, hh, 0.0035 * round, 1).map(([x, y]) => [x, y - thick / 2 - hollow(s / length), s - half]);
    }),
    { caps: true },
  );
}

/**
 * An armchair or settee in the local frame (front towards +z), placed at (x, z) turned by ry,
 * after C1 (research/INTERIOR-NOTES.md): turned front legs that run up into the arm posts, back
 * legs that rake back below the seat and lean back above it in one bend, a hollowed seat of boards
 * on four rails with a carved apron, scrolled arms, and a back of a lower rail, a pierced panel, a
 * row of spindles and a carved crest rail between the posts. The outside sizes are SEAT's, which
 * the fabrics lie on (drape.js): no carving stands further forward than drape.js's solid back.
 */
export function buildSeat(b, { x, z, ry, w, d, back, settee = false }) {
  const F = new THREE.Matrix4().compose(V(x, 0, z), Q(0, ry, 0), ONE);
  const put = (g, m, tint) => b.place('wood', g, m.premultiply(F), tint);
  const { height: seat, armTop, armJoin: yJoin, lean, scroll } = SEAT;
  const hx = w / 2 - SEAT.inset;
  const hz = d / 2 - SEAT.inset;
  const pz = (y) => -hz - Math.tan(lean) * (y - seat); // the back posts' z at height y
  const block = [seat - 0.115, seat + 0.012];
  const [pw, pd] = SEAT.backPost;
  for (const s of [-1, 1]) {
    put(legWithBlock(SEAT.frontLeg, block, armTop + 0.018), M(s * hx, 0, hz));
    const foot = -hz - SEAT.backLeg[2];
    const post = smooth(
      [
        [0, foot],
        [0.14, foot + 0.018],
        [0.29, -hz - 0.006],
        [seat, pz(seat)],
        [seat + 0.17, pz(seat + 0.17)],
        [back - 0.12, pz(back - 0.12)],
        [back, pz(back)],
      ],
      12,
    );
    put(
      bent(post, () => roundRect(pw / 2, pd / 2, 0.006, 1)),
      M(s * hx, 0, 0),
    );
    put(turned(finialProfile(0.021, 0.058), 12), M(s * hx, back - 0.001, pz(back), -lean));
  }
  // The seat: rails, aprons and boards (front to back on a chair, along the settee).
  const under = seat - 0.02;
  const inner = 2 * hx - SEAT.frontLeg * 1.8;
  const deep = 2 * hz - SEAT.frontLeg * 0.9 - pd / 2;
  for (const g of apron(inner, 0.1, 0.02, true)) put(g, M(0, under, hz));
  for (const s of [-1, 1])
    for (const g of apron(deep, 0.095, 0.02, false))
      put(g, M(s * hx, under, (pd / 2 - SEAT.frontLeg * 0.9) / 2, 0, Math.PI / 2, 0));
  put(part(inner, 0.07, 0.022), M(0, under - 0.035, -hz));
  const gap = 0.003;
  const n = 5;
  const sag = (t) => 0.006 * Math.sin(Math.PI * t) ** 0.8;
  if (settee) {
    const sw = (d - (n - 1) * gap) / n;
    for (let k = 0; k < n; k++) {
      const low = sag((k + 0.5) / n);
      put(
        seatBoard(sw, w - 0.02, 0.02, () => low * 0.9),
        new THREE.Matrix4().compose(V(0, seat, -d / 2 + sw / 2 + k * (sw + gap)), Q(0, Math.PI / 2, 0), ONE),
      );
    }
  } else {
    const sw = (w - 0.02 - (n - 1) * gap) / n;
    for (let k = 0; k < n; k++) put(seatBoard(sw, d, 0.02, sag), M(-w / 2 + 0.01 + sw / 2 + k * (sw + gap), seat, 0));
  }
  // Arms, with a turned button in the eye of each scroll.
  for (const s of [-1, 1]) {
    const arm = scrolledArm([
      [yJoin, pz(yJoin) + 0.01],
      [0.679, -hz + 0.13],
      [0.668, hz - 0.12],
      [0.674, hz - 0.02],
      [0.668, hz + scroll * 0.6],
      [0.648, hz + scroll],
      [0.627, hz + scroll * 0.7],
      [0.628, hz + scroll * 0.2],
      [0.641, hz + scroll * 0.25],
    ]);
    put(arm, M(s * hx, 0, 0));
    for (const t of [-1, 1])
      put(boss(0.0085, 0.005, 10), M(s * hx + t * 0.0195, 0.6455, hz + scroll * 0.42, 0, (t * Math.PI) / 2, 0));
  }
  // The back, from the seat up: lower rail, pierced panel, middle rail, spindles, crest rail.
  const span = 2 * hx - pw;
  const yCrest = back - SEAT.crest.below; // bottom of the crest rail
  const yMid = yCrest - (settee ? 0.11 : 0.12);
  const rail = (y, h) => put(part(span + 0.01, h, 0.022), M(0, y, pz(y), -lean));
  rail(seat + 0.1, 0.04);
  rail(yMid, 0.03);
  const [y0, y1] = [seat + 0.118, yMid - 0.013];
  put(piercedPanel(span, y1 - y0), M(0, (y0 + y1) / 2, pz((y0 + y1) / 2), -lean), 0.04);
  const count = Math.round(span / 0.05);
  const ys = yMid + 0.013;
  const hs = yCrest - ys + 0.002;
  for (let k = 1; k < count; k++)
    put(turned(spindleProfile(0.0098, hs), 7), M(-span / 2 + (span * k) / count, ys, pz(ys), -lean));
  const peak = settee ? SEAT.crest.setteePeak : SEAT.crest.peak;
  for (const g of crestRail(span + 0.006, 0.078, peak, settee)) put(g, M(0, yCrest, pz(yCrest), -lean));
}

/**
 * How far a seat reaches from its centre, in its own frame (front = +z), from the SEAT sizes:
 * to each side (the crest rail, or a leg), behind (the leaning crest at the top of the back, or a
 * raked foot) and in front (the arm scroll).
 */
export function seatReach({ w, d, back, settee = false }) {
  const hx = w / 2 - SEAT.inset;
  const hz = d / 2 - SEAT.inset;
  const { lean, height: seat, crest, backPost, backLeg, arm, scroll } = SEAT;
  return {
    side: hx + Math.max(crest.overhang + crest.bevel, SEAT.frontLeg, arm[0], backPost[0] / 2),
    behind: Math.max(
      hz + Math.tan(lean) * (back - crest.below + (settee ? crest.setteePeak : crest.peak) - seat) + backPost[1] / 2,
      hz + backLeg[2] + backLeg[1] / 2,
    ),
    front: hz + scroll + Math.max(arm[0], arm[1]),
  };
}

/**
 * Where each piece's legs meet the floor, in world [x, z]: a seat's turned front legs and raked
 * back feet (as buildSeat places them), a table's four legs (as buildTable). For the contact
 * shadows under each foot (surfaces.js).
 */
export function seatFeet({ x, z, ry, w, d }) {
  const hx = w / 2 - SEAT.inset;
  const hz = d / 2 - SEAT.inset;
  const [c, s] = [Math.cos(ry), Math.sin(ry)];
  return [
    [hz, 1],
    [hz, -1],
    [-hz - SEAT.backLeg[2], 1],
    [-hz - SEAT.backLeg[2], -1],
  ].map(([lz, side]) => {
    const lx = side * hx;
    return [x + lx * c + lz * s, z - lx * s + lz * c];
  });
}

export function tableFeet({ x0, x1, z0, z1 }) {
  return [x0 + 0.05, x1 - 0.05].flatMap((x) => [
    [x, z0 + 0.05],
    [x, z1 - 0.05],
  ]);
}

/**
 * Floor footprints (x0, x1, z0, z1 in metres) of the seats (seatReach) and tables (their PLAN
 * box), turned by any angle: a seat's footprint is the box around its turned corners. Returns the
 * pairs that overlap, with the overlap in metres.
 */
export function furnitureOverlaps(plan = PLAN) {
  const seat = (p) => {
    const { x, z, ry } = p;
    const { side, behind, front } = seatReach(p);
    const c = Math.cos(ry),
      s = Math.sin(ry);
    const corners = [
      [-side, -behind],
      [side, -behind],
      [-side, front],
      [side, front],
    ].map(([lx, lz]) => [x + lx * c + lz * s, z - lx * s + lz * c]);
    const xs = corners.map((p) => p[0]),
      zs = corners.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  };
  const items = [
    ['settee', seat(plan.settee)],
    ...plan.chairs.map((c, i) => [`chair ${i}`, seat(c)]),
    ...plan.tables.map((t, i) => [`table ${i}`, t]),
  ];
  const out = [];
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const [na, a] = items[i],
        [nb, b] = items[j];
      const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0),
        oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
      if (ox > 0 && oz > 0) out.push(`${na} / ${nb}: ${ox.toFixed(3)} x ${oz.toFixed(3)} m`);
    }
  return out;
}

/**
 * A low table: a top of boards in a moulded frame, a carved apron along the front, and turned
 * legs with a square block where the rails meet; `stretcher` ties the legs low down.
 */
export function buildTable(b, { x0, x1, z0, z1, h, stretcher }) {
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const w = x1 - x0;
  const d = z1 - z0;
  const lip = 0.055; // how wide the frame round the boards is
  b.place(
    'top',
    slabEdge(w, d, [
      [lip, -0.034],
      [0.02, -0.034],
      [0.016, -0.031],
      [0.0145, -0.025],
      [0.01, -0.0195],
      [0.004, -0.017],
      [0.003, -0.0145],
      [0.0005, -0.011],
      [0.0008, -0.006],
      [0.0035, -0.002],
      [0.0085, 0],
      [0.013, 0],
      [lip, 0],
    ]),
    M(cx, h, cz),
  );
  const [fw, fd] = [w - 2 * lip, d - 2 * lip];
  const n = Math.max(3, Math.round(fd / 0.13));
  for (let k = 0; k < n; k++)
    b.place(
      'top',
      roundedBoxWithGrainUVs(fw - 0.002, 0.024, fd / n - 0.002, 0.0012),
      M(cx, h - 0.0121, cz - fd / 2 + ((k + 0.5) * fd) / n),
    );
  const r = 0.028;
  const inset = 0.05;
  const [lx, lz] = [w / 2 - inset, d / 2 - inset];
  const under = h - 0.033;
  for (const s of [-1, 1]) {
    for (const g of apron(2 * lx - r * 1.8, 0.085, 0.02, s > 0))
      b.place('wood', g, M(cx, under, cz + s * lz, 0, s > 0 ? 0 : Math.PI, 0));
    for (const g of apron(2 * lz - r * 1.8, 0.08, 0.02, false))
      b.place('wood', g, M(cx + s * lx, under, cz, 0, Math.PI / 2, 0));
    for (const t of [-1, 1]) b.place('wood', legWithBlock(r, [under - 0.1, under]), M(cx + s * lx, 0, cz + t * lz));
  }
  if (!stretcher) return;
  // A turned bar swelling to its middle, with a ring at the centre.
  const bar = (length) =>
    turned(
      [
        [0.008, 0],
        ...smooth(
          [
            [0.009, 0.01],
            [0.0155, length * 0.3],
            [0.0165, length * 0.45],
          ],
          6,
        ),
        [0.0215, length * 0.48],
        [0.0215, length * 0.52],
        ...smooth(
          [
            [0.0165, length * 0.55],
            [0.0155, length * 0.7],
            [0.009, length - 0.01],
          ],
          6,
        ),
        [0.008, length],
      ],
      12,
    ).translate(0, -length / 2, 0);
  const y = 0.105;
  for (const s of [-1, 1]) b.place('wood', bar(2 * lz - r), M(cx + s * lx, y, cz, Math.PI / 2, 0, 0));
  b.place('wood', bar(2 * lx - 0.02), M(cx, y, cz, 0, 0, Math.PI / 2));
}
