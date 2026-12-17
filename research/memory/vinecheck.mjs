// The garden's vines joined (vegetation/joinVines.js): the page's errors and the join's counts. node research/memory/vinecheck.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const out = [];
page.on('pageerror', (e) => out.push('ERR ' + e.message.slice(0, 300)));
page.on('console', (m) => (m.type() === 'error' || /\[garden\]/.test(m.text())) && out.push(m.text().slice(0, 600)));
await page.goto('http://localhost:5174/?debug=1&quality=high', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 }).catch((e) => out.push('timeout'));
await page.waitForTimeout(2000);
console.log(out.join('\n'));
console.log(JSON.stringify(await page.evaluate(() => { const r = []; window.__interior.scene.traverse((o) => /leaves/.test(o.name) && o.isInstancedMesh && o.parent?.name === 'garden' && r.push({ n: o.name, c: o.count, v: o.visible, l: o.layers.mask, bs: o.boundingSphere && [o.boundingSphere.center.toArray().map((x) => +x.toFixed(2)), +o.boundingSphere.radius.toFixed(2)], m0: Array.from(o.instanceMatrix.array.slice(0, 16)).map((x) => +x.toFixed(2)), mat: o.material.type, attrs: Object.keys(o.geometry.attributes), ic: o.geometry.instanceCount, fc: o.frustumCulled, mw: o.matrixWorld.elements.slice(12, 15) })); return r; })));
await browser.close();
