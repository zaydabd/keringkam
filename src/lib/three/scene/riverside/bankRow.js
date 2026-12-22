import { mulberry32 } from '../../../utils/rng.js';

// World metres. The shore bends, so equal x intervals would bunch trees on the bend.
const FRONT = 32,
  INLAND = 14,
  BACK = 7;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
function alongBank(place) {
  const samples = [];
  let length = 0;
  for (let x = -240; x <= -42; x++) {
    const at = place(x, INLAND);
    if (samples.length) length += distance(at, samples.at(-1).at);
    samples.push({ at, x, length });
  }
  return (fraction, offset) => {
    const target = fraction * length;
    const i = Math.max(
      1,
      samples.findIndex((p) => p.length >= target),
    );
    const a = samples[i - 1],
      b = samples[i];
    return place(a.x + (target - a.length) / (b.length - a.length), INLAND + offset);
  };
}

// Trees behind the bridge's landing, [x, z, design seed]: they close the gap between the shore row and
// the left stair, where the ramps leave room for bushes only (the user's OK, 2026-12-22). Placed clear
// of the ramps and judged in the window shot. The first carries the front row on by one tree.
const BEHIND_RAMPS = [
  [-31, -185.7, 1],
  [-24, -206, 4],
  [-16, -203, 1],
  [-8, -205, 2],
  [0, -203, 4],
  [8, -205, 1],
  [16, -203, 4],
  [23, -200, 1],
];

// Kuching design seeds 1 and 4 are rain trees, 2 and 5 kapoks, 3 the pink trumpet.
const designs = [1, 4, 2, 1, 4, 3, 1, 5];
export function bankRow({ place, groundAt }) {
  const trees = [],
    point = alongBank(place);
  const random = mulberry32(11);
  const jitter = (amount) => (2 * random() - 1) * amount;
  function add(at, row, seed, pedada = false) {
    const stair = row.startsWith('stair');
    const height = (pedada ? 9 : seed === 5 ? 15 : 11) * (1 + jitter(0.1));
    const squash = 1 + jitter(0.08);
    const width = (pedada ? 5 : 8) * squash;
    const group = pedada
      ? 'proposed: pedada (shore row)'
      : stair
        ? 'proposed: rain tree (by the stairs)'
        : row === 'ramps'
          ? 'proposed: rain tree (behind the ramps)'
          : 'proposed: rain tree (shore row)';
    const leaves = pedada ? undefined : seed === 2 ? 2.4 : seed === 5 ? 2.5 : 1.6;
    trees.push({
      at,
      group,
      row,
      kind: 'tree',
      seed,
      height,
      width,
      squash,
      leaves,
      faceEye: stair,
      yaw: random() * Math.PI * 2,
    });
  }
  for (let i = 0; i < FRONT; i++) {
    const fraction = (i + (i === 0 || i === FRONT - 1 ? 0 : jitter(0.065))) / (FRONT - 1);
    add(point(fraction, jitter(0.45)), 'front', designs[i % designs.length], i % 4 === 2);
  }
  // Fill two of every three gaps, alternating the wider kapoks with rain trees.
  const rearDesigns = [1, 4, 2, 4];
  for (let i = 0; i < FRONT - 1; i++) {
    if (i % 3 === 1) continue;
    add(
      point((i + 0.5 + jitter(0.08)) / (FRONT - 1), BACK + jitter(0.45)),
      'back',
      rearDesigns[(trees.length - FRONT) % rearDesigns.length],
    );
  }

  // The diagram's two short rows, with extra trees tucked between pairs.
  function stairs(a, b, count, fillers) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz);
    for (let i = 0; i < count + fillers; i++) {
      const rear = i >= count;
      const f = (rear ? i - count + 0.5 : i) / (count - 1);
      const offset = rear ? -6 : 0;
      const x = a[0] + f * dx + (offset * dz) / length + jitter(0.35);
      const z = a[1] + f * dz - (offset * dx) / length + jitter(0.35);
      add([x, groundAt(x, z) - 0.05, z], rear ? 'stair-back' : 'stair', i % 2 ? 4 : 1);
    }
  }
  stairs([14, -125], [31, -150], 5, 2);
  stairs([37, -77], [49, -85], 3, 1);
  // Last, so the trees above keep their random places and sizes.
  for (const [x, z, seed] of BEHIND_RAMPS) add([x, groundAt(x, z) - 0.05, z], 'ramps', seed);
  // Left out, once every tree has its random place and size, so the rest keep theirs: the shore rows' far
  // left ends and the last tree of the right stair row, which were simple blob trees far behind the rest
  // (the user, 2026-12-22: "blob trees and their models? delte those").
  const out = new Set([
    trees.find((t) => t.row === 'front'),
    trees.find((t) => t.row === 'back'),
    trees.findLast((t) => t.row === 'stair'),
  ]);
  return trees.filter((t) => !out.has(t));
}
