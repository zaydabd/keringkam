// Plant copies in a zoomed window view (as zoom.mjs), nearest first: node research/uhd620/inview.mjs --yaw=-15 [--fov=14] [--box=x0,y0,x1,y1]
import { chromium } from 'playwright-core';
const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 } });
await page.goto(`http://localhost:5174/?debug=1&t=10&${args.q ?? 'quality=lightest'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(2000);
const box = (args.box ?? '0,0,1240,894').split(',').map(Number);
const rows = await page.evaluate(([yaw, fov, box]) => {
  const I = window.__interior; I.stop(); const c = I.camera;
  c.rotateY((yaw * Math.PI) / 180); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  const V = c.position.constructor; let copies = [];
  I.scene.traverse((o) => o.name === 'flora-stylised' && o.userData.copies && (copies = copies.concat(o.userData.copies)));
  return copies.map((f) => {
    const v = new V(f.at[0], f.at[1] + 6, f.at[2]); const dist = v.distanceTo(c.position); v.project(c);
    return { ...f, x: Math.round((v.x + 1) / 2 * innerWidth), y: Math.round((1 - v.y) / 2 * innerHeight), z: v.z, dist: Math.round(dist) };
  }).filter((r) => r.z < 1 && r.x > box[0] && r.x < box[2] && r.y > box[1] && r.y < box[3] && r.id !== 'oakBush').sort((a, b) => a.dist - b.dist);
}, [Number(args.yaw ?? 0), Number(args.fov ?? 14), box]);
for (const r of rows.slice(0, 15)) console.log(r.x, r.y, r.dist, r.width?.toFixed(1), r.id, r.at.map((v) => v.toFixed(2)).join(','), r.key, r.detailGroup, '|', r.group);
await browser.close();
