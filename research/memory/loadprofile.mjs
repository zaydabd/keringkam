// Where a page load's main-thread time goes: a CPU profile of the load, by function (self and total).
// node research/memory/loadprofile.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
await cdp.send('Profiler.start');
const URL = process.env.URL ?? 'http://localhost:5174';
await page.goto(URL + '/' + (process.env.Q ?? ''), { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('.veil'), null, { timeout: 180000, polling: 500 });
const { profile } = await cdp.send('Profiler.stop');
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const dt = new Map();
profile.samples.forEach((id, i) => dt.set(id, (dt.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000));
const self = new Map(), total = new Map();
const name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.replace(/^.*\/src\//, '').replace(/\?.*$/, '').replace(/^.*node_modules\/\.vite\/deps\//, 'deps/')}:${n.callFrame.lineNumber + 1}`;
for (const [id, ms] of dt) {
  const n = byId.get(id);
  self.set(name(n), (self.get(name(n)) ?? 0) + ms);
  const seen = new Set();
  for (let p = id; p; p = parent.get(p)) { const k = name(byId.get(p)); if (!seen.has(k)) { seen.add(k); total.set(k, (total.get(k) ?? 0) + ms); } }
}
const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(v / 1000).toFixed(2)}s  ${k}`).join('\n');
console.log('programs', await page.evaluate(() => document.querySelector('canvas') && performance.now()), 'SELF\n' + top(self, 25) + '\n\nTOTAL\n' + top(total, 45));
await browser.close();
