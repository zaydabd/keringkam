// Does the pink tree on our verge (x -8) show in the window view? Draws the view with and without
// its meshes' copy and counts the pixels that change (and the ones that change with nothing hidden).
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5174';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--disable-renderer-backgrounding'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`${base}/?debug=1&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(3000);
const r = await page.evaluate(() => {
  const I = window.__interior;
  I.stop();
  const gl = I.renderer.getContext();
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const shot = () => { I.draw(); const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) n++; return n; };
  const a = shot(), a2 = shot();
  const hid = [];
  I.scene.traverse((o) => {
    if (!o.isMesh || !/tabebuiaDense/.test(o.name) || / \(lite\)/.test(o.name)) return;
    const root = o.geometry.attributes.windRoot;
    for (let i = 0; i < root.count; i += 97) if (Math.abs(root.getX(i) + 8) < 0.5 && Math.abs(root.getZ(i) + 10.3) < 0.5) { hid.push(o.name); o.visible = false; break; }
  });
  const b = shot();
  return { W, H, noise: diff(a, a2), changed: diff(a, b), hid };
});
console.log(JSON.stringify(r));
await browser.close();
