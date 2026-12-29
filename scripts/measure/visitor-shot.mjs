// The window view as a visitor gets it with the clock running: load, press "Look out of
// the window", wait, shoot. node scripts/measure/visitor-shot.mjs out.png [--q=quality=veryHigh] [--wait=20000] [--w= --h= --dpr=]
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
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
});
const page = await b.newPage({
  viewport: { width: Number(args.w ?? 1240), height: Number(args.h ?? 894) },
  deviceScaleFactor: Number(args.dpr ?? 1),
});
await setOptions(page, args.q ?? 'quality=veryHigh');
await page.goto(args.url ?? 'http://localhost:5174', {
  waitUntil: 'domcontentloaded',
});
await page.getByRole('button', { name: 'Look out of the window' }).waitFor({ timeout: 600000 });
await page.waitForTimeout(15000);
await page.getByRole('button', { name: 'Look out of the window' }).click();
await page.waitForTimeout(Number(args.wait ?? 20000));
await page.screenshot({ path: out });
console.log(out);
await b.close();
