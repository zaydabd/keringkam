// Graphics-card size of the plants' vertex data by part (leaves, branches, ...), from each attribute's
// count and item size (works after the page's copies are dropped), and how much of it the leaves could
// save if packed (step 3's guess: the 4-byte numbers that need only 1-2 bytes).
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
if (process.env.LS) await page.addInitScript((v) => localStorage.setItem('keringkam.graphics', v), process.env.LS);
await page.goto(`${process.argv[2] ?? 'http://localhost:5174'}/?debug=1${process.env.LS ? '' : '&quality=high'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(6000);
console.log(await page.evaluate(() => {
  const seen = new Set(), by = {}, attrs = {};
  window.__interior.scene.traverse((o) => {
    const g = o.geometry; if (!g || !g.attributes.windRoot) return;
    const part = / (leaves|branches|stems|blobs|bracts|flowers)/.exec(o.name)?.[1] ?? (o.name.split(' ')[1] || 'other');
    for (const [n, a] of [...Object.entries(g.attributes), ['index', g.index]]) {
      if (!a || seen.has(a)) continue; seen.add(a);
      const bytes = a.gpuBytes ?? a.array?.byteLength ?? 0;
      by[part] = (by[part] ?? 0) + bytes;
      if (part === 'leaves') attrs[n] = (attrs[n] ?? 0) + bytes;
    }
  });
  const mb = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(v / 2 ** 20).toFixed(0)]));
  return JSON.stringify({ byPart: mb(by), leafAttributes: mb(attrs) });
}));
await browser.close();
