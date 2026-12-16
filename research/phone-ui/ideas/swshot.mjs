import { chromium } from 'file:///D:/Downloads/keringkam/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const base = 'file:///' + process.cwd().replace(/\\/g, '/') + '/sw.html';
for (const v of [1,2,3,4,5]) { await p.goto(`${base}?v=${v}`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500); await p.screenshot({ path: `sw-${v}.png` }); }
await b.close();
