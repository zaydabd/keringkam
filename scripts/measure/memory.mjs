// What fills the page's memory: geometry arrays by mesh kind (CPU copies), textures, and the JS heap.
// node scripts/measure/memory.mjs <out.json> [--url=http://localhost:5174]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { setOptions } from './options.mjs';
const argv = process.argv.slice(2);
const args = Object.fromEntries(
  argv
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const i = a.indexOf('=');
      return [a.slice(2, i), a.slice(i + 1)];
    }),
);
const out = argv.find((a) => !a.startsWith('--')) ?? 'mem.json';
const base = args.url ?? 'http://localhost:5174';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-precise-memory-info', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--js-flags=--expose-gc'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await setOptions(page, `debug=1&${args.q ?? 'quality=veryHigh'}`);
await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, {
  timeout: 600000,
  polling: 500,
});
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(8000);
const r = await page.evaluate(() => {
  window.gc?.();
  const I = window.__interior;
  const roots = new Set([I.scene]);
  for (const k of Object.keys(I)) if (I[k]?.isObject3D) roots.add(I[k]);
  const seenBuf = new Set(),
    seenGeo = new Set(),
    seenTex = new Set();
  const byKind = {},
    byName = {};
  let geoBytes = 0,
    texBytes = 0,
    objects = 0;
  const kindOf = (o) => {
    let n = o.name || '';
    let p = o.parent;
    while (!n && p) {
      n = p.name;
      p = p.parent;
    }
    return (n.split('|')[0] || '(unnamed)').replace(/\d+/g, '#');
  };
  const add = (map, k, b) => (map[k] = (map[k] ?? 0) + b);
  for (const root of roots)
    root.traverse((o) => {
      objects++;
      if (o.geometry && !seenGeo.has(o.geometry)) {
        seenGeo.add(o.geometry);
        const g = o.geometry;
        let b = 0;
        const attrs = [
          ...Object.values(g.attributes),
          ...Object.values(g.morphAttributes ?? {}).flat(),
          g.index,
        ].filter(Boolean);
        for (const a of attrs) {
          const arr = a.array ?? a.data?.array;
          if (arr && !seenBuf.has(arr.buffer)) {
            seenBuf.add(arr.buffer);
            b += arr.buffer.byteLength;
          }
        }
        geoBytes += b;
        add(byKind, kindOf(o), b);
        add(byName, (o.name || kindOf(o)).slice(0, 60), b);
      }
      const mats = [o.material].flat().filter(Boolean);
      for (const m of mats)
        for (const v of Object.values(m))
          if (v?.isTexture && !seenTex.has(v)) {
            seenTex.add(v);
            const img = v.image;
            const w = img?.width ?? 0,
              h = img?.height ?? 0;
            const d = img?.data;
            texBytes += d?.byteLength ?? w * h * 4;
          }
    });
  const top = (m, n) =>
    Object.fromEntries(
      Object.entries(m)
        .sort((a, b) => b[1] - a[1])
        .slice(0, n)
        .map(([k, v]) => [k, +(v / 2 ** 20).toFixed(1)]),
    );
  return {
    heapMB: +(performance.memory.usedJSHeapSize / 2 ** 20).toFixed(0),
    geometryMB: +(geoBytes / 2 ** 20).toFixed(0),
    texturesMB: +(texBytes / 2 ** 20).toFixed(0),
    objects,
    geometries: seenGeo.size,
    info: I.renderer.info.memory,
    byKind: top(byKind, 30),
    byName: top(byName, 40),
  };
});
const cdp = await page.context().newCDPSession(page);
const heap = await cdp.send('Runtime.getHeapUsage');
r.cdpHeapMB = {
  used: +(heap.usedSize / 2 ** 20).toFixed(0),
  total: +(heap.totalSize / 2 ** 20).toFixed(0),
  embedderMB: heap.embedderHeapUsedSize ? +(heap.embedderHeapUsedSize / 2 ** 20).toFixed(0) : undefined,
  backingStorageMB: heap.backingStorageSize ? +(heap.backingStorageSize / 2 ** 20).toFixed(0) : undefined,
};
const pm = await cdp.send('Performance.enable').then(() => cdp.send('Performance.getMetrics'));
r.metrics = Object.fromEntries(
  pm.metrics
    .filter((m) => /Heap|Nodes|Documents/.test(m.name))
    .map((m) => [m.name, /Heap/.test(m.name) ? +(m.value / 2 ** 20).toFixed(0) : m.value]),
);
fs.writeFileSync(out, JSON.stringify(r, null, 1));
console.log(JSON.stringify(r, null, 1));
await browser.close();
