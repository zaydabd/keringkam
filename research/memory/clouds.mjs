// GPU time of takram's clouds pass for each of its settings, one at a time from the High setup.
// node research/memory/clouds.mjs [--res=1920x1080]
import { chromium } from 'playwright-core';
const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const [W, H] = (arg.res ?? '1920x1080').split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-webgl-draft-extensions'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:5174/?debug=1&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior?.takram && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(4000);
const out = await page.evaluate(async () => {
  const I = window.__interior, c = I.takram.clouds, gl = I.renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return { error: 'no GPU timer' };
  I.stop();
  const pass = I.takram.pass, real = pass.render.bind(pass);
  let q = [];
  pass.render = (...a) => { const t = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, t); real(...a); gl.endQuery(ext.TIME_ELAPSED_EXT); q.push(t); };
  const wait = () => new Promise((r) => requestAnimationFrame(r));
  const time = async (frames = 40) => {
    q = [];
    for (let i = 0; i < frames; i++) { I.draw(); await wait(); }
    for (let i = 0; i < 30; i++) await wait();
    const ms = q.slice(10).map((t) => gl.getQueryParameter(t, gl.QUERY_RESULT_AVAILABLE) ? gl.getQueryParameter(t, gl.QUERY_RESULT) / 1e6 : null).filter((v) => v != null).sort((a, b) => a - b);
    return +ms[ms.length >> 1].toFixed(2);
  };
  const snap = () => ({ preset: null, res: c.resolutionScale, tu: c.temporalUpscale, ls: c.lightShafts, sd: c.shapeDetail, tb: c.turbulence, hz: c.haze, map: c.shadow.mapSize.x, casc: c.shadow.cascadeCount });
  const base = snap();
  const reset = () => { c.qualityPreset = 'high'; c.shadow.mapSize.setScalar(1024); };
  const rows = [];
  const run = async (name, set) => { reset(); set(); await wait(); rows.push([name, await time()]); };
  await run('today (high, map 1024)', () => {});
  await run('all on, map 512', () => c.shadow.mapSize.setScalar(512));
  await run('all on, map 256', () => c.shadow.mapSize.setScalar(256));
  await run('all on, map 256, 2 layers', () => { c.shadow.mapSize.setScalar(256); c.shadow.cascadeCount = 2; });
  await run('all on, map 128', () => c.shadow.mapSize.setScalar(128));
  await run('medium + shafts, detail, turbulence on', () => { c.qualityPreset = 'medium'; c.lightShafts = true; c.turbulence = true; });
  return { base, rows };
});
console.log(JSON.stringify(out, null, 1), errors);
await browser.close();
