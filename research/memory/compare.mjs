// Side by side: two screenshots, cropped at the same place. node compare.mjs a.png b.png out.png x y w h [labelA] [labelB]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [a, b, out, x, y, w, h, la = 'A', lb = 'B'] = process.argv.slice(2);
const url = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: Number(w) * 2, height: Number(h) + 30 } });
await page.setContent(`<body style="margin:0;font:16px sans-serif;background:#fff"><canvas id=c></canvas></body>`);
await page.evaluate(async ([A, B, x, y, w, h, la, lb]) => {
  const load = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = s; });
  const [ia, ib] = await Promise.all([load(A), load(B)]);
  const c = document.getElementById('c'); c.width = w * 2; c.height = h + 30;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingEnabled = false;
  g.drawImage(ia, x, y, w, h, 0, 30, w, h); g.drawImage(ib, x, y, w, h, w, 30, w, h);
  g.fillStyle = '#000'; g.fillText(la, 8, 20); g.fillText(lb, w + 8, 20);
}, [url(a), url(b), +x, +y, +w, +h, la, lb]);
await page.locator('#c').screenshot({ path: out });
await browser.close();
