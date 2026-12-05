// One cloud of the cloud layers (cloudLayers.js), painted on its own canvas with the detail real
// cumulus shows (the user, 2026-12-05: "redo the clouds abit in a ways that it has more detail";
// the references: wind-review/godray-guides/clouds-rays-refs.png, Wikimedia Commons' cumulus and
// crepuscular-ray photos, Clip Studio Tips' cloud painting, mclelun's painted cumulus):
// - Lumps on lumps: big lobes along a domed top, each with smaller bumps on its top (cauliflower),
//   lower lobes in front of higher ones.
// - Lit from the sun's side: each lump white toward the light, grey on its far side, and grey in
//   the folds where a lump in front shades the one behind.
// - A flat grey-blue base, darker just above it.
// - Ragged: wisps trailing off the ends, a few torn bits apart from the mass, and in a broken cloud
//   (higher up, round the sun) separate clumps and holes, whose gaps the god rays come through
//   (post/cloudRays.js).
// - A small map of its thickness, for the light through it seen toward the sun (cloudLayers.js:
//   the thick body greyer, the thin edges bright, the silver lining).
// The watercolour's paper-white tops and crisp-edged greys are kept. Every number is a design choice.

import * as THREE from 'three';
import { rng, canvas, texture, css, vary, blot, detail, setPaintDetail } from '../paint/core.js';
import { washOutline } from './sky.js';

export const CUMULUS = {
  tall: [0.2, 0.12], // the mass's height, of its width (near ones; far ones flatter)
  spacing: 16, // px of width per big lobe (at scale 1)
  size: [0.13, 0.07], // a big lobe's radius, of the clump's width (fuller in the middle)
  aspect: [1.2, 0.95], // a lobe's width and height, of its radius
  rough: 0.15, // how far a lobe's outline wanders
  bumps: [2, 4], // small bumps on a big lobe's top
  bump: [0.3, 0.22], // their radius, of their lobe's
  fold: [0.45, 0.25], // the grey on a lump's side away from the light
  crisp: 0.6, // the share of lumps whose grey is a crisp-edged wash (the rest soft)
  contact: 0.4, // the grey a lump casts on the one behind it (the folds)
  base: { rise: 0.45, opacity: 0.55, pool: 0.45, fade: 2.5 }, // the grey-blue base: share of the height it rises, its strength, the darker band just above the base, px the base fades over
  wisps: [1, 3], // trailing wisps a side
  torn: [0, 3], // torn bits apart from the mass
  clumps: [1, 3], // a broken cloud's clumps (1 .. 1 + this at broken 1)
  notches: [1, 3], // ragged gaps up into a broken cloud's base (at broken 1)
  thick: { size: 96, blur: 0.035 }, // the thickness map: px across; blur, of its width
  grain: 0.25, // granules in the greys, per 100 px²
};

/** A closed path along a unit outline `pts` at (cx, cy), rx by ry (smoothed through midpoints). */
function trace(m, pts, cx, cy, rx, ry) {
  const n = pts.length;
  const P = (i) => [cx + pts[i % n][0] * rx, cy + pts[i % n][1] * ry];
  const [x0, y0] = P(0), [x1, y1] = P(1);
  m.beginPath();
  m.moveTo((x0 + x1) / 2, (y0 + y1) / 2);
  for (let i = 1; i <= n; i++) {
    const [xa, ya] = P(i), [xb, yb] = P(i + 1);
    m.quadraticCurveTo(xa, ya, (xa + xb) / 2, (ya + yb) / 2);
  }
  m.closePath();
}

/**
 * Paints one cumulus `width` px wide at the sky's scale `scale` and `k` times the paint detail, lit
 * from `light` (a unit 2D direction on the card toward the sun, y down), `broken` (0 whole .. 1 in
 * clumps with gaps), `tall` (its height, times the usual), `gap` (the gaps between its clumps, of its width: from .. to). Returns { texture, thick (its thickness map), aspect (height / width), base
 * (the share of the height from the top where its flat base is), alpha (a small copy of its
 * coverage and brightness for the cover over the sun: { w, h, data }, 2 values a texel, 0..1) }.
 */
