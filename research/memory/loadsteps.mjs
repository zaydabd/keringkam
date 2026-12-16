// What a page load spends its time on: the console's lines with the time each came, and the network's.
// node research/memory/loadsteps.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const t0 = Date.now();
const log = [];
page.on('console', (m) => log.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m.text().slice(0, 110)}`));
let reqs = 0, lastReq = 0;
const late = []; page.on('requestfinished', (r) => { reqs++; lastReq = Date.now() - t0; if (lastReq > 6000) late.push(`${(lastReq / 1000).toFixed(1)}s ${r.url().replace('http://localhost:5174', '').slice(0, 90)}`); }); page.on('response', (r) => r.status() === 404 && late.push('404 ' + r.url()));
await page.goto((process.env.URL ?? 'http://localhost:5174') + '/' + (process.env.Q ?? ''), { waitUntil: 'domcontentloaded' });
log.push(`${((Date.now() - t0) / 1000).toFixed(1)}s DOMContentLoaded`);
await page.waitForFunction(() => !document.querySelector('.veil'), null, { timeout: 180000, polling: 200 });
log.push(`${((Date.now() - t0) / 1000).toFixed(1)}s veil gone; ${reqs} requests, last at ${(lastReq / 1000).toFixed(1)}s`);
const prof = await page.evaluate(() => performance.getEntriesByType('resource').reduce((a, r) => { const k = r.name.includes('/node_modules/') ? 'deps' : r.name.includes('/src/') ? 'src' : 'other'; a[k] = (a[k] ?? 0) + 1; return a; }, {}));
console.log(log.join('\n'), '\n', JSON.stringify(prof), '\n', late.slice(0, 40).join('\n'));
await browser.close();
