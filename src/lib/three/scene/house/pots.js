// What the room's plants stand in (garden/plants.js names the places): a glazed jar (tempayan, as
// kept in Sarawak homes) on the floor, a turned stand with a pale bowl, and a wooden trough with a
// carved front on the window ledge. Materials: plain (glazes and soil), wood.

import { INTERIOR_THEME as THEME } from '../themes/index.js';
import { M, linear, roundedBoxWithGrainUVs } from './builder.js';
import { join, turned, smooth, stroke, tendril, flower, wrapRound, slabEdge, bent, roundRect } from './shapes.js';

const part = (w, h, d) => roundedBoxWithGrainUVs(w, h, d, 0.003);

/** The radius of a lathe profile ([[r, y], ...], going up) at height y. */
const radiusAt = (profile) => (y) => {
  for (let k = 1; k < profile.length; k++) {
    const [[r0, y0], [r1, y1]] = [profile[k - 1], profile[k]];
    if (y <= y1 && y1 > y0) return r0 + ((r1 - r0) * Math.max(0, y - y0)) / (y1 - y0);
  }
  return profile[profile.length - 1][0];
};

/** A slightly domed disc of soil at height y. */
const soil = (r, y) =>
  turned(
    [
      [r, y],
      [r * 0.6, y + 0.006],
      [0, y + 0.009],
    ],
    20,
  );

/** The jar: a bare clay foot, a full belly, a darker glaze run down from the shoulder, a tendril round it and four lugs. */
function jar(b, { at: [x, y, z], width, height: h }) {
  const C = THEME.materials.pots;
  const R = width / 2;
  const put = (g, colour, tint = 0.02) => b.place('plain', g, M(x, y, z), tint, false, linear(colour));
  const wall = smooth(
    [
      [0.6, 0],
      [0.66, 0.05],
      [0.86, 0.26],
      [1, 0.52],
      [0.94, 0.7],
      [0.76, 0.83],
      [0.68, 0.89],
    ],
    14,
  ).map(([r, t]) => [r * R, t * h]);
  const cut = (from, to, grow = 0) =>
    wall.filter(([, v]) => v >= from * h && v <= to * h).map(([r, v]) => [r + grow, v]);
  put(turned([[0, 0], ...cut(0, 0.2)], 24), C.jarFoot);
  const glazed = cut(0.14, 0.99, 0.0012);
  put(turned([[glazed[0][0] - 0.003, glazed[0][1]], ...glazed], 24), C.jar);
  const shoulder = cut(0.6, 0.99, 0.0026);
  const lip = [
    [0.69 * R, 0.9 * h],
    [0.77 * R, 0.93 * h],
    [0.8 * R, 0.965 * h],
    [0.76 * R, h],
    [0.69 * R, 0.99 * h],
    [0.64 * R, 0.86 * h],
  ];
  put(turned([[shoulder[0][0] - 0.004, shoulder[0][1] - 0.002], ...shoulder, ...lip], 24), C.jarGlaze);
  put(soil(0.67 * R, 0.88 * h), C.soil);
  const radius = radiusAt(wall);
  const round = 2 * Math.PI * R;
  // The tendril goes right round: laid out flat, then wrapped.
  const belt = tendril({
    x0: 0.012,
    x1: round / 2,
    waves: 8,
    mid: () => 0.44 * h,
    amp: () => 0.1 * h,
    width: 0.0032,
    height: 0.0042,
    mirror: true,
    curlSegs: 9,
  });
  put(wrapRound(join([belt, flower([0, 0.44 * h], 0.022, 0.006)]), () => R).translate(0, 0, 0), C.jarFoot);
  for (let k = 0; k < 4; k++) {
    const lug = bent(
      smooth(
        [
          [0.66 * h, radius(0.66 * h) - 0.004],
          [0.71 * h, radius(0.71 * h) + 0.018],
          [0.78 * h, radius(0.78 * h) + 0.016],
          [0.82 * h, radius(0.82 * h) - 0.004],
        ],
        8,
      ),
      () => roundRect(0.011, 0.0045, 0.004, 2),
    );
    put(lug.rotateY((k * Math.PI) / 2 + 0.5), C.jarGlaze);
  }
}

