// The baked sky's cube: mean colour of each face (half float), and of the painted dome's face render.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 } });
await page.goto('http://localhost:5174/?debug=1&quality=lightest', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.waitForTimeout(6000);
console.log(await page.evaluate(() => {
  const I = window.__interior; const k = I.takram.bake; const r = I.renderer;
  const S = 512, n = 16; const buf = new Uint16Array(n * n * 4);
  const half = (h) => { const s = (h & 0x8000) >> 15, e = (h & 0x7c00) >> 10, f = h & 0x03ff; return (s ? -1 : 1) * (e === 0 ? 2 ** -14 * (f / 1024) : e === 31 ? NaN : 2 ** (e - 15) * (1 + f / 1024)); };
  const mean = (rt, face) => { r.readRenderTargetPixels(rt, S / 2 - n / 2, S / 2 - n / 2, n, n, buf, face); const m = [0, 0, 0, 0]; for (let i = 0; i < buf.length; i++) m[i % 4] += half(buf[i]) / (n * n); return m.map((v) => +v.toFixed(3)); };
  return JSON.stringify({ shown: k.shown, faces: [0, 1, 2, 3, 4, 5].map((f) => mean(k.cubes[k.shown], f)), face: mean(k.faceTarget) });
}));
await browser.close();
