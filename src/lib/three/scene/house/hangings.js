// The woven mats and flower studies hung as diamonds on the side wall, the plate and the small
// print on the back wall (PLAN.hangings, plate). Materials: weave (the mats' strips), decor (the
// painted faces), frame.

import * as THREE from 'three';
import { INTERIOR_THEME as THEME } from '../themes/index.js';
import { PLAN } from '../world/plan.js';
import { M, dice, linear } from './builder.js';
import { decorUVs } from './paint.js';
import { stroke, mitredFrame, crisp } from './shapes.js';

const STRIPS = 13; // each way across a mat
const RISE = 0.0026; // m: how far a strip rides over the ones it crosses

// The weaves (kelarai): is the upright strip on top where column i crosses row j?
const C = (STRIPS - 1) / 2;
const WEAVES = {
  diamonds: (i, j) => (Math.abs(i - C) + Math.abs(j - C)) % 4 < 2,
  steps: (i, j) => (i + j) % 4 < 2,
  checks: (i, j) => (i + j) % 2 === 0,
  crosses: (i, j) => Math.max(Math.abs(i - C), Math.abs(j - C)) % 3 < 1.5 !== ((i + j) % 2 === 0 && i !== j),
};

/** What hangs in each diamond, in the order they are placed: a mat's colours and weave, or a picture. */
const PIECES = [
  ['natural', 'diamonds'],
  ['green', 'steps'],
  'hibiscus',
  ['violet', 'diamonds'],
  'pea',
  ['teal', 'steps'],
  'orchid',
  ['red', 'diamonds'],
  ['natural', 'checks'],
  ['green', 'diamonds'],
];

/** A mat of split pandan strips woven over and under each other, `size` square, facing +z. */
function weave(b, size, [warp, weft], over, m) {
  const pitch = size / STRIPS;
  const at = (k) => (k - C) * pitch;
  for (const upright of [true, false])
    for (let n = 0; n < STRIPS; n++) {
      const pts = [];
      const lifts = [];
      const rides = (k) => {
        const cell = Math.min(STRIPS - 1, Math.max(0, k));
        return (upright ? over(n, cell) : !over(cell, n)) ? RISE : 0;
      };
      for (let k = -1; k <= STRIPS; k++) {
        const along = k < 0 ? -size / 2 : k === STRIPS ? size / 2 : at(k);
        const lift = rides(k);
        if (k >= 0 && k < STRIPS && lift === rides(k - 1) && lift === rides(k + 1)) continue; // it runs straight on
        pts.push(upright ? [at(n), along] : [along, at(n)]);
        lifts.push(lift);
      }
      const g = stroke(pts, {
        width: () => pitch * 0.475,
        height: () => 0.0011,
        section: 'ridge',
        lift: (t) => lifts[Math.round(t * (lifts.length - 1))],
      });
      b.place('weave', g, m.clone(), 0.16, true, linear(upright ? warp : weft));
    }
}

/** A mitred picture frame round an opening, w x h outside: `wide` across its face, standing `high` off the wall. */
const frame = (w, h, wide, high) =>
  mitredFrame(w, h, [
    [0, 0],
    [0, high * 0.7],
    [wide * 0.14, high * 0.94],
    [wide * 0.4, high],
    [wide * 0.6, high * 0.86],
    [wide * 0.72, high * 0.6],
    [wide * 0.86, high * 0.62],
    [wide, high * 0.45],
    [wide, high * 0.1],
  ]);

export function buildHangings(b) {
  const { x1, z0 } = PLAN.room;
  const { z, y, size } = PLAN.hangings;
  const step = size * Math.SQRT1_2 * 1.06;
  const cells = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [1, 1],
    [-1, 1],
    [0, -1],
    [1, -1],
    [0, 2],
    [-1, -1],
  ];
  cells.forEach(([i, j], k) => {
    const rand = dice('hangings', k); // this piece's own rolls: height, size, tilt
    const cy = y + (i - j) * step + (rand() - 0.5) * 0.02;
    const cz = z + (i + j) * step;
    const s = size * (0.88 + rand() * 0.18);
    const tilt = Math.PI / 4 + (rand() - 0.5) * 0.08;
    const on = (off) => M(x1 - off, cy, cz, 0, -Math.PI / 2, tilt);
    const wide = 0.021;
    const inner = s + 0.02 - 2 * wide + 0.004;
    b.place('frame', frame(s + 0.02, s + 0.02, wide, 0.02), on(0.001), 0.1);
    const piece = PIECES[k];
    if (typeof piece === 'string') {
      b.place('decor', decorUVs(new THREE.PlaneGeometry(inner, inner), piece), on(0.007), 0.04, false);
      return;
    }
    b.place('frame', new THREE.PlaneGeometry(inner, inner), on(0.004), 0.1); // the backing board
    weave(b, inner, THEME.materials.mats[piece[0]], WEAVES[piece[1]], on(0.007));
  });
  buildPlate(b, z0);
  // A small framed print between the first two windows.
  const print = (off) => M(-1.45, 1.62, z0 + off);
  b.place('frame', frame(0.24, 0.3, 0.027, 0.022), print(0.001), 0.08);
  const g = new THREE.PlaneGeometry(0.19, 0.25);
  const uv = g.attributes.uv;
  for (let n = 0; n < uv.count; n++) uv.setX(n, 0.5 + (uv.getX(n) - 0.5) * 0.76); // the tile's upright middle
  b.place('decor', decorUVs(g, 'pitcher'), print(0.007), 0.04, false);
}

/** The painted plate: a foot, a sunk well and a raised, gently waved rim. */
function buildPlate(b, z0) {
  const { x, y, r } = PLAN.plate;
  const profile = [
    [0.0001, 0.009],
    [0.3, 0.009],
    [0.56, 0.0095],
    [0.63, 0.012],
    [0.68, 0.019],
    [0.74, 0.0225],
    [0.86, 0.025],
    [0.96, 0.0285],
    [0.985, 0.0285],
    [1, 0.027],
    [0.985, 0.0245],
    [0.7, 0.014],
    [0.6, 0.002],
  ];
  const g = new THREE.LatheGeometry(profile.map(([k, h]) => new THREE.Vector2(k * r, h)).reverse(), 48).rotateX(
    Math.PI / 2,
  );
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const [px, py] = [pos.getX(i), pos.getY(i)];
    const q = Math.hypot(px, py) / r;
    const wave = 1 + 0.018 * Math.max(0, q - 0.7) * 3.3 * Math.cos(Math.atan2(py, px) * 16);
    uv.setXY(i, 0.5 + (px / r) * 0.496, 0.5 + (py / r) * 0.496);
    pos.setXY(i, px * wave, py * wave);
  }
  b.place('decor', decorUVs(crisp(g, 1.1), 'plate'), M(x, y, z0 + 0.001), 0.03, false);
}
