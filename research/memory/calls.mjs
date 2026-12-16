// Every draw call of one frame at the window, by pass and object. node research/memory/calls.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const { PRESETS } = await import('file:///D:/Downloads/keringkam/src/lib/three/scene/settings/quality.js');
const over = process.env.LS ? JSON.parse(process.env.LS) : null;
if (over) { const { label, ...high } = PRESETS.high; await page.addInitScript((v) => localStorage.setItem('keringkam.graphics', v), JSON.stringify({ ...high, ...over })); }
await page.goto(`http://localhost:5174/?debug=1${over ? '' : '&quality=high'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(5000);
const r = await page.evaluate(() => {
  const I = window.__interior, R = I.renderer;
  I.stop();
  const calls = [];
  let pass = 'update';
  const real = R.renderBufferDirect.bind(R);
  R.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    const target = R.getRenderTarget();
    let path = []; for (let p = object; p; p = p.parent) path.unshift(p.name || p.type);
    calls.push({ pass, target: target ? `${target.width}x${target.height}${target.isWebGLCubeRenderTarget ? 'cube' : ''}` : 'screen', cam: camera.type + (camera.isOrthographicCamera ? '' : ''), obj: path.slice(-3).join('/'), mat: material.type });
    return real(camera, scene, geometry, material, object, group);
  };
  for (const p of I.composer.passes) { const f = p.render.bind(p); p.render = (...a) => { pass = p.constructor.name + (p.name ? ':' + p.name : ''); return f(...a); }; }
  const origRender = R.render.bind(R);
  R.render = (scene, camera) => { const prev = pass; if (pass === 'update') pass = 'pre:' + (scene.name || scene.type) + ':' + (camera.name || camera.type); const out = origRender(scene, camera); if (prev === 'update') pass = 'update'; return out; };
  // the shadows as a frame with the wind draws them (stage/shadows.js update, in draw)
  I.draw();
  return calls;
});
const by = new Map();
for (const c of r) { const k = `${c.pass} | ${c.target}`; if (!by.has(k)) by.set(k, []); by.get(k).push(c); }
console.log('total', r.length);
for (const [k, list] of by) {
  const objs = new Map(); for (const c of list) { const o = c.obj.replace(/\[[^\]]*\]/g, '[]').replace(/\(joined \d+\)/, '(joined)'); objs.set(o, (objs.get(o) ?? 0) + 1); }
  console.log(`\n${list.length}  ${k}`);
  for (const [o, n] of [...objs].sort((a, b) => b[1] - a[1]).slice(0, process.env.ALL ? 999 : 14)) console.log(`   ${n}  ${o}`);
}
await browser.close();
