// Painted textures for the room: planks, the curtains' batik, the pictures and the plate, and the
// soft glows under the furniture.

import { rng, canvas, texture, css, vary, wrapX, blot, brushDabs, detail, setPaintDetail } from '../paint/core.js';

/**
 * Wood planks. One tile is 2 m along the grain (canvas x) by 0.5 m across (canvas y), so with
 * UVs in metres the texture repeat is (0.5, 2). The pattern (themes/interior.js WOOD.grainMarks)
 * sets how many marks of each kind and how big and strong they are; a pattern with `weathering`
 * also gets the silver streaks and checks of sun-bleached timber, on the greyer paper.
 */
export function paintPlanks(seed = 1, { colours: C, pattern: P }) {
  const r = rng(seed);
  const W = 1024;
  const H = 256;
  const [c, g] = canvas(W, H);
  g.fillStyle = P.weathering ? C.paperWeathered : C.paper;
  g.fillRect(0, 0, W, H);

  // Watercolour blots: big soft patches of warmer and cooler wood.
  const B = P.blots;
  for (let i = 0; i < B.count; i++) {
    const warm = r() < B.warmShare;
    blot(
      g,
      W,
      r() * W,
      r() * H,
      vary(r, B.length),
      vary(r, B.width),
      warm ? css(C.blotWarm) : css(C.blotPale),
      vary(r, B.opacity),
    );
  }

  // Broad soft streaks of lighter and darker wood.
  const S = P.streaks;
  for (let i = 0; i < S.count; i++) {
    const y0 = r() * H;
    const h = vary(r, S.width);
    const a = vary(r, S.opacity);
    const k = 1 + Math.floor(r() * S.waves);
    const ph = r() * Math.PI * 2;
    const amp = vary(r, S.sway);
    g.fillStyle = r() < S.lightShare ? `rgba(${css(C.streakLight)},${a})` : `rgba(${css(C.streakDark)},${a})`;
    g.beginPath();
    for (let x = 0; x <= W; x += 16) g.lineTo(x, y0 + Math.sin((x / W) * Math.PI * 2 * k + ph) * amp);
    for (let x = W; x >= 0; x -= 16) g.lineTo(x, y0 + h + Math.sin((x / W) * Math.PI * 2 * k + ph + 0.6) * amp);
    g.fill();
  }

  // Grain strokes, as if drawn with a fine brush; some sweep around a knot.
  g.lineCap = 'round';
  const L = P.lines;
  const K = P.knots;
  const knots = [];
  for (let i = 0; i < K.count; i++) knots.push([r() * W, 30 + r() * (H - 60), vary(r, K.size)]);
  for (let i = 0; i < L.count; i++) {
    const y0 = r() * H;
    const amp = vary(r, L.sway);
    const k = 1 + Math.floor(r() * L.waves);
    const ph = r() * Math.PI * 2;
    const x0 = r() * W;
    const len = vary(r, L.length);
    g.strokeStyle = `rgba(${css(C.line)},${vary(r, L.opacity)})`;
    g.lineWidth = vary(r, L.width);
    wrapX(W, (dx) => {
      g.beginPath();
      for (let x = 0; x <= len; x += 6) {
        const X = x0 + x;
        let y = y0 + Math.sin((X / W) * Math.PI * 2 * k + ph) * amp;
        for (const [kx, ky, kr] of knots) {
          const dxk = ((X - kx + W * 1.5) % W) - W / 2;
          const push = Math.exp(-(dxk * dxk) / (kr * kr * 9)) * kr * 1.6;
          y += Math.sign(y - ky || 1) * push * Math.exp(-((y - ky) ** 2) / (kr * kr * 6));
        }
        g.lineTo(X + dx, y);
      }
      g.stroke();
    });
  }
  for (const [x, y, rx] of knots) {
    wrapX(W, (dx) => {
      g.fillStyle = `rgba(${css(C.knot)},${K.opacity})`;
      g.beginPath();
      g.ellipse(x + dx, y, rx * 0.45, rx * 0.25, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `rgba(${css(C.knot)},${K.ringOpacity})`;
      g.lineWidth = K.ringWidth;
      for (let k = 1; k <= K.rings; k++) {
        g.beginPath();
        g.ellipse(x + dx, y, rx * (0.5 + k * 0.45), rx * (0.3 + k * 0.22), 0, 0, Math.PI * 2);
        g.stroke();
      }
    });
  }

  if (P.weathering) {
    // sun-bleached silver streaks and dark checks (short cracks along the grain)
    const { silver: Sv, checks: Ck } = P.weathering;
    for (let i = 0; i < Sv.count; i++) {
      const y = r() * H;
      const x = r() * W;
      g.fillStyle = `rgba(${css(C.silver)},${vary(r, Sv.opacity)})`;
      wrapX(W, (dx) => g.fillRect(x + dx, y, vary(r, Sv.length), vary(r, Sv.width)));
    }
    for (let i = 0; i < Ck.count; i++) {
      const y = r() * H;
      const x = r() * W;
      const len = vary(r, Ck.length);
      g.strokeStyle = `rgba(${css(C.check)},${vary(r, Ck.opacity)})`;
      g.lineWidth = vary(r, Ck.width);
      wrapX(W, (dx) => {
        g.beginPath();
        g.moveTo(x + dx, y);
        g.quadraticCurveTo(x + dx + len / 2, y + (r() - 0.5) * 4, x + dx + len, y + (r() - 0.5) * 3);
        g.stroke();
      });
    }
  }

  // Dry-brush highlights: broken light dashes along the grain.
  const Sh = P.sheen;
  for (let i = 0; i < Sh.count; i++) {
    const y = r() * H;
    let x = r() * W;
    const end = x + Sh.length[0] + r() * Sh.length[1];
    g.fillStyle = `rgba(${css(C.sheen)},${vary(r, Sh.opacity)})`;
    while (x < end) {
      const w = vary(r, Sh.dash);
      wrapX(W, (dx) => g.fillRect(x + dx, y + (r() - 0.5) * 2, w, Sh.thickness));
      x += w + Sh.gap[0] + r() * Sh.gap[1];
    }
  }
  if (P.dabs) brushDabs(g, W, H, r, P.dabs, [C.streakDark, C.streakLight]);
  return texture(c, [0.5, 2]);
}

// --- Flowers, leaves and tendrils ----------------------------------------------------------------------
// The hand the curtains' batik, the pictures and the plate are painted with. Sizes in design pixels.

/** A closed shape through `pts` with soft corners. */
function softShape(g, pts) {
  const n = pts.length;
  g.beginPath();
  for (let k = 0; k <= n; k++) {
    const [x0, y0] = pts[k % n];
    const [x1, y1] = pts[(k + 1) % n];
    if (k === 0) g.moveTo((x0 + x1) / 2, (y0 + y1) / 2);
    else g.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
}

/** One petal pointing along +x, `R` long and `w` wide, its tip ruffled by `r`. */
function petal(g, r, R, w) {
  const v = (k) => k * (0.93 + r() * 0.14);
  softShape(g, [
    [0, 0],
    [R * 0.3, -w * 0.3],
    [R * 0.6, -v(w * 0.62)],
    [v(R * 0.94), -v(w * 0.6)],
    [v(R * 1.08), -w * 0.22],
    [v(R * 0.98), 0],
    [v(R * 1.08), w * 0.22],
    [v(R * 0.94), v(w * 0.6)],
    [R * 0.6, v(w * 0.62)],
    [R * 0.3, w * 0.3],
  ]);
}

/**
 * A five-petalled flower (bunga raya, the hibiscus): petals with a deep throat and fine veins,
 * outlined in `edge`, and a pollen-tipped stamen. C: { petal, deep, edge, heart }.
 */
function paintFlower(g, r, x, y, R, C, { line = 1.6, petals = 5, stamen = true } = {}) {
  const turn = r() * Math.PI * 2;
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.lineJoin = g.lineCap = 'round';
  for (let k = 0; k < petals; k++) {
    g.save();
    g.rotate((k / petals) * Math.PI * 2 + (r() - 0.5) * 0.12);
    petal(g, r, R, (R * 4.9) / petals);
    g.fillStyle = C.petal;
    g.fill();
    g.strokeStyle = C.edge;
    g.lineWidth = line;
    g.stroke();
    // the throat: deeper colour running out along the veins
    const throat = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.8);
    throat.addColorStop(0, `rgba(${css(C.deep)},0.95)`);
    throat.addColorStop(0.45, `rgba(${css(C.deep)},0.45)`);
    throat.addColorStop(1, `rgba(${css(C.deep)},0)`);
    g.fillStyle = throat;
    g.fill();
    g.strokeStyle = `rgba(${css(C.deep)},0.55)`;
    g.lineWidth = line * 0.5;
    for (const s of [-0.34, -0.12, 0.12, 0.34]) {
      g.beginPath();
      g.moveTo(R * 0.2, s * R * 0.2);
      g.quadraticCurveTo(R * 0.5, s * R * 0.8, R * (0.86 - Math.abs(s) * 0.3), s * R * 1.1);
      g.stroke();
    }
    g.restore();
  }
  g.fillStyle = C.heart;
  g.beginPath();
  g.arc(0, 0, R * 0.12, 0, Math.PI * 2);
  g.fill();
  if (stamen) {
    g.strokeStyle = C.heart;
    g.lineWidth = line * 1.2;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(R * 0.3, R * 0.05, R * 0.55, R * 0.26);
    g.stroke();
    for (let k = 0; k < 7; k++) {
      g.beginPath();
      g.arc(R * (0.42 + 0.03 * k), R * (0.14 + 0.03 * k) + (k % 2 ? 1 : -1) * R * 0.05, R * 0.035, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}

/** A leaf from (x, y) towards `angle`, with a midrib and side veins. C: { leaf, leafDeep, edge }. */
function paintLeaf(g, x, y, L, angle, C, { line = 1.4, wide = 0.42 } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const w = L * wide;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(L * 0.25, -w * 0.75, L * 0.65, -w * 0.62, L, L * 0.06);
  g.bezierCurveTo(L * 0.68, w * 0.62, L * 0.25, w * 0.6, 0, 0);
  g.fillStyle = C.leaf;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = `rgba(${css(C.leafDeep)},0.55)`; // the lower half in shade
  g.fillRect(0, L * 0.02, L, w);
  g.restore();
  g.strokeStyle = C.edge;
  g.lineWidth = line;
  g.stroke();
  g.lineWidth = line * 0.6;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(L * 0.5, 0, L * 0.94, L * 0.05);
  for (let k = 1; k < 5; k++)
    for (const s of [-1, 1]) {
      g.moveTo(L * 0.18 * k, L * 0.01);
      g.lineTo(L * (0.18 * k + 0.12), s * w * 0.34);
    }
  g.stroke();
  g.restore();
}

/** A tendril (sulur): a stem from (x, y) that ends in a curl. */
function paintTendril(g, x, y, L, angle, side, style, width) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.strokeStyle = style;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(L * 0.35, side * L * 0.3, L * 0.7, side * L * 0.1);
  for (let k = 0; k <= 16; k++) {
    const a = -side * Math.PI * 0.4 + side * k * 0.36;
    const q = L * 0.2 * (1 - k / 20);
    g.lineTo(L * 0.74 + Math.cos(a) * q, side * L * 0.28 + Math.sin(a) * q);
  }
  g.stroke();
  g.restore();
}

/**
 * Curtain cloth: hand-drawn batik. Hibiscus flowers with leaves and tendrils, each outlined where
 * the wax kept the dye out, on an unevenly dyed ground sown with small dots (isen). 'drape': rust
 * flowers and slate-blue leaves on cream-grey. 'valance': cream and ochre on rust, with a border
 * of bamboo shoots (pucuk rebung) along its hem, the tile's bottom edge. One tile is 0.5 m square
 * (repeat 2) and wraps both ways.
 */
export function paintCurtain(seed = 12, { colours: C, pattern: P }) {
  const r = rng(seed);
  const S = 256;
  const was = setPaintDetail(detail * 2); // fine lines: twice the room's texels
  const [c, g] = canvas(S, S);
  setPaintDetail(was);
  g.fillStyle = C.ground;
  g.fillRect(0, 0, S, S);
  // uneven dye
  const D = P.dye;
  for (let i = 0; i < D.count; i++)
    blot(
      g,
      S,
      r() * S,
      r() * S,
      vary(r, D.size),
      vary(r, D.size),
      r() < D.darkShare ? css(C.dye[0]) : css(C.dye[1]),
      vary(r, D.opacity),
    );
  // Draws the same strokes at every place they show, so the tile wraps.
  const tiled = (reach, x, y, draw) => {
    const s0 = Math.floor(r() * 1e9);
    for (const dx of [-S, 0, S])
      for (const dy of [-S, 0, S]) {
        const [X, Y] = [x + dx, y + dy];
        if (X > -reach && X < S + reach && Y > -reach && Y < S + reach) draw(rng(s0), X, Y);
      }
  };
  const B = P.batik;
  // isen: small dots in loose rows
  g.fillStyle = C.wax;
  for (let i = 0; i < B.dots.count; i++) {
    const [x, y, q] = [r() * S, r() * S, vary(r, B.dots.size)];
    g.globalAlpha = B.dots.opacity;
    tiled(6, x, y, (_, X, Y) => {
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.arc(X + k * 4.2, Y + Math.sin(k + x) * 1.6, q, 0, Math.PI * 2);
        g.fill();
      }
    });
  }
  g.globalAlpha = 1;
  const leaves = { leaf: C.leaf, leafDeep: C.leafDeep, edge: C.wax };
  for (const [fx, fy, kind] of B.flowers) {
    const F = C.flowers[kind];
    const R = B.radius[kind];
    const [x, y] = [fx * S, fy * S];
    const a0 = r() * Math.PI * 2;
    const n = B.leaves[kind];
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2 + (r() - 0.5) * 0.4;
      const L = R * (1.0 + r() * 0.25);
      const from = R * 0.62;
      const side = r() < 0.5 ? 1 : -1;
      tiled(R * 3, x, y, (_, X, Y) => {
        const at = (q, b) => [X + Math.cos(b) * q, Y + Math.sin(b) * q];
        paintTendril(g, ...at(from, a + 0.62), R * 1.25, a + 0.62, side, C.wax, 1.5);
        paintLeaf(g, ...at(from, a), L, a, leaves, { line: 1.5 });
      });
    }
    tiled(R * 1.2, x, y, (q, X, Y) =>
      paintFlower(g, q, X, Y, R, { ...F, edge: C.wax }, { line: 1.8, stamen: kind === 0 }),
    );
  }
  if (P.border) {
    const { height, shoots, line } = P.border;
    const y0 = S - height;
    g.fillStyle = C.border.ground;
    g.fillRect(0, y0, S, height);
    g.fillStyle = C.border.line;
    for (const y of [y0, y0 + line * 2.4, S - line * 2.2]) g.fillRect(0, y, S, line);
    const w = S / shoots;
    const [foot, tip] = [S - line * 3.6, y0 + line * 4.4];
    for (let k = 0; k < shoots; k++) {
      const x = (k + 0.5) * w;
      const shoot = (q, style) => {
        g.fillStyle = style;
        g.beginPath();
        g.moveTo(x - w * 0.46 * q, foot);
        g.quadraticCurveTo(x - w * 0.2 * q, (foot + tip) / 2, x, foot + (tip - foot) * q);
        g.quadraticCurveTo(x + w * 0.2 * q, (foot + tip) / 2, x + w * 0.46 * q, foot);
        g.fill();
      };
      shoot(1, C.border.line);
      shoot(0.72, C.border.shoot);
      shoot(0.4, C.border.line);
      g.fillStyle = C.border.line;
      g.beginPath();
      g.arc(k * w, tip + 2.5, 1.7, 0, Math.PI * 2);
      g.arc(S, tip + 2.5, k ? 0 : 1.7, 0, Math.PI * 2);
      g.fill();
    }
  }
  // brush streaks down the cloth (folds catch the paint)
  const St = P.streaks;
  for (let i = 0; i < St.count; i++) {
    g.fillStyle =
      r() < St.darkShare
        ? `rgba(${css(C.streaks[0])},${vary(r, St.darkOpacity)})`
        : `rgba(${css(C.streaks[1])},${vary(r, St.lightOpacity)})`;
    g.fillRect(r() * S, 0, vary(r, St.width), S);
  }
  if (P.dabs) brushDabs(g, S, S, r, P.dabs, C.streaks);
  return texture(c, [2, 2]);
}

/** Where each painted thing sits in paintDecor's atlas of 3 x 2 square tiles: [column, row from the top]. */
export const DECOR = { hibiscus: [0, 0], pea: [1, 0], orchid: [2, 0], pitcher: [0, 1], plate: [1, 1] };

/** Moves a flat piece's UVs (0..1) into its tile of the atlas. */
export function decorUVs(g, tile) {
  const [tx, ty] = DECOR[tile];
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (tx + uv.getX(i)) / 3, (1 - ty + uv.getY(i)) / 2);
  return g;
}

