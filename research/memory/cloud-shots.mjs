// Stills of the window shot's sky for takram settings: research/memory/clouds-<name>.png
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`http://localhost:5174/?debug=1&quality=high&t=10`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior?.takram && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(4000);
await page.evaluate(() => window.__interior.stop());
const sets = { today: 'c.qualityPreset="high";c.shadow.mapSize.setScalar(1024)', map512: 'c.qualityPreset="high";c.shadow.mapSize.setScalar(512)', medium: 'c.qualityPreset="medium"', low: 'c.qualityPreset="low"' };
for (const [name, code] of Object.entries(sets)) {
  await page.evaluate(async (code) => {
    const I = window.__interior, c = I.takram.clouds;
    new Function('c', code)(c);
    for (let i = 0; i < 60; i++) { I.draw(); await new Promise((r) => requestAnimationFrame(r)); }
  }, code);
  await page.screenshot({ path: `research/memory/clouds-${name}.png`, clip: { x: 560, y: 0, width: 900, height: 560 } });
}
await browser.close();
