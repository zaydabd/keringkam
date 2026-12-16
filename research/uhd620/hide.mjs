// GPU ms of a whole frame (window shot) with one part of the scene hidden at a time: what each part costs.
// node research/uhd620/hide.mjs [--url=http://localhost:5174] [--q=quality=low] [--dpr=0.68]
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 }, deviceScaleFactor: Number(args.dpr ?? 0.68) });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`${args.url ?? 'http://localhost:5174'}/?debug=1&${args.q ?? 'quality=low'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(3000);
const res = await page.evaluate(async () => {
  const I = window.__interior; I.stop();
  const { renderer, scene } = I;
  const gl = renderer.getContext(); const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const time = async (n = 40) => {
    const qs = [];
    for (let i = 0; i < n; i++) { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); I.draw(); gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); await new Promise((r) => requestAnimationFrame(r)); }
    await new Promise((r) => setTimeout(r, 200));
    const t = []; for (const q of qs) { for (let k = 0; k < 50 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await new Promise((r) => setTimeout(r, 10)); t.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); }
    t.sort((a, b) => a - b); return +t[Math.floor(t.length / 2)].toFixed(3);
  };
  // the parts: the scene's objects by name pattern
  const parts = {
    'far plants (flora-stylised)': (o) => o.name === 'flora-stylised',
    'garden': (o) => o.name === 'garden',
    'room': (o) => o.name === 'room',
    'farFur': (o) => /^farFur/.test(o.name),
    'grass blades': (o) => o.name === 'blade',
    'paint (ground)': (o) => o.name === 'paint',
    'bridge': (o) => o.name === 'bridge',
    'assembly': (o) => o.name === 'assembly',
  };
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
