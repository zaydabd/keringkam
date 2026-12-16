import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 } });
page.on('console', (m) => /\[trees\]|\[flora\]/.test(m.text()) && console.log(m.text().slice(0, 3000)));
await page.goto('http://localhost:5174/?debug=1&quality=lightest', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await browser.close();
