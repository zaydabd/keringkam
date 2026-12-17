// Top-down map of the outside plants by how they are grouped for detail, with distance rings from the
// window: node research/uhd620/topdown.mjs out.png [--q=quality=lightest] [--vis=visible.json --edge=12]
// --zones=zones.json: the user's loops (in an earlier map's pixels, as zones.json says): each copy
// takes the zone it stands in, else the nearest copy's that has one; written to --groupsOut, and the
// map drawn plain by zone (small dots, no labels).
// --vis: the copies never seen from inside (visible.mjs, 0 px) drawn grey (to go), except those
// within --edge m of a seen one (kept, ringed: the edge of the view).
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2);
const out = argv.find((a) => !a.startsWith('--'));
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1300 }, deviceScaleFactor: 2 });
await page.goto(`http://localhost:5174/?debug=1&t=10&${args.q ?? 'quality=lightest'}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(1500);
const data = await page.evaluate(() => {
  const I = window.__interior; let copies = [];
  I.scene.traverse((o) => o.name === 'flora-stylised' && o.userData.copies && (copies = copies.concat(o.userData.copies)));
  const c = I.camera; const d = c.getWorldDirection(c.position.clone());
  // Big meshes for context: the bridge and the water, by their boxes.
  return { copies, eye: [c.position.x, c.position.z], dir: [d.x, d.z], hfov: 2 * Math.atan(Math.tan((c.fov * Math.PI) / 360) * c.aspect) };
});
if (args.vis) {
  const vis = JSON.parse(fs.readFileSync(args.vis, 'utf8')).copies;
  const pxAt = (c) => vis.find((v) => v.id === c.id && Math.hypot(v.at[0] - c.at[0], v.at[2] - c.at[2]) < 0.05)?.px ?? null;
  for (const c of data.copies) c.px = pxAt(c);
  const seen = data.copies.filter((c) => c.px > 0);
  const edge = Number(args.edge ?? 12);
  // No edge filler on our side of the river (our verge and bank): the user, 2026-12-16.
  const far = (c) => !/near bank|near verge/.test(c.group ?? '');
  for (const c of data.copies) c.fate = c.px == null ? 'seen' : c.px > 0 ? 'seen' : far(c) && seen.some((o) => Math.hypot(o.at[0] - c.at[0], o.at[2] - c.at[2]) < edge) ? 'edge' : 'gone';
  data.vis = true;
}
await page.setContent('<canvas id=c width=3200 height=2600 style="width:1600px;height:1300px"></canvas>');
if (args.zones) data.zones = JSON.parse(fs.readFileSync(args.zones, 'utf8'));
const placed = await page.evaluate((D) => {
  const cv = document.getElementById('c'), g = cv.getContext('2d');
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, cv.width, cv.height);
  const pts = D.copies.filter((p) => !/behind the house/.test(p.group) && !['satinPothos', 'aglaonema', 'schismatoglottis'].includes(p.id)); // outside only
  const [ex, ez] = D.eye;
  // Fit: the eye and every plant.
  const xs = pts.map((p) => p.at[0]).concat(ex), zs = pts.map((p) => p.at[2]).concat(ez);
  const x0 = Math.min(...xs) - 20, x1 = Math.max(...xs) + 20, z0 = Math.min(...zs) - 20, z1 = Math.max(...zs) + 20;
  const pad = 140, k = Math.min((cv.width - 2 * pad - 700) / (x1 - x0), (cv.height - 2 * pad) / (z1 - z0));
  const X = (x) => pad + (x - x0) * k, Z = (z) => pad + (z - z0) * k;
  if (D.zones) {
    const inside = (px, pz, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) c = !c; } return c; };
    const sc = D.zones.scale;
    for (const p of pts) for (const [name, polys] of Object.entries(D.zones.zones)) if (polys.some((poly) => inside(X(p.at[0]), Z(p.at[2]), poly.map(([a, b]) => [a * sc, b * sc])))) p.zone ??= name;
    const has = pts.filter((p) => p.zone);
    for (const p of pts) if (!p.zone) { let bd = Infinity; for (const o of has) { const d = Math.hypot(o.at[0] - p.at[0], o.at[2] - p.at[2]); if (d < bd) { bd = d; p.zone = o.zone; p.guessed = true; } } }
  }
  // View wedge.
  const a = Math.atan2(D.dir[1], D.dir[0]);
  g.fillStyle = 'rgba(80,120,200,0.08)'; g.beginPath(); g.moveTo(X(ex), Z(ez));
  g.arc(X(ex), Z(ez), 500 * k, a - D.hfov / 2, a + D.hfov / 2); g.closePath(); g.fill();
  // Rings.
  g.font = '26px sans-serif'; g.textAlign = 'center';
  for (const r of [50, 100, 150, 200, 250, 300, 350, 400]) {
    g.strokeStyle = r % 100 ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.3)'; g.lineWidth = 2;
    g.beginPath(); g.arc(X(ex), Z(ez), r * k, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(`${r} m`, X(ex + Math.cos(a) * r), Z(ez + Math.sin(a) * r) - 6);
  }
  const KINDS = [
    ['Stair + verge trees (own slider)', '#d62828', (p) => p.detailGroup === 'kept'],
    ['Bushes (own slider)', '#f4a261', (p) => p.detailGroup === 'bush'],
    ['Pink trees (always detailed, falloff)', '#e05fa6', (p) => /tabebuia/.test(p.key) && /\|near\|/.test(p.key)],
    ['Kuching detailed trees (falloff)', '#2a9d3f', (p) => p.id === 'kuchingTree' && /\|near\|/.test(p.key)],
    ['Kuching blob trees (far model)', '#1d4d2b', (p) => p.id === 'kuchingTree' && /\|far\|/.test(p.key)],
    ['Pedada (own rule)', '#2f6fd6', (p) => p.id === 'pedada'],
    ['Bougainvillea', '#8e44ad', (p) => p.id === 'bougainvillea'],
    ['Other', '#888', () => true],
  ];
  const kindOf = (p) => KINDS.find(([, , f]) => f(p));
  const count = new Map(); const fates = {};
  const ZONES = [['best', 'Best detail', '#1e8a4c'], ['second', 'Second best', '#2457d6'], ['third', 'Second worst', '#6b4226'], ['worst', 'Worst detail', '#c9a27a'], ['gone', 'Delete', '#e02424']];
  if (D.zones) {
    const zn = {};
    for (const p of pts) {
      const [, , col] = ZONES.find(([n]) => n === p.zone);
      zn[p.zone] = (zn[p.zone] ?? 0) + 1;
      g.beginPath(); g.arc(X(p.at[0]), Z(p.at[2]), p.id === 'oakBush' ? 6 : 10, 0, Math.PI * 2);
      if (p.zone === 'gone') { g.strokeStyle = col; g.lineWidth = 4; g.stroke(); } else { g.fillStyle = col; g.fill(); }
    }
    g.fillStyle = '#000'; g.beginPath(); g.arc(X(ex), Z(ez), 12, 0, Math.PI * 2); g.fill();
    g.font = 'bold 28px sans-serif'; g.textAlign = 'left'; g.fillText('Window', X(ex) + 18, Z(ez) + 10);
    let y = 180; const lx = cv.width - 680;
    g.font = 'bold 34px sans-serif'; g.fillText('Tree detail groups', lx, 120); g.font = '28px sans-serif';
    for (const [n, label, col] of ZONES) { g.fillStyle = col; g.beginPath(); g.arc(lx + 18, y - 9, 12, 0, Math.PI * 2); g.fill(); g.fillStyle = '#222'; g.fillText(`${label}: ${zn[n] ?? 0}`, lx + 46, y); y += 50; }
    g.font = '24px sans-serif'; g.fillStyle = '#444'; y += 20;
    for (const line of ['Big dots trees, small dots bushes', 'Red rings: to delete']) { g.fillText(line, lx, y); y += 36; }
    return pts.map((p) => ({ id: p.id, at: p.at, group: p.group, zone: p.zone, guessed: !!p.guessed }));
  }
  for (const p of pts) {
    const [label, col] = kindOf(p);
    const r = Math.max(5, ((p.width ?? 4) / 2) * k);
    fates[p.fate ?? 'seen'] = (fates[p.fate ?? 'seen'] ?? 0) + 1;
    if (p.fate === 'gone') {
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; const q = Math.max(6, r * 0.6);
      g.beginPath(); g.moveTo(X(p.at[0]) - q, Z(p.at[2]) - q); g.lineTo(X(p.at[0]) + q, Z(p.at[2]) + q); g.moveTo(X(p.at[0]) + q, Z(p.at[2]) - q); g.lineTo(X(p.at[0]) - q, Z(p.at[2]) + q); g.stroke();
      continue;
    }
    count.set(label, (count.get(label) ?? 0) + 1);
    g.fillStyle = col + 'cc'; g.beginPath(); g.arc(X(p.at[0]), Z(p.at[2]), r, 0, Math.PI * 2); g.fill();
    if (p.fate === 'edge') { g.strokeStyle = '#000'; g.lineWidth = 4; g.stroke(); }
    // The leaf factor (from the model key), for the Kuching trees.
    const lv = p.id === 'kuchingTree' && Number(p.key.split('|')[3]);
    if (lv && lv !== 1) { g.fillStyle = '#000'; g.font = '16px sans-serif'; g.fillText(lv.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''), X(p.at[0]), Z(p.at[2]) + 5); }
  }
  // Eye.
  g.fillStyle = '#000'; g.beginPath(); g.arc(X(ex), Z(ez), 12, 0, Math.PI * 2); g.fill();
  g.font = 'bold 28px sans-serif'; g.textAlign = 'left'; g.fillText('Window', X(ex) + 18, Z(ez) + 10);
  // Legend.
  let y = 180; const lx = cv.width - 680;
  g.font = 'bold 34px sans-serif'; g.fillText(D.vis ? 'Trees seen from inside' : 'How the trees are grouped now', lx, 120);
  g.font = '28px sans-serif';
  for (const [label, col] of KINDS) {
    if (!count.get(label)) continue;
    g.fillStyle = col; g.beginPath(); g.arc(lx + 18, y - 9, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#222'; g.fillText(`${label}: ${count.get(label)}`, lx + 46, y); y += 50;
  }
  g.font = '24px sans-serif'; g.fillStyle = '#444';
  y += 20;
  const lines = D.vis ? [`Kept, seen: ${fates.seen ?? 0}`, `Kept, edge of the view (ringed): ${fates.edge ?? 0}`, `Never seen, to delete (×): ${fates.gone ?? 0}`, 'Seen: shows from any of 11 spots', 'in the room, 7 directions each', 'Numbers: leaf size factor', 'Belt behind the house left out'] : ['Numbers: leaf size factor', 'Blue wedge: the window view', 'Belt behind the house left out'];
  for (const line of lines) { g.fillText(line, lx, y); y += 36; }
  return null;
}, data);
if (placed && args.groupsOut) fs.writeFileSync(args.groupsOut, JSON.stringify(placed, null, 1));
await page.locator('#c').screenshot({ path: out });
console.log(out);
await browser.close();
