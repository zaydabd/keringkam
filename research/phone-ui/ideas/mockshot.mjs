import { chromium } from 'file:///D:/Downloads/keringkam/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const base = 'file:///' + process.cwd().replace(/\\/g, '/') + '/mock.html';
for (const c of ['A','B','C']) for (const v of ['fab1','fab3','room']) {
  await p.goto(`${base}?c=${c}&v=${v}`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500);
  await p.screenshot({ path: `mock-${c}-${v}.png` });
}
await b.close();
