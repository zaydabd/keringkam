// Memory and safety check for dropping the page's copies (the user, 2026-12-15): loads High at the
// window, takes a picture and the memory, then moves the Graphics sliders that rebuild or trim the
// plants and comes back to High, watching for errors, and takes a second picture.
// node research/memory/check.mjs <name> [--url=http://localhost:5174] [--moves=0]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const name = argv.find((a) => !a.startsWith('--')) ?? 'check';
const base = args.url ?? 'http://localhost:5174';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
page.on('console', (m) => (m.type() === 'error' || /GL_INVALID|WebGL/.test(m.text())) && errors.push(m.text()));
// LS='{"compactPlants":"on"}': settings over High, stored before the page loads (in place of ?quality=high).
const over = process.env.LS ? JSON.parse(process.env.LS) : null;
const HIGH = { resolution: '1080p', ao: 'auto', shadows: 'high', movingShadows: 'on', outlines: 'light', aa: 'auto', textures: 'high', reflectTrees: 100, reflectGrass: 100, reflectDetail: 5, grassDetail: 'high', grassDensity: 100, inkDetail: 100, treeFull: 400, treeFurthest: 100, keptTrees: 100, bushDetail: 100, branchDetail: 0, blobTrees: 'on', hiddenTrees: 'on', mirrorBranches: 'off', compactPlants: 'off', ...over };
if (over) await page.addInitScript((v) => localStorage.setItem('keringkam.graphics', v), JSON.stringify(HIGH));
await page.goto(`${base}/?debug=1${over ? '' : '&quality=high'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(8000);
const mem = async () => {
  await page.evaluate(() => window.gc?.());
  const cdp = await page.context().newCDPSession(page);
  const h = await cdp.send('Runtime.getHeapUsage');
  await cdp.detach();
  return { jsObjectsMB: Math.round(h.usedSize / 2 ** 20), buffersMB: Math.round((h.backingStorageSize ?? 0) / 2 ** 20), totalMB: Math.round((h.usedSize + (h.backingStorageSize ?? 0)) / 2 ** 20) };
};
const report = { load: await mem() };
await page.screenshot({ path: `research/memory/${name}-a.png` });
if (args.moves === '1' && (await page.evaluate(() => !!window.__interior.setQuality))) { // --moves=1: from before the settings were applied at load only (setQuality now only says a reload is needed)
  const steps = [
    { inkDetail: 50 }, { reflectDetail: 20 }, { hiddenTrees: 'off' }, { treeFull: 100 }, { branchDetail: 50 }, { bushDetail: 50, keptTrees: 50 }, { treeFurthest: 0 },
    {}, // High again
  ];
  report.moves = [];
  for (const s of steps) {
    const t0 = Date.now();
    await page.evaluate(([s, h]) => {
      const high = h;
      window.__q = { ...(window.__q ?? high), ...s };
      if (!Object.keys(s).length) window.__q = high;
      window.__interior.setQuality(window.__q);
    }, [s, HIGH]);
    const ms = Date.now() - t0;
    await page.waitForTimeout(1500);
    report.moves.push({ step: JSON.stringify(s), ms, errors: errors.length });
  }
  await page.waitForTimeout(4000);
  report.after = await mem();
  await page.screenshot({ path: `research/memory/${name}-b.png` });
}
report.errors = errors.slice(0, 20);
fs.writeFileSync(`research/memory/${name}.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
await browser.close();
