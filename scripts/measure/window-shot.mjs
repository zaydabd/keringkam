// The window shot with post, a preset or query: node scripts/measure/window-shot.mjs out.png [--q=quality=lightest] [--url=http://localhost:5174] [--wait=6000] [--t=10]
import { chromium } from 'playwright-core';
import { setOptions } from './options.mjs';
const argv = process.argv.slice(2);
const args = Object.fromEntries(
  argv
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const i = a.indexOf('=');
      return [a.slice(2, i), a.slice(i + 1)];
    }),
);
const out = argv.find((a) => !a.startsWith('--'));
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
});
const page = await browser.newPage({
  viewport: { width: Number(args.w ?? 1240), height: Number(args.h ?? 894) },
  deviceScaleFactor: Number(args.dpr ?? 1),
});
if (process.env.LS) await page.addInitScript((v) => localStorage.setItem('keringkam.graphics', v), process.env.LS); // graphics settings (settings.mjs)
if (process.env.LOOK)
  await page.addInitScript((v) => {
    const o = JSON.parse(localStorage.getItem('keringkam.look') ?? '{}');
    localStorage.setItem('keringkam.look', JSON.stringify({ ...o, ...JSON.parse(v) }));
  }, process.env.LOOK); // Look settings to merge, e.g. {"hour":17}
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
await setOptions(page, `debug=1${args.t === 'live' ? '' : `&t=${args.t ?? 10}`}&${args.q ?? 'quality=lightest'}`);
await page.goto(args.url ?? 'http://localhost:5174', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, {
  timeout: 600000,
  polling: 500,
});
if (args.click) await page.getByRole('button', { name: 'Look out of the window' }).click();
else await page.evaluate((s) => window.__interior.setShot(s, true), args.shot ?? 'window');
await page.waitForTimeout(Number(args.wait ?? 6000));
await page.screenshot({ path: out });
console.log(out, 'errors', JSON.stringify(errors));
await browser.close();