export function paintCumulusCard(seed, colours, { width, scale, k = 2, light = [-0.35, -0.94], broken = 0, tall = 1, gap = [0.05, 0.12] }) {
  const P = CUMULUS;
  const C = { lit: css(colours.lit), body: css(colours.body), shade: css(colours.shade), pool: css(colours.pool) };
  const r = rng(seed);
  const was = setPaintDetail(detail * k);
  const s = scale;
  const w = width;
  const W = Math.ceil(w * 1.7);
  const H = Math.ceil(w * 1.05);
  const [c, m] = canvas(W, H);
  const base = H * 0.88;
  const x = W / 2;
  const L = { x: light[0], y: light[1] };
  const tallness = vary(r, P.tall) * tall * (0.45 + 0.55 * Math.min(1, s));

  // 1. The clumps: one whole mass, or a broken cloud's few, with gaps between.
  const clumps = [];
  const n = 1 + Math.round(broken * vary(r, P.clumps) * r());
  if (n === 1) clumps.push({ cx: x, w, top: w * tallness });
  else {
    const shares = Array.from({ length: n }, () => 0.5 + r());
    const sum = shares.reduce((a, b) => a + b, 0);
    const space = w * (gap[0] + (gap[1] - gap[0]) * r());
    const span = w - space * (n - 1);
    let at = x - w / 2;
    for (const sh of shares) {
      const cw = (span * sh) / sum;
      clumps.push({ cx: at + cw / 2, w: cw, top: cw * tallness * (0.8 + 0.5 * r()) });
      at += cw + space;
    }
  }

  // 2. The lumps: big lobes along each clump's dome (and a row low along its base, the body), each
  // with small bumps on its top. Drawn high first, so lower lumps come in front.
  const lumps = [];
  for (const cl of clumps) {
    const count = Math.max(3, Math.round(cl.w / (P.spacing * Math.max(0.6, s))));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.2 + 0.6 * r()) / count;
      const hump = Math.sin(Math.PI * t) ** 0.7;
      const rad = cl.w * vary(r, P.size) * (0.55 + 0.45 * hump);
      const lift = hump * cl.top * (0.55 + 0.45 * r());
      const lobe = { x: cl.cx + (t - 0.5) * cl.w, y: base - lift - rad * 0.1, rad, lift, pts: washOutline(r, P.rough), bump: false };
      lumps.push(lobe);
      // its bumps sit round its top, behind it (drawn first: the lobe's own edge shades them)
      for (let b = Math.round(vary(r, P.bumps) * (0.4 + 0.6 * hump)); b > 0; b--) {
        const a = -Math.PI * (0.15 + 0.7 * r());
        lumps.push({ x: lobe.x + Math.cos(a) * rad * P.aspect[0] * 0.8, y: lobe.y + Math.sin(a) * rad * P.aspect[1] * 0.8, rad: rad * vary(r, P.bump), lift: lift + rad * 0.5, pts: washOutline(r, P.rough), bump: true });
      }
    }
    // the body along the base
    const row = Math.max(2, Math.round(cl.w / (cl.top * 0.9 + 1)));
    for (let i = 0; i < row; i++) {
      const t = (i + 0.5) / row;
      const rad = (cl.w / row) * (0.7 + 0.3 * r());
      lumps.push({ x: cl.cx + (t - 0.5) * cl.w * 0.9, y: base - rad * 0.35, rad, lift: -1, pts: washOutline(r, P.rough), bump: false });
    }
  }
  // torn bits: small lumps apart from the mass, at its sides and a little above
  for (let tb = Math.round(vary(r, P.torn)); tb > 0; tb--) {
    const side = r() < 0.5 ? -1 : 1;
    const cl = side < 0 ? clumps[0] : clumps.at(-1);
    const bx = cl.cx + side * cl.w * (0.55 + 0.12 * r()), by = base - cl.top * (0.05 + 0.25 * r());
    const br = cl.w * (0.02 + 0.025 * r());
    // a short flat run of small lumps, not a ball
    for (let q = 3 + Math.floor(r() * 3); q > 0; q--) lumps.push({ x: bx + (r() - 0.5) * br * 4, y: by + (r() - 0.5) * br * 0.5, rad: br * (0.5 + 0.6 * r()), lift: 0, pts: washOutline(r, P.rough * 1.5), bump: true, torn: true });
  }
  lumps.sort((a, b) => b.lift - a.lift);
  // what is painted, for the crop (reading the canvas back to find it cost a second for the sky)
  const box = { x0: x, x1: x, y0: base };
  const reach = (bx0, bx1, by0) => {
    box.x0 = Math.min(box.x0, bx0);
    box.x1 = Math.max(box.x1, bx1);
    box.y0 = Math.min(box.y0, by0);
  };
  for (const l of lumps) reach(l.x - l.rad * P.aspect[0] * 1.35, l.x + l.rad * P.aspect[0] * 1.35, l.y - l.rad * P.aspect[1] * 1.35);

  const [aw, ah] = P.aspect;
  for (const l of lumps) {
    const rx = l.rad * aw, ry = l.rad * ah;
    // the fold: this lump shades the one behind it, just outside its edge away from the light
    // (two copies, the outer fainter: a soft edge without a blur, which is slow on the CPU canvas)
    m.globalCompositeOperation = 'source-atop';
    m.fillStyle = `rgba(${C.shade},${P.contact * 0.5})`;
    for (const k of [1.16, 1.06]) {
      trace(m, l.pts, l.x - L.x * l.rad * 0.18, l.y - L.y * l.rad * 0.18, rx * k, ry * k);
      m.fill();
    }
    // the lump: paper white with a firm edge
    m.globalCompositeOperation = 'source-over';
    trace(m, l.pts, l.x, l.y, rx, ry);
    m.fillStyle = `rgb(${C.lit})`;
    m.fill();
    // its grey on the side away from the light: a soft gradient, or a crisp-edged wash
    m.save();
    m.clip();
    const fold = vary(r, P.fold) * (l.torn ? 0.6 : 1);
    if (r() < P.crisp) {
      trace(m, washOutline(r, P.rough * 1.3), l.x - L.x * rx * 0.42, l.y - L.y * ry * 0.42, rx * 0.95, ry * 0.9);
      m.fillStyle = `rgba(${C.body},0.9)`;
      m.fill();
      m.fillStyle = `rgba(${C.shade},${fold * 0.8})`;
      m.fill();
      m.strokeStyle = `rgba(${C.shade},${fold * 0.5})`; // the dried rim
      m.lineWidth = 0.7;
      m.stroke();
    } else {
      const g = m.createRadialGradient(l.x + L.x * rx * 0.45, l.y + L.y * ry * 0.45, 0, l.x + L.x * rx * 0.45, l.y + L.y * ry * 0.45, Math.max(rx, ry) * 1.55);
      g.addColorStop(0, `rgba(${C.lit},0)`);
      g.addColorStop(0.45, `rgba(${C.body},0.5)`);
      g.addColorStop(0.75, `rgba(${C.shade},${fold})`);
      g.addColorStop(1, `rgba(${C.shade},${Math.min(1, fold * 1.3)})`);
      m.fillStyle = g;
      m.fillRect(l.x - rx * 1.2, l.y - ry * 1.2, rx * 2.4, ry * 2.4);
    }
    m.restore();
  }

  // 3. The base: grey-blue rising from the flat base, darker just above it, pooled in places.
  m.globalCompositeOperation = 'source-atop';
  for (const cl of clumps) {
    const g = m.createLinearGradient(0, base - cl.top * P.base.rise, 0, base);
    g.addColorStop(0, `rgba(${C.shade},0)`);
    g.addColorStop(0.6, `rgba(${C.shade},${P.base.opacity * 0.6})`);
    g.addColorStop(0.88, `rgba(${C.shade},${P.base.opacity})`);
    g.addColorStop(1, `rgba(${C.pool},${P.base.pool})`);
    m.fillStyle = g;
    m.fillRect(cl.cx - cl.w, base - cl.top * P.base.rise, cl.w * 2, cl.top * P.base.rise + 2);
    for (let q = 1 + Math.floor(r() * 3); q > 0; q--) {
      const px = cl.cx + (r() - 0.5) * cl.w * 0.7, py = base - cl.top * (0.05 + 0.12 * r()), pr = cl.w * (0.05 + 0.06 * r());
      trace(m, washOutline(r, P.rough * 1.5), px, py, pr, pr * 0.3);
      m.fillStyle = `rgba(${C.pool},0.3)`;
      m.fill();
      m.fillStyle = `rgba(${C.pool},0.5)`;
      for (let g2 = Math.round(((pr * pr * 0.3) / 100) * P.grain * 10); g2 > 0; g2--) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * pr;
        m.fillRect(px + Math.cos(a) * d, py + Math.sin(a) * d * 0.3, 1, 1);
      }
    }
  }
  // the flat base: cut level, fading over a few px
  m.globalCompositeOperation = 'destination-out';
  const fadeTop = base - P.base.fade * Math.max(1, s);
  const fade = m.createLinearGradient(0, fadeTop, 0, base);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  m.fillStyle = fade;
  m.fillRect(0, fadeTop, W, base - fadeTop);
  m.fillStyle = '#000';
  m.fillRect(0, base, W, H - base);

  // 4. A broken cloud's notches: ragged gaps up into its base, between the lumps (the god rays
  // come through them, and between the clumps).
  for (let h = Math.round(broken * vary(r, P.notches)); h > 0; h--) {
    const cl = clumps[Math.floor(r() * clumps.length)];
    const hx = cl.cx + (r() - 0.5) * cl.w * 0.8, hr = cl.w * (0.02 + 0.04 * r());
    trace(m, washOutline(r, P.rough * 2.5), hx, base, hr, cl.top * (0.08 + 0.17 * r()));
    m.fillStyle = '#000';
    m.fill();
  }

  // 5. Wisps: thin soft streaks trailing off the ends at the base.
  m.globalCompositeOperation = 'source-over';
  for (const side of [-1, 1]) {
    const cl = side < 0 ? clumps[0] : clumps.at(-1);
    for (let q = Math.round(vary(r, P.wisps)); q > 0; q--) {
      const wx = cl.cx + side * cl.w * (0.4 + 0.2 * r()), wy = base - cl.top * (0.05 + 0.25 * r());
      const len = cl.w * (0.12 + 0.18 * r()), th = Math.max(1, cl.top * (0.03 + 0.04 * r()));
      blot(m, 1e7, wx + side * len * 0.4, wy, len / 2, th, C.body, 0.45 + 0.3 * r());
      reach(wx + side * len * 0.4 - len / 2, wx + side * len * 0.4 + len / 2, wy - th);
    }
  }
  setPaintDetail(was);
  return finish(c, base, W, H, box);
}

