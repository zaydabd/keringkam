import { chromium } from 'file:///D:/Downloads/keringkam/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await p.goto('http://localhost:5181/?view=fabric-armchair&quality=' + (process.argv[2] ?? 'low'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !document.querySelector('.veil'), null, { timeout: 240000, polling: 500 });
await p.waitForTimeout(6000);
const state = () => p.evaluate(() => ({ title: document.querySelector('h2')?.textContent, on: [...document.querySelectorAll('.tab')].findIndex((t) => t.classList.contains('on')), tabs: document.querySelectorAll('.tab').length,
  float: (() => { const r = document.querySelector('.float').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(','); })(),
  tabH: [...document.querySelectorAll('.tab')].map((t) => Math.round(t.getBoundingClientRect().height)).join(' ') }));
const out = [];
for (let i = 0; i < 6; i++) {
  await p.tap(`.tab:nth-child(${i + 1})`); await p.waitForTimeout(4500);
  await p.screenshot({ path: `${process.argv[2] ?? 'low'}-all-${i + 1}.png` });
  const s = await state(); out.push({ step: `tap tab ${i + 1}`, ...s });
  await p.tap('h2'); await p.waitForTimeout(1500);
  const open = await p.evaluate(() => document.querySelector('.cards').classList.contains('more'));
  await p.screenshot({ path: `${process.argv[2] ?? 'low'}-all-${i + 1}-open.png` });
  await p.tap('h2'); await p.waitForTimeout(1200);
  const closed = await p.evaluate(() => !document.querySelector('.cards').classList.contains('more'));
  out.at(-1).openClose = open && closed;
}
// swipes on the cards: left goes on, right goes back (wraps)
const swipe = (dx) => p.evaluate((dx) => {
  const el = document.querySelector('.cards'), r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + 40;
  const t = (cx) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: y });
  el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(x)], changedTouches: [t(x)], bubbles: true }));
  el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(x + dx)], bubbles: true }));
}, dx);
await swipe(-120); await p.waitForTimeout(3500); out.push({ step: 'swipe left from 6', ...(await state()) });
await swipe(120); await p.waitForTimeout(3500); out.push({ step: 'swipe right', ...(await state()) });
await swipe(-20); await p.waitForTimeout(2000); out.push({ step: 'short swipe (ignored)', ...(await state()) });
await p.tap('.back'); await p.waitForTimeout(3500);
out.push({ step: 'Back', tabsLeft: await p.evaluate(() => document.querySelectorAll('.tab').length), room: await p.evaluate(() => !!document.querySelector('.shot')) });
await p.screenshot({ path: (process.argv[2] ?? 'low') + '-all-back.png' });
console.log(JSON.stringify(out, null, 1)); console.log('errors', errors);
await b.close();
