// What vertex data the page still holds, by attribute name (after dropping the copies on the GPU).
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`${process.argv[2] ?? 'http://localhost:5174'}/?debug=1&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(8000);
console.log(await page.evaluate(() => {
  const seen = new Set(), by = {}, plant = {};
  window.__interior.scene.traverse((o) => {
    const g = o.geometry; if (!g) return;
    const isPlant = !!(g.attributes.windRoot);
    for (const [n, a] of [...Object.entries(g.attributes), ['index', g.index]]) {
      const arr = a?.array; if (!arr || seen.has(arr.buffer)) continue; seen.add(arr.buffer);
      const k = `${isPlant ? 'plant' : 'other'} ${n}`; by[k] = (by[k] ?? 0) + arr.buffer.byteLength;
    }
  });
  return JSON.stringify(Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => [k, +(v / 2 ** 20).toFixed(0)])));
}));
await browser.close();
