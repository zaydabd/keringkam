// GPU ms of a whole frame (window shot) with one part of the scene hidden at a time: what each part costs.
// node research/uhd620/hide.mjs [--url=http://localhost:5174] [--q=quality=low] [--dpr=0.68]
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 }, deviceScaleFactor: Number(args.dpr ?? 0.68) });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`${args.url ?? 'http://localhost:5174'}/?debug=1&${args.q ?? 'quality=lightest'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(3000);
const res = await page.evaluate(async () => {
  const I = window.__interior; I.stop();
  const { renderer, scene, camera } = I;
  const gl = renderer.getContext(); const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const time = async (n = 90) => {
    const qs = [];
    for (let i = 0; i < n; i++) { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); I.draw(); gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); await new Promise((r) => requestAnimationFrame(r)); }
    await new Promise((r) => setTimeout(r, 200));
    const t = []; for (const q of qs) { for (let k = 0; k < 50 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await new Promise((r) => setTimeout(r, 10)); t.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); }
    t.sort((a, b) => a - b); return +t[Math.floor(t.length / 2)].toFixed(3);
  };
  // the parts: the scene's objects by name pattern
  const parts = {};
  const cp = camera.getWorldPosition(camera.position.clone());
  const far = (o, lo, hi) => { if (!o.isMesh || !o.geometry?.boundingSphere) return false; const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld); const d = c.distanceTo(cp); return d >= lo && d < hi; };
  const inFlora = (o) => { for (let p = o; p; p = p.parent) if (p.name === 'flora-stylised') return true; return false; };
  parts['flora meshes 0-60 m'] = (o) => inFlora(o) && far(o, 0, 60);
  parts['flora meshes 60-200 m'] = (o) => inFlora(o) && far(o, 60, 200);
  parts['flora meshes 200+ m'] = (o) => inFlora(o) && far(o, 200, 1e9);
  parts['flora'] = (o) => o.name === 'flora-stylised';
  parts['farFur'] = (o) => o.name === 'farFur';
  parts['bridge'] = (o) => o.name === 'bridge';
  parts['sun'] = (o) => o.name === 'sun';
  parts['gold'] = (o) => o.name === 'gold';
  parts['garden'] = (o) => o.name === 'garden';
  parts['room'] = (o) => o.name === 'room';
  parts['all outside'] = (o) => o === I.landscape.group;
  await time(120); // the GPU's clocks up
  const out = {};
  for (const [k, f] of Object.entries(parts)) {
    const hit = []; scene.traverse((o) => f(o) && o.visible && hit.push(o));
    const a = await time(); hit.forEach((o) => (o.visible = false));
    const h = await time(); hit.forEach((o) => (o.visible = true));
    const b = await time();
    out[k] = { hidden: hit.length, all: +((a + b) / 2).toFixed(3), without: h, saves: +((a + b) / 2 - h).toFixed(3) };
  }
  return out;
});
console.log(JSON.stringify(res, null, 1));
await browser.close();
