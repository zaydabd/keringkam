// Top-down map of the outside trees and bushes: each copy, the 60 m squares their meshes are baked
// in, and the main picture's draw calls in each square. node research/memory/treemap.mjs out.png
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out = process.argv[2] ?? 'research/memory/treemap.png';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`http://localhost:5174/?debug=1&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
const res = await page.evaluate(() => {
  const I = window.__interior;
  const ms = [];
  I.scene.traverse((o) => { if (o.isMesh && /satinPothos/.test(o.name)) ms.push(o); });
  return ms.map((o) => ({ name: o.name, type: o.type, mat: o.material.type, shader: !!o.material.isShaderMaterial, obr: o.material.onBeforeRender.toString().slice(0, 60), meshObr: o.onBeforeRender.toString().slice(0, 60), inst: !!o.geometry.isInstancedBufferGeometry, attrs: Object.keys(o.geometry.attributes).join(), identity: o.matrix.equals(new o.matrix.constructor()), parent: o.parent?.name, layers: o.layers.mask, ud: JSON.stringify(o.userData).slice(0, 80), uniforms: Object.keys(o.material.uniforms ?? {}).join(), map: [o.material.uniforms.map.value.constructor.name, o.material.uniforms.map.value.uuid.slice(0,8), o.material.uniforms.map.value.image?.constructor?.name, o.material.uniforms.map.value.image?.width], depth: o.customDepthMaterial?.type, depthMap: o.customDepthMaterial?.uniforms?.map?.value?.uuid?.slice(0,8) ?? o.customDepthMaterial?.map?.uuid?.slice(0,8), shared: o.material.uniforms.map.value === ms[0].material.uniforms.map.value }));
});
console.log(JSON.stringify(res, null, 1));
await browser.close();
