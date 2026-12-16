// Per frame: each render's scene/camera and how many shadow-map draws (and kept-quad draws) happened inside it.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://localhost:5174/?perf=60&quality=high', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(4000);
const r = await page.evaluate(async () => {
  const I = window.__interior, R = I.renderer;
  let cur = null, frame = [];
  const realD = R.renderBufferDirect.bind(R);
  R.renderBufferDirect = (c, s, g, m, o, gr) => {
    const t = R.getRenderTarget();
    if (cur && t?.depthTexture && (t.depthTexture.name?.includes('shadowMap') || !t.texture.name && t.width >= 1024 && t.width === t.height)) {
      const k = (t.depthTexture.name || 'KEPT') + t.width + (o.name.includes('still') ? 'Q' : '') + ':' + m.side;
      cur.d[k] = (cur.d[k] || 0) + 1;
    }
    return realD(c, s, g, m, o, gr);
  };
  const realR = R.render.bind(R);
  R.render = (s, c) => { cur = { n: (s.name || s.type) + '/' + c.type, d: {} }; frame.push(cur); const x = realR(s, c); return x; };
  const frames = [];
  await new Promise((done) => { let k = 0; const tick = () => { frames.push(frame.filter((f) => Object.keys(f.d).length || frames.length < 1).map((f) => f.n + ' ' + JSON.stringify(f.d))); frame = []; if (++k < 5) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); });
  return frames;
});
console.log(JSON.stringify(r.slice(1), null, 1));
await browser.close();
