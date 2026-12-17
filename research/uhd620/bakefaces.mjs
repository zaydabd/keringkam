// The baked sky's six cube faces as one strip PNG (linear values, sqrt for a rough gamma): node research/uhd620/bakefaces.mjs out.png
import { chromium } from 'playwright-core';
const out = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 } });
await page.goto('http://localhost:5174/?debug=1&quality=lightest', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.waitForTimeout(6000);
const url = await page.evaluate(() => {
  const I = window.__interior; const k = I.takram.bake; const r = I.renderer;
  const S = 512; const buf = new Uint16Array(S * S * 4);
  const half = (h) => { const e = (h & 0x7c00) >> 10, f = h & 0x03ff; return e === 0 ? 2 ** -14 * (f / 1024) : 2 ** (e - 15) * (1 + f / 1024); };
  const c = document.createElement('canvas'); c.width = S * 6; c.height = S; const g = c.getContext('2d'); const img = g.createImageData(S * 6, S);
  for (let f = 0; f < 6; f++) { r.readRenderTargetPixels(k.cubes[k.shown], 0, 0, S, S, buf, f);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = ((S - 1 - y) * S + x) * 4, o = (y * S * 6 + f * S + x) * 4; for (let ch = 0; ch < 3; ch++) img.data[o + ch] = Math.min(255, Math.sqrt(half(buf[i + ch])) * 255); img.data[o + 3] = 255; } }
  g.putImageData(img, 0, 0); return c.toDataURL();
});
(await import('node:fs')).writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
