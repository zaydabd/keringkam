// Frame-to-frame brightness of the picture over N real frames (the loop running): each frame's
// canvas, shrunk to 64x36, its mean luminance and its biggest jump from the frame before.
// node research/memory/flicker.mjs [shot] [frames] [query]   e.g. window 180 "quality=high"
import { chromium } from 'playwright-core';
const [shot = 'window', n = '180', q = 'quality=high'] = process.argv.slice(2);
const base = process.env.URL ?? 'http://localhost:5174/';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
await page.goto(`${base}?perf=60&${q}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate((s) => window.__interior.setShot(s, true), shot);
await page.waitForTimeout(5000);
const run = (keep) => page.evaluate(async ([frames, keep]) => {
  const I = window.__interior;
  if (keep !== null) I.shadows.setKeepStill(keep);
  const gl = I.renderer.domElement;
  const c = new OffscreenCanvas(64, 36), g = c.getContext('2d', { willReadFrequently: true });
  const out = []; let prev = null;
  await new Promise((done) => {
    let k = 0;
    const tick = () => {
      g.drawImage(gl, 0, 0, 64, 36);
      const d = g.getImageData(0, 0, 64, 36).data;
      let sum = 0, jump = 0, moved = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        sum += l;
        if (prev) { const j = Math.abs(l - prev[i >> 2]); jump = Math.max(jump, j); if (j > 24) moved++; }
      }
      const lum = new Float32Array(d.length / 4);
      for (let i = 0; i < d.length; i += 4) lum[i >> 2] = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      out.push({ mean: +(sum / lum.length).toFixed(2), jump: Math.round(jump), moved });
      prev = lum;
      if (++k < frames) requestAnimationFrame(tick); else done();
    };
    requestAnimationFrame(tick);
  });
  return out;
}, [+n, keep]);
const summary = (name, r) => {
  const means = r.map((f) => f.mean);
  const flips = r.filter((f) => f.moved > 40).length;
  console.log(name, 'mean', Math.min(...means), '-', Math.max(...means), 'frames with >40 of 2304 cells jumping >24:', flips, '/', r.length);
  console.log('  ', r.slice(0, 60).map((f) => f.moved).join(' '));
};
summary('kept still on ', await run(true));
summary('kept still off', await run(false));
console.log('errors', errors.slice(0, 3));
await browser.close();
