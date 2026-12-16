// Top-down map of the outside trees and bushes: each copy, the 60 m squares their meshes are baked
// in, and the main picture's draw calls in each square. node research/memory/treemap.mjs out.png
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out = process.argv[2] ?? 'research/memory/treemap.png';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`http://localhost:5174/?debug=1&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(4000);
const res = await page.evaluate(() => {
  const I = window.__interior, R = I.renderer, flora = I.landscape.flora;
  I.stop();
  const inFlora = (o) => { for (let p = o; p; p = p.parent) if (p === flora) return true; return false; };
  const byCell = {};
  const real = R.renderBufferDirect.bind(R);
  R.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if (inFlora(object)) {
      const s = geometry.boundingSphere; const c = s ? `${Math.floor(s.center.x / 60)},${Math.floor(s.center.z / 60)}${s.radius > 60 ? ' wide' : ''}` : 'none';
      const e = (byCell[c] ??= { draws: 0, tris: 0, names: new Set() });
      e.draws++;
      const n = geometry.index ? geometry.index.count : geometry.attributes.position.count;
      e.tris += Math.round((geometry.isInstancedBufferGeometry ? n * geometry.instanceCount : Math.min(n, geometry.drawRange.count)) / 3);
      e.names.add(object.name.replace(/ \[.*$/, '').replace(/^\S+ /, ''));
    }
    return real(camera, scene, geometry, material, object, group);
  };
  I.draw();
  const placed = {};
  for (const p of I.landscape.floraPlaced) { const c = `${Math.floor(p.at[0] / 60)},${Math.floor(p.at[2] / 60)}`; placed[c] = (placed[c] ?? 0) + 1; }
  const cells = {};
  for (const [c, e] of Object.entries(byCell)) cells[c] = { draws: e.draws, tris: e.tris, parts: [...e.names] };
  return { cells, placed, eye: I.camera.position.toArray().map((v) => +v.toFixed(1)) };
});
console.log(JSON.stringify(res));
await browser.close();
