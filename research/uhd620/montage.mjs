// Crops the same region from several PNGs side by side, labelled: node montage.mjs out.png x,y,w,h a.png b.png ...
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [out, box, ...files] = process.argv.slice(2);
const [x, y, w, h] = box.split(',').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true });
const page = await b.newPage();
const png = await page.evaluate(async ({ srcs, names, x, y, w, h }) => {
  const c = new OffscreenCanvas(w * srcs.length, h + 20); const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < srcs.length; i++) {
    const img = await new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.src = srcs[i]; });
    g.drawImage(img, x, y, w, h, i * w, 20, w, h);
    g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(names[i], i * w + 4, 15);
  }
  const blob = await c.convertToBlob(); const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (const v of u) s += String.fromCharCode(v); return btoa(s);
}, { srcs: files.map((f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`), names: files.map((f) => f.split(/[\\/]/).pop()), x, y, w, h });
fs.writeFileSync(out, Buffer.from(png, 'base64'));
await b.close();
