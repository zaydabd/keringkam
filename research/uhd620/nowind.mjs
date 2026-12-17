// GPU ms of the window frame (Lightest) before and after the far plants (past --from m) lose their wind (an experiment).
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`${args.url ?? 'http://localhost:5174'}/?debug=1&${args.q ?? 'quality=lightest'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(3000);
const res = await page.evaluate(async (from) => {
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
  await time(120);
  const cp = camera.getWorldPosition(camera.position.clone());
  const mats = new Set();
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.boundingSphere) return;
    let inF = false; for (let p = o; p; p = p.parent) if (p.name === 'flora-stylised') inF = true;
    if (!inF) return;
    const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    if (c.distanceTo(cp) < from) return;
    for (const m of [o.material].flat()) mats.add(m);
  });
  const a = await time();
  for (const m of mats) {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); s.vertexShader = s.vertexShader.replace('#define WIND_PLANT 1', '#define WIND_PLANT 0'); };
    const key = m.customProgramCacheKey?.bind(m);
    m.customProgramCacheKey = () => (key ? key() : '') + '|nowind';
    m.needsUpdate = true;
  }
  I.draw(); await new Promise((r) => setTimeout(r, 3000));
  const b = await time();
  return { materials: mats.size, before: a, after: b };
}, Number(args.from ?? 60));
console.log(JSON.stringify(res));
await browser.close();