/** Crops the card to what was painted (`box`, design px); makes its small copy and its thickness map. */
function finish(c, base, W, H, box) {
  const k = c.width / W;
  const pad = 4;
  const x0 = Math.max(0, Math.floor(box.x0 * k) - pad);
  const y0 = Math.max(0, Math.floor(box.y0 * k) - pad);
  const x1 = Math.min(c.width - 1, Math.ceil(box.x1 * k) + pad);
  const y1 = Math.min(c.height - 1, Math.ceil(base * k) + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const o = out.getContext('2d', { willReadFrequently: true });
  o.drawImage(c, x0, y0, cw, ch, 0, 0, cw, ch);
  // The small copy: coverage (alpha) and brightness (linear), 64 texels across.
  const sw = 64, sh = Math.max(4, Math.round((64 * ch) / cw));
  const sc = document.createElement('canvas');
  sc.width = sw;
  sc.height = sh;
  const sg = sc.getContext('2d', { willReadFrequently: true });
  sg.drawImage(out, 0, 0, sw, sh);
  const sp = sg.getImageData(0, 0, sw, sh).data;
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const data = new Float32Array(sw * sh * 2);
  for (let i = 0; i < sw * sh; i++) {
    data[i * 2] = sp[i * 4 + 3] / 255;
    data[i * 2 + 1] = 0.2126 * lin(sp[i * 4]) + 0.7152 * lin(sp[i * 4 + 1]) + 0.0722 * lin(sp[i * 4 + 2]);
  }
  // The thickness: the coverage blurred (deep inside the mass 1, toward its edges and holes less).
  const T = CUMULUS.thick;
  const tw = T.size, th = Math.max(4, Math.round((T.size * ch) / cw));
  const tc = document.createElement('canvas');
  tc.width = tw;
  tc.height = th;
  const tg = tc.getContext('2d', { willReadFrequently: true });
  tg.filter = `blur(${T.blur * tw}px)`;
  tg.drawImage(out, 0, 0, tw, th);
  const thick = new THREE.CanvasTexture(tc);
  thick.colorSpace = THREE.NoColorSpace;
  return { texture: texture(out, [1, 1], false), thick, aspect: ch / cw, base: (base * (c.height / H) - y0) / ch, alpha: { w: sw, h: sh, data } };
}
