// The scene's meshes by where they sit (their top groups), how many draw, how many materials, and which move
// (matrixWorld changes over 3 s, or wind / an onBeforeRender hook). node research/memory/meshes.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const errs = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() !== 'log' && /error|warn/.test(m.type()) && !/404/.test(m.text()) && errs.push(m.text().slice(0, 200)));
const { PRESETS } = await import('file:///D:/Downloads/keringkam/src/lib/three/scene/settings/quality.js');
const over = process.env.LS ? JSON.parse(process.env.LS) : null;
if (over) { const { label, ...high } = PRESETS.high; await page.addInitScript((v) => localStorage.setItem('keringkam.graphics', v), JSON.stringify({ ...high, ...over })); }
await page.goto(`http://localhost:5174/?debug=1${over ? '' : '&quality=high'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(3000);
const r = await page.evaluate(async () => {
  const { scene, renderer, camera } = window.__interior;
  const meshes = [];
  scene.traverse((o) => (o.isMesh || o.isLine || o.isPoints) && meshes.push(o));
  const before = new Map(meshes.map((m) => [m, m.matrixWorld.elements.slice()]));
  // which are drawn this frame
  const drawn = new Set();
  for (const m of meshes) { const f = m.onBeforeRender; m.__f = f; m.onBeforeRender = function (...a) { drawn.add(this); return f.apply(this, a); }; }
  await new Promise((r) => setTimeout(r, 3000));
  for (const m of meshes) m.onBeforeRender = m.__f;
  const path = (o) => { const p = []; for (let q = o.parent; q && q !== scene; q = q.parent) p.unshift(q.name || q.type); return p; };
  const rows = meshes.map((m) => {
    const e = before.get(m), moved = m.matrixWorld.elements.some((v, i) => Math.abs(v - e[i]) > 1e-6);
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const wind = mats.some((x) => x?.userData?.wind || /wind/i.test(x?.name ?? '') || x?.onBeforeCompile?.toString().includes('wind'));
    return { path: path(m), name: m.name, drawn: drawn.has(m), moved, wind, hook: m.__f !== m.constructor.prototype.onBeforeRender && m.__f?.toString().length > 20, inst: !!m.isInstancedMesh, mats: mats.map((x) => x?.uuid), mtype: mats[0]?.type, tris: m.geometry?.index ? m.geometry.index.count / 3 : (m.geometry?.attributes.position?.count ?? 0) / 3, layers: m.layers.mask };
  });
  return rows;
});
fs.writeFileSync('research/memory/meshes.json', JSON.stringify(r));
const drawn = r.filter((x) => x.drawn);
console.log('meshes', r.length, 'drawn in 3 s', drawn.length);
{ const f = drawn.filter((x) => x.path.at(-1) === 'flora-stylised' && x.path.length === 2); const c = {}; for (const x of f) { const k = x.name.replace(/^\S+\|\S* /, '').replace(/ \(joined.*$/, '').replace(/ \[.*$/, ''); c[k] = (c[k] ?? 0) + 1; } console.log('outside plants', f.length, JSON.stringify(c)); }
if (process.env.SHORT) { console.log('errors', JSON.stringify(errs.slice(0, 10))); await browser.close(); process.exit(0); }
const by = new Map();
for (const x of drawn) {
  const k = x.path.slice(0, 3).join(' / ') || '(scene)';
  const b = by.get(k) ?? { n: 0, moved: 0, wind: 0, hook: 0, mats: new Set(), tris: 0, names: new Map() };
  b.n++; b.moved += x.moved; b.wind += x.wind; b.hook += x.hook; b.mats.add(x.mats[0]); b.tris += x.tris;
  b.names.set(x.name, (b.names.get(x.name) ?? 0) + 1);
  by.set(k, b);
}
for (const [k, b] of [...by].sort((a, b) => b[1].n - a[1].n)) console.log(String(b.n).padStart(4), `mats ${b.mats.size}`.padEnd(8), `moved ${b.moved} wind ${b.wind} hook ${b.hook}`.padEnd(24), k, '|', [...b.names].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, c]) => `${n || '-'}×${c}`).join(', '));
console.log('errors', JSON.stringify(errs.slice(0, 10)));
await browser.close();
