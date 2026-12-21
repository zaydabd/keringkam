// Pixel difference of two same-size PNGs: share of pixels that differ by more than a step, and a
// picture of where (red). node scripts/measure/diff.mjs a.png b.png out.png
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [a, b, out] = process.argv.slice(2);
const url = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
const r = await page.evaluate(
  async ([A, B]) => {
    const load = (s) =>
      new Promise((res) => {
        const i = new Image();
        i.onload = () => res(i);
        i.src = s;
      });
    const [ia, ib] = await Promise.all([load(A), load(B)]);
    const w = ia.width,
      h = ia.height;
    const get = (img) => {
      const c = new OffscreenCanvas(w, h);
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, w, h);
    };
    const da = get(ia),
      db = get(ib);
    const c = new OffscreenCanvas(w, h);
    const g = c.getContext('2d');
    const o = g.createImageData(w, h);
    let diff = 0,
      big = 0;
    for (let i = 0; i < da.data.length; i += 4) {
      const d = Math.max(
        Math.abs(da.data[i] - db.data[i]),
        Math.abs(da.data[i + 1] - db.data[i + 1]),
        Math.abs(da.data[i + 2] - db.data[i + 2]),
      );
      if (d > 2) diff++;
      if (d > 32) big++;
      const gray = ((da.data[i] + da.data[i + 1] + da.data[i + 2]) / 3) * 0.4;
      o.data[i] = d > 2 ? 255 : gray;
      o.data[i + 1] = d > 2 ? 0 : gray;
      o.data[i + 2] = d > 2 ? 0 : gray;
      o.data[i + 3] = 255;
    }
    g.putImageData(o, 0, 0);
    const blob = await c.convertToBlob();
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (const x of buf) s += String.fromCharCode(x);
    return {
      differ: +((diff / (w * h)) * 100).toFixed(3),
      differMuch: +((big / (w * h)) * 100).toFixed(3),
      png: btoa(s),
    };
  },
  [url(a), url(b)],
);
fs.writeFileSync(out, Buffer.from(r.png, 'base64'));
console.log(`pixels differing: ${r.differ}% (by more than 32 levels: ${r.differMuch}%)`);
await browser.close();
