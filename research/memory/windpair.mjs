// The window with the wind on, one frozen moment drawn twice: the still shadows kept (stage/shadows.js
// setKeepStill) and not. node research/memory/windpair.mjs a.png b.png
import { chromium } from 'playwright-core';
const [kept, all] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto('http://localhost:5174/?perf=60&quality=high', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(6000);
await page.evaluate(() => window.__interior.stop());
for (const [on, out] of [[false, all], [true, kept]]) {
  await page.evaluate((on) => { const I = window.__interior; I.shadows.setKeepStill(on); I.draw(); I.draw(); }, on);
  await page.screenshot({ path: out });
}
console.log('done');
await browser.close();