/** The stand: a round top on three bent legs with a ring between them, and a celadon bowl. */
function stand(b, { at: [x, y, z], width, height: h }) {
  const C = THEME.materials.pots;
  const put = (key, g, tint, colour) => b.place(key, g, M(x, y, z), tint, !colour, colour && linear(colour));
  const bowlH = 0.16;
  const top = h - bowlH;
  const R = width / 2;
  const disc = [
    [0, top - 0.026],
    [R * 0.8, top - 0.026],
    [R * 0.88, top - 0.02],
    [R * 0.9, top - 0.013],
    [R * 0.97, top - 0.01],
    [R * 0.97, top - 0.003],
    [R * 0.94, top],
    [0, top],
  ];
  put('wood', turned(disc, 24), 0.06);
  for (let k = 0; k < 3; k++) {
    const leg = bent(
      smooth(
        [
          [top - 0.02, R * 0.66],
          [top * 0.82, R * 0.84],
          [top * 0.6, R * 0.68],
          [top * 0.32, R * 0.5],
          [top * 0.1, R * 0.7],
          [0.012, R * 0.98],
          [0.008, R * 1.08],
        ],
        20,
      ),
      (t) => roundRect(0.0135 - 0.003 * Math.sin(Math.PI * t), 0.012 - 0.0035 * Math.sin(Math.PI * t), 0.005, 2),
    );
    put('wood', leg.rotateY((k * Math.PI * 2) / 3 + Math.PI / 3), 0.08);
  }
  const ring = [
    [R * 0.4, top * 0.31],
    [R * 0.56, top * 0.31],
    [R * 0.58, top * 0.33],
    [R * 0.56, top * 0.35],
    [R * 0.4, top * 0.35],
    [R * 0.4, top * 0.31],
  ];
  put('wood', turned(ring, 24), 0.08);
  const bowl = smooth(
    [
      [0.5, 0],
      [0.52, 0.06],
      [0.66, 0.16],
      [0.9, 0.5],
      [0.95, 0.78],
      [0.9, 0.93],
    ],
    10,
  ).map(([r, t]) => [r * R, top + t * bowlH]);
  put('plain', turned([[0, top], ...bowl], 24), 0.02, C.bowl);
  const lip = [
    [0.9, 0.92],
    [0.97, 0.945],
    [0.98, 0.985],
    [0.94, 1],
    [0.87, 0.985],
    [0.85, 0.8],
  ].map(([r, t]) => [r * R, top + t * bowlH]);
  put('plain', turned(lip, 24), 0.02, C.bowlRim);
  put('plain', soil(0.87 * R, top + 0.84 * bowlH), 0.02, C.soil);
  // fluting: soft ribs up the bowl
  const radius = radiusAt(bowl);
  const ribs = Array.from({ length: 18 }, (_, k) => {
    const a = (k / 18) * 2 * Math.PI;
    const g = stroke(
      Array.from({ length: 5 }, (_, i) => [0, top + bowlH * (0.14 + 0.1625 * i)]),
      {
        width: (t) => 0.0075 * (0.6 + 0.4 * Math.sin(Math.PI * t)),
        height: (t) => 0.0032 * Math.sin(Math.PI * (0.08 + 0.84 * t)),
      },
    );
    return wrapRound(g, radius).rotateY(a);
  });
  put('plain', join(ribs), 0.02, C.bowl);
}

/** The ledge trough: boards with a moulded rim, a tendril carved along the front, and soil. */
function trough(b, { at: [x, y, z], width: w, height: h, depth: d }) {
  const C = THEME.materials.pots;
  const put = (g, m) => b.place('wood', g, m.premultiply(M(x, y, z)), 0.08);
  const t = 0.014;
  const foot = 0.01;
  for (const s of [-1, 1]) {
    put(part(w - 0.012, h - foot - 0.012, t), M(0, foot + (h - foot - 0.012) / 2, s * (d / 2 - 0.006 - t / 2)));
    put(part(t, h - foot - 0.012, d - 0.014), M(s * (w / 2 - 0.006 - t / 2), foot + (h - foot - 0.012) / 2, 0));
    put(part(0.03, foot + 0.004, d - 0.02), M(s * (w / 2 - 0.05), (foot + 0.004) / 2, 0));
  }
  const rim = slabEdge(
    w,
    d,
    [
      [0.022, -0.012],
      [0.022, 0],
      [0.006, 0.002],
      [0.001, 0],
      [0, -0.005],
      [0.003, -0.01],
      [0.007, -0.016],
      [0.022, -0.016],
    ],
    0.006,
  );
  put(rim, M(0, h - 0.002, 0));
  const mid = foot + (h - foot) * 0.44;
  const carving = join([
    flower([0, mid], 0.027, 0.005),
    tendril({
      x0: 0.03,
      x1: w / 2 - 0.022,
      waves: 4,
      mid: () => mid,
      amp: () => 0.034,
      width: 0.0036,
      height: 0.0045,
      mirror: true,
    }),
  ]);
  put(carving, M(0, 0, d / 2 - 0.006));
  b.place('plain', part(w - 0.03, 0.02, d - 0.03), M(x, y + h - 0.035, z), 0.02, false, linear(C.soil));
}

const MAKERS = [
  [/ledge trough/, trough],
  [/plant stand/, stand],
  [/floor pot/, jar],
];

/** A pot for every planter among the room's plants that has a plant in it (one was cancelled) and no pot of its own. */
export function buildPots(b, entries) {
  const planted = (p) =>
    entries.some(
      (e) =>
        /Chinese evergreen \(floor\)|satin pothos/.test(e.group) &&
        Math.abs(e.at[0] - p.at[0]) < 1e-6 &&
        Math.abs(e.at[2] - p.at[2]) < 1e-6,
    );
  for (const p of entries) if (p.kind === 'planter' && planted(p)) MAKERS.find(([re]) => re.test(p.group))?.[1](b, p);
}
