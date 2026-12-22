// The turned (lathe) profiles of the furniture: legs, arm posts, spindles, finials and knobs.
// Each is [[radius, y], ...] from the bottom up, in metres.

import { smooth } from './shapes.js';

/** Scales a profile: radii by r, heights by h, then moves it up by y. */
const fit = (profile, r, h, y = 0) => profile.map(([a, b]) => [a * r, y + b * h]);

// A leg below its square block: a bun foot, a ring, a tapering vase and a double ring.
// Radii are shares of the largest, heights of the whole.
const LEG = [
  [0, 0],
  [0.62, 0],
  ...smooth(
    [
      [0.8, 0.012],
      [0.95, 0.055],
      [0.72, 0.1],
    ],
    3,
  ),
  [0.5, 0.115],
  [0.5, 0.13],
  ...smooth(
    [
      [0.68, 0.138],
      [0.78, 0.153],
      [0.68, 0.168],
    ],
    3,
  ),
  ...smooth(
    [
      [0.5, 0.18],
      [0.56, 0.36],
      [0.76, 0.6],
      [0.98, 0.78],
      [0.94, 0.86],
      [0.56, 0.925],
    ],
    8,
  ),
  ...smooth(
    [
      [0.76, 0.935],
      [0.86, 0.955],
      [0.7, 0.975],
    ],
    3,
  ),
  [0.92, 0.985],
  [0.92, 1],
];
export const legProfile = (r, h) => fit(LEG, r, h);

// The arm post above the block: a ring, a small baluster and a collar under the arm.
const POST = [
  [0.92, 0],
  [0.92, 0.03],
  ...smooth(
    [
      [0.55, 0.07],
      [0.6, 0.16],
      [0.92, 0.38],
      [0.84, 0.52],
      [0.55, 0.76],
    ],
    7,
  ),
  ...smooth(
    [
      [0.76, 0.79],
      [0.84, 0.84],
      [0.6, 0.89],
    ],
    3,
  ),
  [0.86, 0.93],
  [0.86, 1],
];
export const postProfile = (r, h) => fit(POST, r, h);

// A spindle: thick in the middle, with a ring either side.
const SPINDLE = [
  [0.75, 0],
  [0.75, 0.07],
  [0.42, 0.12],
  [0.72, 0.19],
  [0.42, 0.26],
  [0.7, 0.38],
  [1, 0.5],
  [0.7, 0.62],
  [0.42, 0.74],
  [0.72, 0.81],
  [0.42, 0.88],
  [0.75, 0.93],
  [0.75, 1],
];
export const spindleProfile = (r, h) => fit(SPINDLE, r, h);

// A finial: a collar, a waist and an onion with a point.
const FINIAL = [
  [0.85, 0],
  [0.95, 0.06],
  [0.85, 0.13],
  [0.45, 0.2],
  ...smooth(
    [
      [0.5, 0.26],
      [1, 0.5],
      [0.8, 0.72],
      [0.3, 0.88],
      [0.02, 1],
    ],
    7,
  ),
];
export const finialProfile = (r, h) => fit(FINIAL, r, h);
