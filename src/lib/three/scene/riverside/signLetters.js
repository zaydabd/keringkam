// The letters of the Assembly's name on its plinth (forecourt.js), as strokes: each letter is a list of
// lines through points in a unit box (x to the right, y up). Our own plain drawing, only the letters used.

export const STROKES = {
  A: [[[0, 0], [0.5, 1], [1, 0]], [[0.2, 0.36], [0.8, 0.36]]], // prettier-ignore
  D: [[[0, 0], [0, 1], [0.6, 1], [1, 0.72], [1, 0.28], [0.6, 0], [0, 0]]], // prettier-ignore
  E: [[[1, 1], [0, 1], [0, 0], [1, 0]], [[0, 0.5], [0.8, 0.5]]], // prettier-ignore
  G: [[[1, 0.82], [0.7, 1], [0.3, 1], [0, 0.72], [0, 0.28], [0.3, 0], [0.7, 0], [1, 0.22], [1, 0.48], [0.6, 0.48]]], // prettier-ignore
  I: [[[0.5, 0], [0.5, 1]]], // prettier-ignore
  K: [[[0, 0], [0, 1]], [[1, 1], [0, 0.4]], [[0.32, 0.6], [1, 0]]], // prettier-ignore
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]], // prettier-ignore
  R: [[[0, 0], [0, 1], [0.7, 1], [1, 0.84], [1, 0.64], [0.7, 0.48], [0, 0.48]], [[0.5, 0.48], [1, 0]]], // prettier-ignore
  S: [[[1, 0.86], [0.7, 1], [0.3, 1], [0, 0.82], [0, 0.62], [1, 0.38], [1, 0.18], [0.7, 0], [0.3, 0], [0, 0.14]]], // prettier-ignore
  U: [[[0, 1], [0, 0.26], [0.3, 0], [0.7, 0], [1, 0.26], [1, 1]]], // prettier-ignore
  W: [[[0, 1], [0.25, 0], [0.5, 0.72], [0.75, 0], [1, 1]]], // prettier-ignore
};

/** A letter's strokes as quads of `thick` in a box `width` x `height`: [[x, y] x 4], each run on past its ends so corners close. */
export function letterQuads(ch, width, height, thick) {
  const out = [];
  for (const line of STROKES[ch] ?? [])
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, ay] = [line[i][0] * width, line[i][1] * height];
      const [bx, by] = [line[i + 1][0] * width, line[i + 1][1] * height];
      const l = Math.hypot(bx - ax, by - ay);
      const x = ((bx - ax) / l) * (thick / 2),
        y = ((by - ay) / l) * (thick / 2);
      out.push([
        [ax - x + y, ay - y - x],
        [bx + x + y, by + y - x],
        [bx + x - y, by + y + x],
        [ax - x - y, ay - y + x],
      ]);
    }
  return out;
}
