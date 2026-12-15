// The Kuching trees in the window view, copy by copy: which design, how far from the window, and
// their triangles split into branches and leaves; and each design's triangles at each detail.
// node research/kuching-budget/diag.mjs <out.json> [--url=http://localhost:5174]
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const argv = process.argv.slice(2);
const out = argv.find((a) => !a.startsWith('--')) ?? 'diag.json';
const base = (argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5174').slice(6);
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`${base}/?debug=1&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(2000);
const result = await page.evaluate(async () => {
  const I = window.__interior;
  I.stop();
  const { scene, camera } = I;
  camera.updateMatrixWorld();
  const eye = camera.position;
  // Copies, by their windRoot (one per copy), in the visible view meshes of the Kuching trees.
  const copies = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || !/^kuchingTree\|/.test(o.name) || / \(lite\)| \(hidden, mirror\)/.test(o.name) || !o.layers.test(camera.layers)) return;
    let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false;
    if (!vis) return;
    const g = o.geometry, root = g.attributes.windRoot, idx = g.index?.array;
    const [, seed, lod] = o.name.split(' ')[0].split('|');
    const part = o.name.split(' ')[1];
    const n = idx ? idx.length : g.attributes.position.count;
    for (let t = 0; t < n; t += 3) {
      const v = idx ? idx[t] : t;
      const k = `${root.getX(v).toFixed(1)},${root.getZ(v).toFixed(1)}`;
      if (!copies.has(k)) copies.set(k, { at: [root.getX(v), root.getZ(v)], seed: +seed, lod, name: o.name.split(' ')[0], branches: 0, leaves: 0, crown: 0 });
      copies.get(k)[part] = (copies.get(k)[part] ?? 0) + 1;
    }
  });
  const list = [...copies.values()].map((c) => ({ ...c, d: Math.round(Math.hypot(c.at[0] - eye.x, c.at[1] - eye.z)) }));
  // Each design's triangles at each detail, by level of branch (tree.js createTree).
  const { plant, DESIGN_BY_SEED } = await import('/src/lib/three/vegetation/plants/kuchingTree.js');
  const designs = {};
  for (const [seed, variant] of [[1], [2], [3], [5], [3, 'tabebuiaDense']]) {
    const name = variant ?? DESIGN_BY_SEED[(seed - 1) % 5];
    designs[name] = {};
    for (const detail of [1, 0.8, 0.6, 0.4, 0.2, 0, -0.5, -1]) {
      const t = plant.create({ seed, variant, detail });
      designs[name][detail] = { ...t.stats.triangles, levels: t.stats.levels, cards: t.stats.leaves, clumps: t.stats.clumps };
      t.dispose();
    }
  }
  return { list, designs };
});
fs.writeFileSync(out, JSON.stringify(result, null, 1));
const sum = {};
for (const c of result.list) {
  const k = `${c.lod === 'far' ? 'blob' : c.seed % 5 === 3 ? 'pink' : 'detailed'} seed ${c.seed}`;
  sum[k] ??= { copies: 0, branches: 0, leaves: 0, crown: 0, dmin: 1e9, dmax: 0 };
  const s = sum[k];
  s.copies++; s.branches += c.branches; s.leaves += c.leaves; s.crown += c.crown; s.dmin = Math.min(s.dmin, c.d); s.dmax = Math.max(s.dmax, c.d);
}
console.log(JSON.stringify(sum, null, 1));
for (const [n, d] of Object.entries(result.designs)) console.log(n, JSON.stringify(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, `${v.stems}/${v.leaves}`]))), JSON.stringify(d[1].levels));
await browser.close();
