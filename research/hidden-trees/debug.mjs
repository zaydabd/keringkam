import { chromium } from 'file:///D:/Downloads/keringkam/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto('http://localhost:5173/?debug=1');
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.waitForTimeout(2000);
const r = await page.evaluate(async () => {
  const I = window.__interior; I.stop();
  const { renderer, scene, camera } = I;
  renderer.shadowMap.autoUpdate = false;
  const THREE = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n)));
  const S = 768; renderer.setPixelRatio(1); renderer.setSize(S, S, false);
  const rt = new THREE.WebGLRenderTarget(S, S);
  const cam = new THREE.PerspectiveCamera(90, 1, 0.05, 5000); cam.layers.mask = camera.layers.mask;
  cam.position.set(-2.47, 1.5, -5.0); cam.rotation.set(-8 * Math.PI / 180, 30 * Math.PI / 180, 0, 'YXZ'); cam.updateMatrixWorld();
  const base = new Uint8Array(S * S * 4), cur = new Uint8Array(S * S * 4);
  const draw = (b) => { renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, S, S, b); renderer.setRenderTarget(null); };
  // find a mesh holding the oakBush at 2.4,?, -170.9
  let target = null;
  scene.traverse((o) => { if (o.isMesh && /^oakBush\|2/.test(o.name) && !/lite/.test(o.name) && o.geometry.attributes.windRoot && !target) { const r = o.geometry.attributes.windRoot; for (let i = 0; i < r.count; i += 50) if (Math.abs(r.getX(i) - 2.4) < 0.05 && Math.abs(r.getZ(i) + 170.9) < 0.05) { target = o; break; } } });
  draw(base);
  // blank the whole mesh
  const ix = target.geometry.index; const saved = ix.array.slice(); ix.array.fill(0); ix.needsUpdate = true;
  draw(cur);
  const px = [];
  for (let i = 0; i < base.length; i += 4) if (Math.abs(base[i] - cur[i]) + Math.abs(base[i + 1] - cur[i + 1]) + Math.abs(base[i + 2] - cur[i + 2]) > 6) px.push([(i / 4) % S, Math.floor(i / 4 / S), [...base.slice(i, i + 3)], [...cur.slice(i, i + 3)]]);
  ix.array.set(saved); ix.needsUpdate = true;
  return { name: target.name, count: ix.count, px: px.slice(0, 12), n: px.length };
});
console.log(JSON.stringify(r));
await browser.close();
