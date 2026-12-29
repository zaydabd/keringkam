// The smaller copies (mip levels) of a leaf's cut-out picture, made here, not by the graphics card.
//
// Plain averaging loses small leaves: the leaf fills about a third of its card, so in the smallest
// copies every texel averages under the 0.5 cut and the whole leaf is dropped. On Very High in a small
// window (960 x 540) nearly all the far bank's trees vanished (2026-12-22). Here a copy that keeps a
// smaller share of its texels than the full picture has its alpha raised until that share passes.
// The other copies are the plain averages the graphics card would make.

const CUT = 0.5; // the shaders' alpha cut (tree.js, the ink's mask, the shadows)
const PASS = Math.ceil(CUT * 255);

const passing = (data) => {
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] >= PASS) n++;
  return n;
};

/** The next copy down: half the size, each texel the average of four. `weighted`: colour from the leaf only. */
function halve({ data, width }, weighted) {
  const w = width / 2;
  const out = new Uint8Array(w * w * 4);
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0];
      let alpha = 0,
        weight = 0;
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const i = ((y * 2 + dy) * width + x * 2 + dx) * 4;
        const k = weighted ? data[i + 3] : 1;
        for (let c = 0; c < 3; c++) sum[c] += data[i + c] * k;
        weight += k;
        alpha += data[i + 3];
      }
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = weight ? Math.round(sum[c] / weight) : 0;
      out[o + 3] = Math.round(alpha / 4);
    }
  return { data: out, width: w, height: w };
}

/** All the copies of a square RGBA cut-out (bytes, a power of two across), the full picture first. */
export function cutoutMips(data, size) {
  const share = passing(data) / (size * size);
  const levels = [{ data, width: size, height: size }];
  while (levels.at(-1).width > 1) {
    const from = levels.at(-1);
    let next = halve(from, false);
    const need = Math.ceil(share * next.width * next.width);
    if (passing(next.data) < need) {
      next = halve(from, true); // raised texels show the leaf's colour, not the empty card's black
      const alphas = [];
      for (let i = 3; i < next.data.length; i += 4) alphas.push(next.data[i]);
      const least = alphas.sort((a, b) => b - a)[need - 1];
      if (least > 0)
        for (let i = 3; i < next.data.length; i += 4)
          next.data[i] = Math.min(255, Math.ceil((next.data[i] * PASS) / least));
    }
    levels.push(next);
  }
  return levels;
}
