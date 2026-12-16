// What is drawn at screen points of a zoomed window view (as zoom.mjs): node research/uhd620/pick.mjs --yaw=-15 --pts=450,500;150,550
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 } });
await page.goto(`http://localhost:5174/?debug=1&t=10&${args.q ?? 'quality=lightest'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(3000);
const pts = args.pts.split(';').map((p) => p.split(',').map(Number));
console.log(await page.evaluate(async ([yaw, fov, pts]) => {
  const I = window.__interior; I.stop(); const c = I.camera;
  c.rotateY((yaw * Math.PI) / 180); c.fov = fov; c.updateProjectionMatrix(); I.draw();
  const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => null);
  const out = [];
  // a ray through each point, against every mesh's copies is too heavy: use the boxes of copies instead
  const W = innerWidth, H = innerHeight;
  const proj = (v) => v.clone().project(c);
  const hits = [];
  I.scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const g = o.geometry; const ud = o.userData;
    const copies = ud.copies ?? null;
    if (!g.boundingSphere) g.computeBoundingSphere?.();
    const centre = g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    hits.push({ o, centre, r: g.boundingSphere.radius });
  });
  for (const [x, y] of pts) {
    const ndc = [(x / W) * 2 - 1, -(y / H) * 2 + 1];
    const near = hits.map((h) => { const p = proj(h.centre); const d = Math.hypot(p.x - ndc[0], p.y - ndc[1]); return { name: h.o.name, parent: h.o.parent?.name, dist: +h.centre.distanceTo(c.position).toFixed(1), r: +h.r.toFixed(1), d: +d.toFixed(3), z: p.z }; })
      .filter((h) => h.z < 1 && h.dist > 5).sort((a, b) => a.d - b.d).slice(0, 6);
    out.push({ x, y, near });
  }
  return JSON.stringify(out, null, 1);
}, [Number(args.yaw ?? -15), Number(args.fov ?? 14), pts]));
await browser.close();
