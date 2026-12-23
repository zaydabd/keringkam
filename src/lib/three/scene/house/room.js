// The room shell: board walls with their window openings, floor, ceiling and window frames
// (PLAN.room, backWindows, window, sideWindow, dado). Materials: floor, wall, ceiling, frame.

import { INTERIOR_THEME as THEME } from '../themes/index.js';
import { PLAN } from '../world/plan.js';
import { M, dice, roundedBoxWithGrainUVs as eased } from './builder.js';
import { moulding, sawn, flower, tendril, join } from './shapes.js';

// The mouldings' faces, [height, how far out from the wall] in metres, from the bottom up.
const SKIRTING = [
  [0, 0.018],
  [0.085, 0.018],
  [0.092, 0.013],
  [0.1, 0.012],
  [0.107, 0.007],
  [0.112, 0],
];
const DADO = [
  [-0.036, 0],
  [-0.033, 0.01],
  [-0.02, 0.012],
  [-0.014, 0.02],
  [0.004, 0.026],
  [0.014, 0.034],
  [0.022, 0.034],
  [0.027, 0.028],
  [0.03, 0],
];
const CORNICE = [
  [-0.075, 0],
  [-0.072, 0.012],
  [-0.058, 0.014],
  [-0.045, 0.022],
  [-0.022, 0.045],
  [-0.014, 0.056],
  [0, 0.058],
];
const BEAD = [-90, -45, 0, 45, 90].map((a) => {
  const t = (a * Math.PI) / 180;
  return [Math.sin(t) * 0.009, Math.cos(t) * 0.008];
});

/** A moulding standing upright. */
const upright = (profile, length) => moulding(profile, length).rotateZ(Math.PI / 2);

/** The carved board under the side window's sill: a waved lower edge, a flower and tendrils. */
function sillApron(width) {
  const h = width / 2;
  const low = (x) => -0.1 - 0.014 * Math.cos((x / h) * Math.PI * 4) - 0.012 * Math.cos((x / h) * Math.PI * 8);
  const edge = Array.from({ length: 41 }, (_, k) => -h + (k * width) / 40).map((x) => [x, low(x)]);
  const carving = join([
    flower([0, -0.056], 0.03, 0.006),
    tendril({
      x0: 0.032,
      x1: h - 0.03,
      waves: 6,
      mid: () => -0.052,
      amp: () => 0.032,
      width: 0.0036,
      height: 0.005,
      mirror: true,
    }),
  ]);
  return join([sawn([[h, 0], [-h, 0], ...edge], 0.018), carving.translate(0, 0, 0.009)]);
}

/** Splits [from, to] into boards of uneven width (0.15–0.22 m), with joints at every `edges` value. */
function boardRuns(from, to, edges, job) {
  const cuts = [from, ...edges.filter((e) => e > from && e < to), to].sort((a, b) => a - b);
  const boards = [];
  let n = 0; // the board's number along the run: its roll in `job`
  for (let i = 0; i < cuts.length - 1; i++) {
    let a = cuts[i];
    while (a < cuts[i + 1] - 0.01) {
      const bEnd = Math.min(cuts[i + 1], a + 0.15 + dice(job, n++)() * 0.07);
      boards.push([a, cuts[i + 1] - bEnd < 0.06 ? cuts[i + 1] : bEnd]);
      a = boards[boards.length - 1][1];
    }
  }
  return boards;
}

/**
 * A wall of vertical boards along one axis. `openings` are [a0, a1, y0, y1] along that axis; boards
 * stop at their edges. `at(a, y, w, h)` places a piece at that centre and size.
 */
function boardWall(from, to, top, openings, job, at) {
  const edges = openings.flatMap((o) => [o[0], o[1]]);
  for (const [a0, a1] of boardRuns(from, to, edges, job)) {
    const mid = (a0 + a1) / 2;
    const o = openings.find((o) => mid > o[0] && mid < o[1]);
    const spans = o
      ? [
          [0, o[2]],
          [o[3], top],
        ]
      : [[0, top]];
    for (const [y0, y1] of spans) if (y1 - y0 > 0.02) at(mid, (y0 + y1) / 2, a1 - a0 - 0.004, y1 - y0);
  }
}

