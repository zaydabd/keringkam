// The live window shot with the meshes whose name matches --hide (a regex) hidden: node hideshot.mjs out.png --hide=sheer [--q=quality=high] [--url=]
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const out = argv.find((a) => !a.startsWith('--'));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 } });
await page.goto(`${args.url ?? 'http://localhost:5174'}/?debug=1&${args.q ?? 'quality=high'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
const hidden = await page.evaluate((re) => { const r = new RegExp(re); const names = []; window.__interior.scene.traverse((o) => { if (o.isMesh && r.test(o.name)) { o.visible = false; names.push(o.name); } }); return names; }, args.hide ?? 'sheer');
await page.waitForTimeout(10000);
await page.screenshot({ path: out });
console.log(out, hidden.length, [...new Set(hidden)].slice(0, 10).join(','));
await browser.close();
