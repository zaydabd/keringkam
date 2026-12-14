// Finds the plant copies that never show from inside the house, then draws a top-down map.
// node hidden.mjs <outdir> [--probe]
import { chromium } from 'file:///D:/Downloads/keringkam/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
const probe = process.argv.includes('--probe');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => m.text().startsWith('noise') && console.log(m.text()));
const t0 = Date.now();
await page.goto('http://localhost:5173/?debug=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.waitForTimeout(2000);
console.log('loaded', ((Date.now() - t0) / 1000).toFixed(1), 's');

const result = await page.evaluate(async ({ probe }) => {
  const I = window.__interior;
  I.stop();
  const { renderer, scene, camera, landscape } = I;
  const threeUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
  const THREE = await import(threeUrl);
  renderer.shadowMap.autoUpdate = false;

  // Copies: grouped by their windRoot (x, z), across every view mesh of the plants.
  const copies = new Map();
  const viewLayers = camera.layers;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const m = /^(\w+)\|/.exec(o.name);
    if (!m || / \(lite\)/.test(o.name) || !o.layers.test(viewLayers)) return;
    let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false;
    if (!vis) return;
    const g = o.geometry;
    const root = g.attributes.windRoot;
    if (!root) return;
    if (!g.index) { const n = g.attributes.position.count; const a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); }
    const idx = g.index.array;
    let start = 0, key = null;
    const flush = (end) => {
      if (key == null || end <= start) return;
      if (!copies.has(key)) {
        const [x, y, z] = key.split('|')[1].split(',').map(Number);
        copies.set(key, { key, id: m[1], at: [x, y, z], parts: [], tris: 0, names: new Set() });
      }
      const c = copies.get(key);
      c.parts.push({ mesh: o, start, end });
      c.tris += (end - start) / 3;
      c.names.add(o.name);
    };
    for (let t = 0; t < idx.length; t += 3) {
      const v = idx[t];
      const k = `${m[1]}|${root.getX(v).toFixed(2)},${root.getY(v).toFixed(2)},${root.getZ(v).toFixed(2)}`;
      if (k !== key) { flush(t); key = k; start = t; }
    }
    flush(idx.length);
  });
  const list = [...copies.values()];
  const byId = {};
  for (const c of list) { byId[c.id] ??= { copies: 0, tris: 0 }; byId[c.id].copies++; byId[c.id].tris += c.tris; }
  if (probe) return { byId, n: list.length };

  // Each copy's bounding sphere, for the frustum skip.
  const V3 = camera.position.constructor;
  for (const c of list) {
    let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const p of c.parts) {
      const pos = p.mesh.geometry.attributes.position, idx = p.mesh.geometry.index.array;
      for (let t = p.start; t < p.end; t += 7) { const v = idx[t]; const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v); if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z; if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z; }
    }
    // meshes are baked in world space (their own matrix is identity)
    c.center = new V3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    c.radius = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2 + 1;
    c.size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    c.max = 0; c.where = null;
  }

  // The view spots inside the house: the seat, the window shot, standing and sitting at each window.
  const spots = [
    ['seat', [0, 0.9, 0]], ['seat standing', [0, 1.5, 0]],
    ['window shot', [-0.475, 1.5, -4.62]],
    ['left window', [-2.47, 1.5, -5.0]], ['left window sitting', [-2.47, 1.1, -4.8]],
    ['middle window', [-0.475, 1.5, -5.0]], ['middle window sitting', [-0.475, 1.1, -4.8]],
    ['right window', [0.96, 1.5, -5.0]], ['right window sitting', [0.96, 1.1, -4.8]],
    ['side window', [0.95, 1.5, -1.95]], ['room middle', [-1.5, 1.5, -2.5]],
  ];
  const yaws = [-90, -60, -30, 0, 30, 60, 90];
  const S = 768;
  renderer.setPixelRatio(1);
  renderer.setSize(S, S, false);
  const rt = new THREE.WebGLRenderTarget(S, S, { samples: 0 });
  const cam = new THREE.PerspectiveCamera(90, 1, 0.05, 5000);
  cam.layers.mask = camera.layers.mask;
  const base = new Uint8Array(S * S * 4), cur = new Uint8Array(S * S * 4);
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
  const draw = (buf) => { renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf); renderer.setRenderTarget(null); };
  let renders = 0;
  const t0 = performance.now();
  for (const [spot, eye] of spots) for (const yaw of yaws) {
    cam.position.set(...eye);
    cam.rotation.set(0, 0, 0, 'YXZ');
    cam.rotation.y = -yaw * Math.PI / 180;
    cam.rotation.x = -8 * Math.PI / 180;
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    frustum.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    draw(base); renders++;
    // Pixels that change between two renders of the same view (noise) are not counted.
    draw(cur); renders++;
    const noise = new Uint8Array(S * S);
    let noisy = 0;
    for (let i = 0, j = 0; i < base.length; i += 4, j++) if (Math.abs(base[i] - cur[i]) + Math.abs(base[i + 1] - cur[i + 1]) + Math.abs(base[i + 2] - cur[i + 2]) > 6) { noise[j] = 1; noisy++; }
    if (noisy) console.log('noise', spot, yaw, noisy);
    for (const c of list) {
      if (!frustum.intersectsSphere(sph.set(c.center, c.radius))) continue;
      const saved = c.parts.map((p) => { const a = p.mesh.geometry.index.array; const s = a.slice(p.start, p.end); a.fill(a[p.start], p.start, p.end); const ix = p.mesh.geometry.index; ix.clearUpdateRanges(); ix.addUpdateRange(p.start, p.end - p.start); ix.needsUpdate = true; return s; });
      draw(cur); renders++;
      c.parts.forEach((p, i) => { const ix = p.mesh.geometry.index; ix.array.set(saved[i], p.start); ix.clearUpdateRanges(); ix.addUpdateRange(p.start, p.end - p.start); ix.needsUpdate = true; });
      let n = 0;
      for (let i = 0; i < base.length; i += 4) if (!noise[i >> 2] && Math.abs(base[i] - cur[i]) + Math.abs(base[i + 1] - cur[i + 1]) + Math.abs(base[i + 2] - cur[i + 2]) > 6) n++;
      if (n > c.max) { c.max = n; c.where = `${spot} yaw ${yaw}`; }
    }
  }
  const ms = performance.now() - t0;
  // One last render to flush the restored index ranges.
  draw(cur);
  window.__hidden = list;
  return { ms, renders, copies: list.map((c) => ({ key: c.key, id: c.id, at: c.at, tris: c.tris, max: c.max, where: c.where, size: c.size, names: [...c.names] })) };
}, { probe });

if (probe) { console.log(JSON.stringify(result, null, 1)); await browser.close(); process.exit(0); }
fs.writeFileSync(path.join(out, 'visibility.json'), JSON.stringify(result, null, 1));
console.log('measured', (result.ms / 1000).toFixed(1), 's,', result.renders, 'renders');
await browser.close();
