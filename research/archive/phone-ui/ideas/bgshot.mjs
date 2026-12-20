import { chromium } from 'file:///D:/Downloads/keringkam/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const base = 'file:///' + process.cwd().replace(/\\/g, '/') + '/bgmock.html';
for (const s of [1,2,3,4]) { await p.goto(`${base}?s=${s}`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500); await p.screenshot({ path: `bg-${s}.png` }); }
await b.close();
