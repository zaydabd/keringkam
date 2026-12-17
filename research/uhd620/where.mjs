// The scene pass's big draws (window shot, a preset): triangles, distance of the mesh's box from the camera, box size.
// node research/uhd620/where.mjs out.json [--url=http://localhost:5174] [--q=quality=low] [--shot=out.png]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const out = argv.find((a) => !a.startsWith('--')) ?? 'where.json';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`${args.url ?? 'http://localhost:5174'}/?debug=1&${args.q ?? 'quality=low'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(3000);
const rows = await page.evaluate(() => {
  const I = window.__interior; I.stop();
  const { renderer, camera, composer } = I;
  const T = window.__THREE ?? null;
  let phase = 'other'; const m = new Map();
  const orig = renderer.renderBufferDirect.bind(renderer);
  renderer.renderBufferDirect = (cam, scene, geometry, material, object, group) => {
    const index = geometry.index, pos = geometry.attributes.position;
    let start = 0, count = index ? index.count : pos ? pos.count : 0;
    const dr = geometry.drawRange; start = Math.max(start, dr.start); count = Math.min(count, dr.start + dr.count) - start;
    if (group) { const gs = Math.max(start, group.start), ge = Math.min(start + count, group.start + group.count); start = gs; count = ge - gs; }
    let tris = Math.max(0, count) / 3;
    if (object.isInstancedMesh) tris *= object.count; else if (geometry.isInstancedBufferGeometry) tris *= Math.min(geometry.instanceCount, geometry._maxInstanceCount ?? Infinity);
    const key = `${phase}${cam === camera ? '' : '*'}`;
    const e = m.get(object) ?? { pass: key, name: object.name, tris: 0, draws: 0, mat: material.type + (material.name ? ':' + material.name : '') };
    e.tris += tris; e.draws++; m.set(object, e);
    return orig(cam, scene, geometry, material, object, group);
  };
  for (const pass of composer.passes) { const name = pass.constructor.name === 'RenderPass' ? 'scene' : pass.constructor.name; const r = pass.render.bind(pass); pass.render = (...a) => { phase = name; const x = r(...a); phase = 'other'; return x; }; }
  const lm = I.landscape.renderMirror.bind(I.landscape); I.landscape.renderMirror = (...a) => { phase = 'mirror'; const r = lm(...a); phase = 'other'; return r; };
  I.draw();
  renderer.renderBufferDirect = orig;
  const cp = camera.getWorldPosition(camera.position.clone());
  const out = [];
  for (const [o, e] of m) {
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox?.();
    let dist = null, size = null;
    if (g.boundingBox && !o.isInstancedMesh) { const b = g.boundingBox.clone().applyMatrix4(o.matrixWorld); dist = +b.distanceToPoint(cp).toFixed(1); const s = b.getSize(cp.clone()); size = [s.x, s.y, s.z].map((v) => Math.round(v)); }
    out.push({ ...e, tris: Math.round(e.tris), dist, size, parent: o.parent?.name ?? '' });
  }
  return out.sort((a, b) => b.tris - a.tris);
});
fs.writeFileSync(out, JSON.stringify(rows, null, 1));
for (const r of rows.slice(0, 45)) console.log(String(r.tris).padStart(7), String(r.draws).padStart(3), r.pass.padEnd(10), String(r.dist).padStart(6), JSON.stringify(r.size).padEnd(16), r.name, '<', r.parent);
const tot = {}; for (const r of rows) { tot[r.pass] = tot[r.pass] ?? [0, 0]; tot[r.pass][0] += r.tris; tot[r.pass][1] += r.draws; } console.log(tot);
if (args.shot) await page.screenshot({ path: args.shot });
await browser.close();
