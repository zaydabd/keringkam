// A still frame for exact comparisons: no post passes, the wind's clock fixed (?t), the window shot.
// node research/memory/still.mjs out.png [--url=http://localhost:5174] [--t=10]
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const out = argv.find((a) => !a.startsWith('--'));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
const { PRESETS } = await import('file:///D:/Downloads/keringkam/src/lib/three/scene/settings/quality.js');
const over = process.env.LS ? JSON.parse(process.env.LS) : null;
if (over) { const { label, ...high } = PRESETS.high; await page.addInitScript((v) => localStorage.setItem('keringkam.graphics', v), JSON.stringify({ ...high, ...over })); }
await page.goto(`${args.url ?? 'http://localhost:5174'}/?debug=${args.debug ?? "nopost"}${over ? '' : '&quality=high'}&t=${args.t ?? 10}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(6000);
await page.screenshot({ path: out });
console.log(out, 'errors', JSON.stringify(errors));
await browser.close();
