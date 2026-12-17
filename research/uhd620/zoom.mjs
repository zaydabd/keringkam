// Zoomed views of the far bank from the window (narrow fov, turned by yaw degrees), with post: node research/uhd620/zoom.mjs prefix [--q=quality=lightest] [--fov=14] [--yaws=-20,0,20] [--pitch=0]
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const prefix = argv.find((a) => !a.startsWith('--'));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 894 } });
if (process.env.LS) await page.addInitScript((v) => localStorage.setItem('keringkam.graphics', v), process.env.LS); // graphics settings (scripts/measure/settings.mjs)
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`${args.url ?? 'http://localhost:5174'}/?debug=1&t=10&${args.q ?? 'quality=lightest'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(4000);
await page.evaluate(() => { window.__interior.stop(); document.querySelectorAll('button, .panel, header, footer, p').forEach((e) => (e.style.visibility = 'hidden')); });
for (const yaw of (args.yaws ?? '-20,0,20').split(',').map(Number)) {
  await page.evaluate(async ([yaw, fov, pitch]) => {
    const I = window.__interior; const c = I.camera;
    c.userData.base ??= c.quaternion.clone();
    c.quaternion.copy(c.userData.base);
    c.rotateY((yaw * Math.PI) / 180); c.rotateX((pitch * Math.PI) / 180);
    c.fov = fov; c.updateProjectionMatrix();
    for (let i = 0; i < 40; i++) { I.draw(); await new Promise((r) => requestAnimationFrame(r)); }
  }, [yaw, Number(args.fov ?? 14), Number(args.pitch ?? 0)]);
  const f = `${prefix}${yaw}.png`; await page.screenshot({ path: f }); console.log(f);
}
await browser.close();