const backOpenings = () => PLAN.backWindows.map((w) => [w.x0, w.x1, 0, PLAN.window.y1]);
const sideOpening = () => [PLAN.sideWindow.z0, PLAN.sideWindow.z1, PLAN.sideWindow.y0, PLAN.window.y1];

/**
 * Where the boards meet (m): `back` along the window wall (x), `side` and `left` along the side walls
 * (z), `floor` across the floor (x). The flood comes in through them (flood/leaks.js).
 */
export function boardSeams() {
  const { x0, x1, z0, z1 } = PLAN.room;
  const between = (from, to, openings, job) =>
    boardRuns(
      from,
      to,
      openings.flatMap((o) => [o[0], o[1]]),
      job,
    )
      .slice(1)
      .map(([a]) => a)
      .filter((a) => !openings.some((o) => a > o[0] - 0.1 && a < o[1] + 0.1)); // not behind a window's frame
  return {
    back: between(x0, x1, backOpenings(), 'room/walls/back'),
    side: between(z0, z1, [sideOpening()], 'room/walls/side'),
    left: between(z0, z1, [], 'room/walls/left'),
    floor: between(x0, x1, [], 'room/floor'),
  };
}

export function buildRoom(b) {
  const { x0, x1, z0, z1, top } = PLAN.room;
  const W = PLAN.window;
  // Floor: wide boards running towards the window wall, in staggered lengths.
  boardRuns(x0, x1, [], 'room/floor').forEach(([a0, a1], strip) => {
    let z = z0;
    let k = 0;
    while (z < z1) {
      const len = Math.min(z1 - z, 1.6 + dice('room/floor/length', strip, k++)() * 2.4);
      b.box('floor', a1 - a0 - 0.006, 0.03, len - 0.004, (a0 + a1) / 2, -0.015, z + len / 2);
      z += len;
    }
  });
  // A dark sub-floor under the boards, so the gaps between them never show the daylight below.
  b.box('frame', x1 - x0, 0.02, z1 - z0, (x0 + x1) / 2, -0.045, (z0 + z1) / 2, 0, 0, 0, 0);
  // Back wall (the window wall), boards outside the room line so the inner face is at z0.
  boardWall(x0, x1, top, backOpenings(), 'room/walls/back', (a, y, w, h) =>
    b.box('wall', w, h, 0.025, a, y, z0 - 0.0125, 0, 0, 0, THEME.wallTint),
  );
  // Right wall, with the window near the camera.
  const s = PLAN.sideWindow;
  boardWall(z0, z1, top, [sideOpening()], 'room/walls/side', (a, y, w, h) =>
    b.box('wall', 0.025, h, w, x1 + 0.0125, y, a, 0, 0, 0, THEME.wallTint),
  );
  // Left and front walls (out of shot: they close the room and cast shadows). Ceiling boards.
  boardWall(z0, z1, top, [], 'room/walls/left', (a, y, w, h) =>
    b.box('wall', 0.025, h, w, x0 - 0.0125, y, a, 0, 0, 0, THEME.wallTint),
  );
  boardWall(x0, x1, top, [], 'room/walls/front', (a, y, w, h) =>
    b.box('wall', w, h, 0.025, a, y, z1 + 0.0125, 0, 0, 0, THEME.wallTint),
  );
  for (const [a0, a1] of boardRuns(z0, z1, [], 'room/ceiling'))
    b.box('ceiling', x1 - x0, 0.02, a1 - a0 - 0.004, (x0 + x1) / 2, top + 0.01, (a0 + a1) / 2);
  for (let x = x0 + 0.6; x < x1; x += 1.2)
    b.place('ceiling', eased(0.1, 0.14, z1 - z0, 0.014), M(x, top - 0.07, (z0 + z1) / 2)); // beams, their edges chamfered

  // Window frames on the back wall: jambs with a bead along the opening, head, threshold, and the lattice rail.
  for (const w of PLAN.backWindows) {
    const cx = (w.x0 + w.x1) / 2;
    const ww = w.x1 - w.x0;
    const tall = W.y1 + 0.1;
    for (const s of [-1, 1]) {
      const x = cx + s * (ww / 2 + 0.035);
      b.place('frame', eased(0.07, tall, 0.09, 0.006), M(x, tall / 2, z0 - 0.01));
      b.place('frame', upright(BEAD, tall - 0.16), M(x - s * 0.016, tall / 2 + 0.08, z0 + 0.035));
      b.place('frame', eased(0.082, 0.16, 0.1, 0.008), M(x, 0.08, z0 - 0.005)); // the plinth block
    }
    b.place('frame', eased(ww + 0.22, 0.1, 0.1, 0.008), M(cx, W.y1 + 0.05, z0 - 0.005));
    b.place('frame', eased(ww + 0.14, 0.03, 0.12, 0.006), M(cx, 0.015, z0 - 0.01));
    b.place('frame', eased(ww, 0.06, 0.07, 0.01), M(cx, W.lattice + 0.03, z0 - 0.02));
    b.place('frame', eased(ww, 0.05, 0.06, 0.006), M(cx, 0.06, z0 - 0.02));
  }
  // Side window: its frame, a sill with a sawn apron under it, and the dado rail on the right wall.
  const sideways = (y, z, off = 0) => M(x1 - off, y, z, 0, -Math.PI / 2, 0); // front face into the room
  const mid = (s.z0 + s.z1) / 2;
  const wide = s.z1 - s.z0;
  for (const e of [-1, 1]) {
    const z = mid + e * (wide / 2 + 0.035);
    b.place('frame', eased(0.09, W.y1 + 0.1, 0.07, 0.006), M(x1 - 0.01, (W.y1 + 0.1) / 2, z));
    b.place('frame', upright(BEAD, W.y1 - s.y0), sideways((W.y1 + s.y0) / 2, z - e * 0.016, 0.055));
    b.place('frame', eased(0.1, 0.16, 0.082, 0.008), M(x1 - 0.005, 0.08, z));
  }
  b.place('frame', eased(0.1, 0.1, wide + 0.22, 0.008), M(x1 - 0.005, W.y1 + 0.05, mid));
  b.place('frame', eased(0.15, 0.032, wide + 0.2, 0.01), M(x1 - 0.03, s.y0, mid));
  b.place('frame', sillApron(wide + 0.02), sideways(s.y0 - 0.014, mid, 0.022));
  for (const [a, c] of [
    [z0, s.z0 - 0.07],
    [s.z1 + 0.07, z1],
  ]) {
    b.place('frame', moulding(DADO, c - a), sideways(PLAN.dado, (a + c) / 2));
    b.place('frame', moulding(SKIRTING, c - a), sideways(0, (a + c) / 2));
  }
  // Skirting along the window wall, between the frames, and a cornice under the ceiling.
  const gaps = [x0, ...PLAN.backWindows.flatMap((w) => [w.x0 - 0.075, w.x1 + 0.075]), x1];
  for (let k = 0; k < gaps.length; k += 2)
    if (gaps[k + 1] - gaps[k] > 0.03)
      b.place('frame', moulding(SKIRTING, gaps[k + 1] - gaps[k]), M((gaps[k] + gaps[k + 1]) / 2, 0, z0));
  b.place('frame', moulding(SKIRTING, z1 - z0), M(x0, 0, (z0 + z1) / 2, 0, Math.PI / 2, 0));
  b.place('frame', moulding(CORNICE, x1 - x0), M((x0 + x1) / 2, top, z0));
  b.place('frame', moulding(CORNICE, z1 - z0), sideways(top, (z0 + z1) / 2));
  b.place('frame', moulding(CORNICE, z1 - z0), M(x0, top, (z0 + z1) / 2, 0, Math.PI / 2, 0));
}
