import { chromium } from 'file:///D:/Downloads/keringkam/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto('http://localhost:5174/?debug=1');
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil') && !window.__interior.landscape.pending, null, { timeout: 600000, polling: 500 });
await page.waitForTimeout(1500);
const r = await page.evaluate(async () => {
  const I = window.__interior; I.stop();
  const { renderer, scene, camera } = I;
  renderer.shadowMap.autoUpdate = false;
  const RT = (I.composer.readBuffer ?? I.composer.renderTarget1 ?? I.composer.inputBuffer).constructor;
  const pairs = ['bridge', 'bridge-soft'].map((n) => { let m = null, t = null; scene.traverse((o) => { if (o.isMesh && o.name === n) m = o; if (o.isMesh && o.name === `${n} (mirror)`) t = o; }); return { m, cut: m.geometry, full: t.geometry }; });
  const views = [];
  const spots = [[0, 0.9, 0], [0, 1.5, 0], [-0.475, 1.5, -4.62], [-2.47, 1.5, -5.0], [-2.47, 1.1, -4.8], [-0.475, 1.5, -5.0], [-0.475, 1.1, -4.8], [0.96, 1.5, -5.0], [0.96, 1.1, -4.8], [-1.5, 1.5, -2.5]];
  for (const e of spots) for (const yaw of [-60, -30, 0, 30, 60]) views.push({ e, yaw, pitch: 2, fov: 54, w: 1920, h: 1080 });
  const res = [];
  for (const v of views) {
    const rt = new RT(v.w, v.h);
    const cam = new camera.constructor(v.fov, v.w / v.h, 0.05, 5000); cam.layers.mask = camera.layers.mask;
    cam.position.set(...v.e); cam.rotation.set(v.pitch * Math.PI / 180, -v.yaw * Math.PI / 180, 0, 'YXZ'); cam.updateMatrixWorld();
    const shot = (full) => { for (const p of pairs) p.m.geometry = full ? p.full : p.cut; renderer.setRenderTarget(rt); renderer.render(scene, cam); const b = new Uint8Array(v.w * v.h * 4); renderer.readRenderTargetPixels(rt, 0, 0, v.w, v.h, b); renderer.setRenderTarget(null); return b; };
    const a = shot(true), b = shot(false), a2 = shot(true);
    let n = 0, noise = 0;
    for (let k = 0; k < a.length; k += 4) {
      const d = (x, y) => Math.abs(x[k] - y[k]) + Math.abs(x[k + 1] - y[k + 1]) + Math.abs(x[k + 2] - y[k + 2]) > 6;
      if (d(a, a2)) noise++; else if (d(a, b)) n++;
    }
    res.push([v.e.join(','), v.yaw, n, noise]);
    rt.dispose();
  }
  for (const p of pairs) p.m.geometry = p.cut;
  return res;
});
console.log(JSON.stringify(r.filter((x) => x[2] > 0)));
await browser.close();
