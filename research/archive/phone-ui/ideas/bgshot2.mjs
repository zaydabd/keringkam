import { chromium } from 'file:///D:/Downloads/keringkam/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const base = 'file:///' + process.cwd().replace(/\\/g, '/') + '/bgmock2.html';
for (const s of ['A','B','C','D']) { await p.goto(`${base}?s=${s}`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800); await p.screenshot({ path: `bg2-${s}.png` }); await p.screenshot({ path: `bg2-${s}-zoom.png`, clip: { x: 0, y: 470, width: 390, height: 374 } }); }
await b.close();
