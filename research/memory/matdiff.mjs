// Why two plant meshes of one part and square were not joined: the material values that differ.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://localhost:5174/?debug=1&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
const r = await page.evaluate(async () => {
  const { materialKey } = await import('/src/lib/three/vegetation/joinMeshes.js');
  const roots = []; window.__interior.scene.traverse((o) => o.name === 'flora-stylised' && o.children.length > 50 && roots.push(o));
  const root = roots[0];
  const out = {};
  const by = new Map();
  for (const o of root.children) if (o.isMesh && o.visible) {
    const part = o.name.replace(/^\S+ /, '').replace(/ \(joined.*$/, '').replace(/ \[.*$/, '');
    const cell = o.name.match(/\[[^\]]*\]/)?.[0];
    const k = part + cell + o.layers.mask;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(o);
  }
  const diffs = {};
  for (const [k, list] of by) {
    if (list.length < 2) continue;
    const [a, b] = list.map((o) => JSON.parse(materialKey(o.material)));
    const walk = (x, y, path) => {
      if (JSON.stringify(x) === JSON.stringify(y)) return;
      if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x)) { for (const key of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[key], y[key], `${path}.${key}`); return; }
      if (Array.isArray(x) && Array.isArray(y) && x.length === y.length && path.split('.').length < 3) { x.forEach((v, i) => walk(v, y[i], `${path}[${i}]`)); return; }
      diffs[path] = (diffs[path] ?? 0) + 1;
      if (!out[path]) out[path] = [k, JSON.stringify(x)?.slice(0, 120), JSON.stringify(y)?.slice(0, 120)];
    };
    walk(a, b, '');
    // other key parts
    const [p, q] = list;
    for (const f of ['castShadow', 'receiveShadow', 'frustumCulled']) if (p[f] !== q[f]) diffs[f] = (diffs[f] ?? 0) + 1;
    if (p.customDepthMaterial !== q.customDepthMaterial && materialKey(p.customDepthMaterial) !== materialKey(q.customDepthMaterial)) diffs.depth = (diffs.depth ?? 0) + 1;
    if (JSON.stringify(p.userData) !== JSON.stringify(q.userData)) diffs.userData = (diffs.userData ?? 0) + 1;
    const ak = (g) => Object.entries(g.attributes).map(([n, a]) => `${n}:${a.itemSize}:${a.array?.constructor.name}`).sort().join();
    if (ak(p.geometry) !== ak(q.geometry)) { diffs.attrs = (diffs.attrs ?? 0) + 1; out.attrs ??= [k, ak(p.geometry), ak(q.geometry)]; }
  }
  return { groups: by.size, diffs, examples: out };
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
