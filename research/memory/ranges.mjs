// The plants' vertex attributes: their names, sizes and value ranges (before any packing).
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`${process.argv[2] ?? 'http://localhost:5174'}/?debug=1&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
console.log(await page.evaluate(() => {
  const r = {};
  window.__interior.scene.traverse((o) => {
    const g = o.geometry; if (!g || !g.attributes.windRoot) return;
    for (const [n, a] of Object.entries(g.attributes)) {
      if (!a.array) continue;
      const k = `${n}/${a.itemSize}/${a.array.constructor.name}`;
      const e = (r[k] ??= [Infinity, -Infinity, 0]);
      for (let i = 0; i < a.array.length; i++) { const v = a.array[i]; if (v < e[0]) e[0] = v; if (v > e[1]) e[1] = v; }
      e[2] += a.array.byteLength;
    }
  });
  return JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, [a, b, n]]) => [k, [+a.toFixed(3), +b.toFixed(3), +(n / 2 ** 20).toFixed(0) + 'MB']])), null, 0);
}));
await browser.close();
