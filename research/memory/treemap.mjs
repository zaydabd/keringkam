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
const data = await page.evaluate(() => {
  const I = window.__interior, R = I.renderer, flora = I.landscape.flora;
  I.stop();
  const inFlora = (o) => { for (let p = o; p; p = p.parent) if (p === flora) return true; return false; };
  const drawn = [];
  let on = false;
  const real = R.renderBufferDirect.bind(R);
  R.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if (on && inFlora(object)) drawn.push(object.name);
    return real(camera, scene, geometry, material, object, group);
  };
  const rp = I.composer.passes.find((p) => p.constructor.name === 'RenderPass');
  const f = rp.render.bind(rp);
  rp.render = (...a) => { on = true; const r = f(...a); on = false; return r; };
  I.draw();
  const cam = I.camera, d = cam.getWorldDirection(new cam.position.constructor());
  return { placed: I.landscape.floraPlaced.map((p) => ({ id: p.id, x: p.at[0], z: p.at[2], r: p.radius, blob: !!p.blob })), drawn, eye: [cam.position.x, cam.position.z], dir: [d.x, d.z], fov: cam.fov * cam.aspect };
});
await page.close();
const CH = 60;
const cells = new Map();
for (const name of data.drawn) {
  const m = name.match(/\[(-?\d+),(-?\d+)\]/);
  const key = m && !/\(trunks\)/.test(name) ? `${m[1]},${m[2]}` : 'all';
  const part = /\(trunks\)/.test(name) ? 'trunks' : /leaves and bracts/.test(name) ? 'bougainvillea' : /\bcrown/.test(name) ? 'crowns' : /\bbranches/.test(name) ? 'branches' : /\bstems/.test(name) ? 'stems' : /\bleaves/.test(name) ? 'leaves' : 'other';
  if (!cells.has(key)) cells.set(key, {});
  const c = cells.get(key); c[part] = (c[part] ?? 0) + 1;
}
const xs = data.placed.map((p) => p.x), zs = data.placed.map((p) => p.z);
const box = { x0: Math.min(...xs, data.eye[0]) - 20, x1: Math.max(...xs, data.eye[0]) + 20, z0: Math.min(...zs, data.eye[1]) - 20, z1: Math.max(...zs, data.eye[1]) + 20 };
const p2 = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 2 });
await p2.setContent(`<body style="margin:0;background:#fff;font:13px system-ui"><canvas id=c width=1600 height=1200></canvas></body>`);
await p2.evaluate(({ data, cells, box, CH }) => {
  cells = new Map(cells);
  const c = document.getElementById('c'), g = c.getContext('2d');
  const W = 1180, H = 1150, pad = 25;
  const s = Math.min(W / (box.x1 - box.x0), H / (box.z1 - box.z0));
  const X = (x) => pad + (x - box.x0) * s, Z = (z) => pad + (z - box.z0) * s;
  // view wedge
  const [ex, ez] = data.eye, a = Math.atan2(data.dir[1], data.dir[0]), half = (data.fov / 2) * Math.PI / 180, L = 600;
  g.fillStyle = 'rgba(255,200,0,0.12)'; g.beginPath(); g.moveTo(X(ex), Z(ez)); g.lineTo(X(ex + L * Math.cos(a - half)), Z(ez + L * Math.sin(a - half))); g.lineTo(X(ex + L * Math.cos(a + half)), Z(ez + L * Math.sin(a + half))); g.closePath(); g.fill();
  // squares
  g.strokeStyle = '#bbb'; g.lineWidth = 1;
  for (let x = Math.floor(box.x0 / CH) * CH; x <= box.x1; x += CH) { g.beginPath(); g.moveTo(X(x), Z(box.z0)); g.lineTo(X(x), Z(box.z1)); g.stroke(); }
  for (let z = Math.floor(box.z0 / CH) * CH; z <= box.z1; z += CH) { g.beginPath(); g.moveTo(X(box.x0), Z(z)); g.lineTo(X(box.x1), Z(z)); g.stroke(); }
  // 100 m ring
  g.strokeStyle = '#c33'; g.setLineDash([6, 4]); g.beginPath(); g.arc(X(ex), Z(ez), 100 * s, 0, 7); g.stroke(); g.setLineDash([]);
  // plants
  const col = { kuchingTree: '#2e7d32', pedada: '#00838f', oakBush: '#9e9d24', bougainvillea: '#d81b60', nipah: '#6d4c41' };
  for (const p of data.placed) { g.fillStyle = p.blob ? '#81c784' : col[p.id] ?? '#777'; g.beginPath(); g.arc(X(p.x), Z(p.z), Math.max(2, Math.min(9, p.r * s)), 0, 7); g.fill(); }
  // eye
  g.fillStyle = '#000'; g.beginPath(); g.arc(X(ex), Z(ez), 6, 0, 7); g.fill(); g.fillText('window', X(ex) + 8, Z(ez) - 6);
  // square labels
  g.font = 'bold 15px system-ui';
  for (const [k, v] of cells) {
    if (k === 'all') continue;
    const [cx, cz] = k.split(',').map(Number), n = Object.values(v).reduce((a, b) => a + b, 0);
    const x = X(cx * CH) + 4, z = Z(cz * CH) + 4;
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(x, z, 118, 18 + 14 * Object.keys(v).length);
    g.fillStyle = '#c00'; g.fillText(`${n} draws`, x + 3, z + 15);
    g.font = '12px system-ui'; g.fillStyle = '#222';
    Object.entries(v).forEach(([part, m], i) => g.fillText(`${part} ${m}`, x + 3, z + 30 + 14 * i));
    g.font = 'bold 15px system-ui';
  }
  // legend
  const lx = 1220; let ly = 40; g.font = 'bold 18px system-ui'; g.fillStyle = '#000';
  const total = Object.values(Object.fromEntries(cells)).reduce((a, v) => a + Object.values(v).reduce((x, y) => x + y, 0), 0);
  g.fillText(`Outside trees and bushes`, lx, ly); ly += 24; g.font = '15px system-ui'; g.fillText(`${total} draws in the main picture`, lx, ly); ly += 30;
  for (const [id, cc] of [['kuchingTree', col.kuchingTree], ['kuchingTree (far, blob crown)', '#81c784'], ['pedada', col.pedada], ['oakBush', col.oakBush], ['bougainvillea', col.bougainvillea]]) { g.fillStyle = cc; g.beginPath(); g.arc(lx + 8, ly - 5, 7, 0, 7); g.fill(); g.fillStyle = '#000'; g.fillText(id, lx + 22, ly); ly += 24; }
  ly += 10; g.strokeStyle = '#c33'; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(lx, ly - 5); g.lineTo(lx + 18, ly - 5); g.stroke(); g.setLineDash([]); g.fillText('100 m: branches inside, trunks only outside', lx + 24, ly); ly += 24;
  g.fillStyle = 'rgba(255,200,0,0.35)'; g.fillRect(lx, ly - 13, 18, 14); g.fillStyle = '#000'; g.fillText("the window's view", lx + 24, ly); ly += 24;
  g.strokeStyle = '#bbb'; g.strokeRect(lx, ly - 13, 18, 14); g.fillText('60 m squares (one mesh per material each)', lx + 24, ly); ly += 24;
  if (cells.has('all')) { ly += 10; g.fillText(`Not split by square: ${Object.entries(cells.get('all')).map(([k, v]) => `${k} ${v}`).join(', ')}`, lx, ly); }
  ly += 30; g.font = '13px system-ui'; g.fillStyle = '#444';
  const counts = {}; for (const p of data.placed) counts[p.blob ? 'far kuchingTree' : p.id] = (counts[p.id] ?? 0) + 1;
  g.fillText(`${data.placed.length} plants placed`, lx, ly);
}, { data, cells: [...cells], box, CH });
await p2.screenshot({ path: out });
console.log(out, data.placed.length, 'plants', data.drawn.length, 'draws', JSON.stringify(Object.fromEntries(cells)));
await browser.close();
