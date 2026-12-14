// Top-down map with the hidden plants marked: node map.mjs <visibility.json> <out.png> x0 x1 z0 z1 [px per m] [threshold]
import { chromium } from 'file:///D:/Downloads/keringkam/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const [vis, out, x0, x1, z0, z1, ppm = '4', th = '5'] = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(vis, 'utf8'));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto('http://localhost:5173/?debug=1');
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.waitForTimeout(2000);
const url = await page.evaluate(async ({ copies, box, ppm, th }) => {
  const I = window.__interior; I.stop();
  const { renderer, scene, camera } = I;
  const THREE = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n)));
  const [x0, x1, z0, z1] = box;
  const W = Math.round((x1 - x0) * ppm), H = Math.round(Math.abs(z1 - z0) * ppm);
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  const cam = new THREE.OrthographicCamera(x0, x1, -z0, -z1, 1, 2000);
  // looking straight down, +x right, -z (towards the river) up
  cam.position.set(0, 600, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
  cam.left = x0; cam.right = x1; cam.top = -z0; cam.bottom = -z1;
  cam.top = -z1 * -1; // placeholder, set below
  cam.left = x0; cam.right = x1; cam.top = -z0 * -1; cam.bottom = -z1 * -1;
  // with up = -z, screen up is world -z: top edge is the most negative z
  cam.top = -Math.min(z0, z1); cam.bottom = -Math.max(z0, z1);
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  cam.layers.mask = camera.layers.mask;
  // hide the sky and anything high above (clouds), so the ground shows
  const hidden = [];
  scene.traverse((o) => { if ((/sky|cloud/i.test(o.name)) && o.visible) { o.visible = false; hidden.push(o); } });
  const rt = new THREE.WebGLRenderTarget(W, H);
  renderer.setRenderTarget(rt); renderer.render(scene, cam);
  const buf = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf); renderer.setRenderTarget(null);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) { img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); }
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  g.putImageData(img, 0, 0);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, W, H);
  const P = (x, z) => [(x - x0) / (x1 - x0) * W, (z - Math.min(z0, z1)) / Math.abs(z1 - z0) * H];
  const tree = (id) => id === 'kuchingTree' || id === 'pedada';
  const hid = copies.filter((c) => c.max <= th && ['kuchingTree', 'pedada', 'oakBush', 'bougainvillea'].includes(c.id));
  for (const c of hid) {
    const [px, py] = P(c.at[0], c.at[2]);
    const r = Math.max(5, Math.max(c.size[0], c.size[2]) / 2 * ppm);
    g.lineWidth = 3;
    g.strokeStyle = tree(c.id) ? '#ff2a2a' : '#ffa31a';
    g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.stroke();
    if (c.tris >= 8000) {
      g.font = 'bold 15px sans-serif'; g.lineWidth = 4; g.strokeStyle = 'black'; g.fillStyle = 'white';
      const t = `${Math.round(c.tris / 1000)}k`;
      g.strokeText(t, px + r + 3, py + 5); g.fillText(t, px + r + 3, py + 5);
    }
  }
  // the house: the room's box (plan.js), and the window spot
  const [hx0, hz0] = P(-4.2, -5.5), [hx1, hz1] = P(1.34, 1.2);
  g.fillStyle = '#2f7bff'; g.fillRect(hx0, hz0, Math.max(6, hx1 - hx0), Math.max(6, hz1 - hz0));
  const lab = (t, x, y, col) => { g.font = 'bold 18px sans-serif'; g.lineWidth = 5; g.strokeStyle = 'black'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
  lab('House', hx0 - 70, hz0 + 8, '#7fb2ff');
  g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(W - 330, 10, 320, 100);
  g.lineWidth = 3; g.strokeStyle = '#ff2a2a'; g.beginPath(); g.arc(W - 305, 37, 9, 0, 7); g.stroke();
  g.strokeStyle = '#ffa31a'; g.beginPath(); g.arc(W - 305, 67, 9, 0, 7); g.stroke();
  lab('Hidden tree (removed)', W - 285, 43, 'white');
  lab('Hidden bush (removed)', W - 285, 73, 'white');
  lab('River, house at the bottom', W - 320, 100, '#cccccc');
  hidden.forEach((o) => (o.visible = true));
  return c.toDataURL('image/png');
}, { copies: data.copies, box: [+x0, +x1, +z0, +z1], ppm: +ppm, th: +th });
fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
console.log('saved', out);
await browser.close();
