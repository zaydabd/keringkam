// The room's and the shell's meshes and their materials (for one shared palette material). node research/memory/roommats.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://localhost:5174/?debug=1&quality=high', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
const r = await page.evaluate(() => {
  const out = [];
  window.__interior.scene.traverse((o) => {
    if (!o.isMesh || !['room', 'shell'].includes(o.parent?.name)) return;
    const m = o.material;
    out.push({ n: `${o.parent.name}/${o.name}`, type: m.type, name: m.name, tris: (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, attrs: Object.keys(o.geometry.attributes).join(','), maps: Object.keys(m).filter((k) => m[k]?.isTexture).join(','), u: m.uniforms ? Object.keys(m.uniforms).length : '', side: m.side, transparent: m.transparent, cast: o.castShadow, layers: o.layers.mask, depth: !!o.customDepthMaterial, onBC: m.onBeforeCompile?.toString().length, key: m.customProgramCacheKey?.() });
  });
  return out;
});
for (const x of r) console.log(JSON.stringify(x));
await browser.close();
