// Top-down map of the outside trees and bushes: each copy, the 60 m squares their meshes are baked
// in, and the main picture's draw calls in each square. node research/memory/treemap.mjs out.png
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out = process.argv[2] ?? 'research/memory/treemap.png';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`http://localhost:5174/?perf=60&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
// Draws into shadow maps over 60 real frames (the loop running, the wind on: ?perf, not ?debug).
const res = await page.evaluate(async () => {
  const I = window.__interior, R = I.renderer;
  let shadowDraws = 0, frames = 0, total = 0;
  const real = R.renderBufferDirect.bind(R);
  R.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    const t = R.getRenderTarget();
    total++;
    if (t && t.depthTexture && /shadowMap/.test(t.depthTexture.name ?? '')) shadowDraws++;
    return real(camera, scene, geometry, material, object, group);
  };
  await new Promise((done) => { const tick = () => (++frames < 60 ? requestAnimationFrame(tick) : done()); requestAnimationFrame(tick); });
  return { frames, shadowPerFrame: shadowDraws / frames, perFrame: total / frames, stats: I.shadows.stats };
});
console.log(JSON.stringify(res));
await browser.close();