/**
 * The pictures and the plate: flower studies on cream paper (hibiscus, butterfly pea, orchid), a
 * pitcher plant, and a plate with a flowered rim, in the DECOR atlas.
 */
export function paintDecor(seed = 14, { colours: C, pattern: P }) {
  const r = rng(seed);
  const T = 256;
  const [c, g] = canvas(T * 3, T * 2);
  g.lineCap = g.lineJoin = 'round';
  const line = P.line;
  const tile = (name, draw) => {
    const [tx, ty] = DECOR[name];
    g.save();
    g.beginPath();
    g.rect(tx * T, ty * T, T, T);
    g.clip();
    g.translate(tx * T, ty * T);
    draw();
    g.restore();
  };
  const paper = () => {
    g.fillStyle = C.paper;
    g.fillRect(0, 0, T, T);
    for (let i = 0; i < P.wash.count; i++)
      blot(g, T * 4, r() * T, r() * T, vary(r, P.wash.size), vary(r, P.wash.size), css(C.wash), P.wash.opacity);
  };
  const stem = (pts, w = 4) => {
    g.strokeStyle = C.leafDeep;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(...pts[0]);
    g.quadraticCurveTo(...pts[1], ...pts[2]);
    g.stroke();
  };
  const leaves = { leaf: C.leaf, leafDeep: C.leafDeep, edge: C.ink };
  const lf = (x, y, L, a, wide) => paintLeaf(g, x, y, L, a, leaves, { line: line * 0.8, wide });
  // The studies hang as diamonds: their up is the tile's top right corner (hangings.js turns them).
  const study = (name, F, draw) =>
    tile(name, () => {
      paper();
      g.translate(T / 2, T / 2);
      g.rotate(Math.PI / 4);
      draw({ ...F, edge: C.ink });
    });
  study('hibiscus', C.studies.hibiscus, (F) => {
    stem([
      [6, 128],
      [-14, 60],
      [0, 0],
    ]);
    lf(0, 74, 74, -2.55);
    lf(2, 84, 78, -0.55);
    lf(-4, 40, 58, -2.95);
    paintFlower(g, r, 6, -18, 62, F, { line });
    paintFlower(g, r, -52, 26, 22, F, { line, stamen: false });
  });
  study('pea', C.studies.pea, (F) => {
    stem([
      [-6, 128],
      [18, 40],
      [-8, -84],
    ]);
    for (const [x, y, L, a] of [
      [6, 78, 50, -0.35],
      [6, 66, 50, -2.7],
      [6, 16, 44, -0.6],
      [0, -30, 38, -2.6],
    ])
      lf(x, y, L, a, 0.62);
    for (const [x, y, R] of [
      [34, -26, 34],
      [-38, 18, 32],
      [-10, -78, 26],
    ])
      paintFlower(g, r, x, y, R, F, { line, petals: 4, stamen: false });
  });
  study('orchid', C.studies.orchid, (F) => {
    stem([
      [-20, 128],
      [40, 20],
      [-30, -92],
    ]);
    lf(-14, 112, 92, -2.5, 0.26);
    lf(-10, 112, 92, -0.7, 0.26);
    for (const [x, y, R] of [
      [10, 34, 32],
      [30, -18, 32],
      [-2, -52, 27],
      [-34, -86, 20],
    ])
      paintFlower(g, r, x, y, R, F, { line, petals: 5, stamen: false });
  });
  // The pitcher plant (periuk kera), an upright picture: only the tile's middle 3/4 is shown.
  tile('pitcher', () => {
    paper();
    const F = C.studies.pitcher;
    stem([
      [96, 250],
      [104, 120],
      [128, 26],
    ]);
    lf(102, 176, 92, -2.35, 0.3);
    lf(108, 120, 92, -0.75, 0.3);
    lf(120, 60, 62, -2.6, 0.3);
    stem(
      [
        [184, 66],
        [214, 74],
        [168, 124],
      ],
      2.6,
    );
    g.beginPath(); // the jug
    g.moveTo(134, 132);
    g.bezierCurveTo(134, 168, 122, 214, 150, 222);
    g.bezierCurveTo(182, 226, 178, 168, 172, 128);
    g.closePath();
    const body = g.createLinearGradient(0, 126, 0, 226);
    body.addColorStop(0, F.petal);
    body.addColorStop(1, F.heart);
    g.fillStyle = body;
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = line;
    g.stroke();
    g.strokeStyle = `rgba(${css(F.deep)},0.6)`;
    g.lineWidth = line * 0.8;
    for (const k of [0.25, 0.5, 0.75]) {
      g.beginPath();
      g.moveTo(134 + 38 * k, 136);
      g.quadraticCurveTo(132 + 42 * k, 180, 140 + 26 * k, 214);
      g.stroke();
    }
    g.fillStyle = F.deep; // its mouth and lid
    g.strokeStyle = C.ink;
    g.lineWidth = line;
    g.beginPath();
    g.ellipse(153, 130, 21, 8, -0.1, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = F.petal;
    g.beginPath();
    g.ellipse(166, 112, 19, 8, -0.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  });
  tile('plate', () => {
    const Pl = C.plate;
    g.fillStyle = Pl.glaze;
    g.fillRect(0, 0, T, T);
    g.translate(T / 2, T / 2);
    const ring = (q, w, style) => {
      g.strokeStyle = style;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, q * (T / 2), 0, Math.PI * 2);
      g.stroke();
    };
    ring(0.84, 40, `rgba(${css(Pl.band)},0.9)`);
    ring(0.975, 7, Pl.gold);
    ring(0.675, 3, Pl.gold);
    const leavesOn = { leaf: Pl.leaf, leafDeep: Pl.band, edge: Pl.glaze };
    const flowerOn = { petal: Pl.flower, deep: Pl.flowerDeep, heart: Pl.gold, edge: Pl.glaze };
    for (let k = 0; k < 8; k++) {
      g.save();
      g.rotate((k / 8) * Math.PI * 2);
      g.translate(T * 0.42, 0);
      for (const s of [-1, 1])
        paintLeaf(g, 0, s * 9, 24, (s * Math.PI) / 2 - s * 0.35, leavesOn, { line: 1.2, wide: 0.5 });
      paintFlower(g, r, 0, 0, 14, flowerOn, { line: 1.2, stamen: false });
      g.restore();
    }
    for (let k = 0; k < 5; k++) paintLeaf(g, 0, 0, 58, (k / 5) * Math.PI * 2 + 0.3, leavesOn, { line: 1.4, wide: 0.4 });
    paintFlower(g, r, 0, 0, 34, flowerOn, { line: 1.6 });
  });
  return texture(c, [1, 1], false);
}

/**
 * Soft light (alpha in the red channel is not used: colour and alpha together), for glows and floor
 * sheen. 'round' is a soft spot; 'contact' keeps a solid middle and fades only in its outer half
 * (the dark spot right round a foot).
 */
export function paintGlow(kind = 'round') {
  const S = 128;
  const [c, g] = canvas(S, S);
  if (kind === 'round' || kind === 'contact') {
    const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    if (kind === 'contact') grad.addColorStop(0.35, 'rgba(255,255,255,0.95)');
    grad.addColorStop(kind === 'contact' ? 0.6 : 0.45, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
  } else {
    // floor sheen: bright near the window (canvas top), fading into the room, broken into streaks
    const r = rng(15);
    for (let x = 0; x < S; x++) {
      const k = 0.55 + r() * 0.45;
      const grad = g.createLinearGradient(0, 0, 0, S);
      grad.addColorStop(0, `rgba(255,255,255,${k})`);
      grad.addColorStop(0.5, `rgba(255,255,255,${k * 0.35})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(x, 0, 1, S);
    }
    const edge = g.createLinearGradient(0, 0, S, 0);
    edge.addColorStop(0, 'rgba(0,0,0,1)');
    edge.addColorStop(0.2, 'rgba(0,0,0,0)');
    edge.addColorStop(0.8, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = edge;
    g.fillRect(0, 0, S, S);
  }
  const t = texture(c, [1, 1], false);
  return t;
}
