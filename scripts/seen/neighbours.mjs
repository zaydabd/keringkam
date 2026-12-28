// A picture can miss a long thin triangle that falls between two rows of pixels, and another screen's rows can hit it: a
// bright line then showed through a wall. So a thin one next to a triangle that shows is taken to show too (record.mjs).

const RINGS = 3; // a side of a board is two triangles, and only one of them touches the board's face
// Radians, as the eye sees it: a line under two pixels of a phone's window view, and long enough to catch the eye.
const THIN = 0.003;
const LONG = 0.02;

const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a) => Math.hypot(...a);

/** Whether triangle `t` of `corners` is a thin line from `eye`, on the side it is drawn on. */
function isThinFrom(eye, corners, t, bothSides) {
  const rays = [0, 1, 2].map((k) => minus(corners.subarray(t * 9 + k * 3, t * 9 + k * 3 + 3), eye));
  // the three rays turn one way round when its front faces the eye
  if (!bothSides && dot(rays[0], cross(rays[1], rays[2])) >= 0) return false;
  const [a, b, c] = rays.map((ray) => ray.map((v) => v / length(ray)));
  const sides = [minus(b, a), minus(c, b), minus(a, c)];
  const longest = Math.max(...sides.map(length));
  return longest > LONG && length(cross(sides[0], sides[1])) < THIN * longest;
}

/**
 * Marks with `bit` the thin neighbours of the triangles that have it. `marks`: a mesh's triangles' marks; `corners`: nine numbers
 * each; `spots`: a number for each corner, the same where corners meet; `eyes`: the places they are seen from ([x, y, z],
 * in the mesh's space). `bothSides`: the back of a triangle is drawn too.
 */
export function markNeighbours({ marks, corners, spots, bit, eyes, bothSides }) {
  const alongEdge = new Map(); // two spots -> the triangles along them
  const edgesOf = (t) =>
    [0, 1, 2].map((k) => {
      const [a, b] = [spots[t * 3 + k], spots[t * 3 + ((k + 1) % 3)]];
      return Math.min(a, b) * spots.length + Math.max(a, b);
    });
  for (let t = 0; t < marks.length; t++)
    for (const edge of edgesOf(t)) {
      if (!alongEdge.has(edge)) alongEdge.set(edge, []);
      alongEdge.get(edge).push(t);
    }
  let from = [...marks.keys()].filter((t) => marks[t] & bit);
  for (let ring = 0; ring < RINGS; ring++) {
    const next = [];
    for (const t of from)
      for (const edge of edgesOf(t))
        for (const near of alongEdge.get(edge)) {
          if (marks[near] & bit || !eyes.some((eye) => isThinFrom(eye, corners, near, bothSides))) continue;
          marks[near] |= bit;
          next.push(near);
        }
    from = next;
  }
}
