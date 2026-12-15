// Scene geometry bytes split by: drawn (visible chain) or not; and a heap snapshot's biggest ArrayBuffer holders.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const base = process.argv[2] ?? 'http://localhost:5174';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--js-flags=--expose-gc'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`${base}/?debug=1&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(8000);
const r = await page.evaluate(() => {
  window.gc?.();
  const I = window.__interior;
  const seen = new Set(), seenG = new Set();
  const out = { visible: 0, hidden: 0, hiddenByKind: {}, visibleByKind: {}, layersOnly: 0 };
  const kindOf = (o) => { let n = o.name || ''; let p = o.parent; while (!n && p) { n = p.name; p = p.parent; } return (n.split('|').slice(0, 3).join('|') || '(unnamed)').replace(/\d+(\.\d+)?/g, '#'); };
  const vis = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  I.scene.traverse((o) => {
    const g = o.geometry; if (!g || seenG.has(g)) return; seenG.add(g);
    let b = 0;
    for (const a of [...Object.values(g.attributes), g.index].filter(Boolean)) { const arr = a.array ?? a.data?.array; if (arr && !seen.has(arr.buffer)) { seen.add(arr.buffer); b += arr.buffer.byteLength; } }
    const v = vis(o); const k = kindOf(o);
    out[v ? 'visible' : 'hidden'] += b; const m = out[v ? 'visibleByKind' : 'hiddenByKind']; m[k] = (m[k] ?? 0) + b;
  });
  const mb = (x) => +(x / 2 ** 20).toFixed(1);
  const top = (m) => Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => [k, mb(v)]));
  return { visibleMB: mb(out.visible), hiddenMB: mb(out.hidden), visibleByKind: top(out.visibleByKind), hiddenByKind: top(out.hiddenByKind) };
});
console.log(JSON.stringify(r, null, 1));
// Heap snapshot: ArrayBuffers by retainer path is heavy; take the summary of JSArrayBuffer sizes by constructor of their first retainer.
const cdp = await page.context().newCDPSession(page);
let chunks = [];
cdp.on('HeapProfiler.addHeapSnapshotChunk', (e) => chunks.push(e.chunk));
await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
fs.writeFileSync(process.argv[3] ?? 'snap.heapsnapshot', chunks.join(''));
await browser.close();
