// Counts the triangles drawn in one frame of the window view, by pass and by plant mesh.
// node scripts/measure/triangles.mjs <out.json> [--url=http://localhost:5174] [--q=extra query] [--shot=out.png]
// Every draw goes through renderer.renderBufferDirect: it is wrapped, and each draw's triangles
// (its index or vertex count, clipped by the draw range and group, times its instances) are added
// to the pass running at the time (the river's mirror, or a composer pass) and, in the scene pass,
// to its mesh's name. Kuching trees: meshes named kuchingTree|seed|lod|...; pink: seed 3 (tabebuia,
// kuchingTree.js DESIGN_BY_SEED) or a tabebuia variant.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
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
const out = argv.find((a) => !a.startsWith('--')) ?? 'measure.json';
const base = args.url ?? 'http://localhost:5174';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11',
  ],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
// --set=key=value,...: Graphics settings saved before the page loads (the rest Very High), in place of quality=veryHigh.
const set = args.set
  ? Object.fromEntries(
      args.set
        .split(',')
        .map((kv) => kv.split('='))
        .map(([k, v]) => [k, isNaN(v) ? v : Number(v)]),
    )
  : null;
if (set) await page.addInitScript((s) => localStorage.setItem('keringkam.graphics', JSON.stringify(s)), set);
const t0 = Date.now();
await setOptions(
  page,
  `debug=1${set || /quality=/.test(args.q ?? '') ? '' : '&quality=veryHigh'}${args.q ? `&${args.q}` : ''}`,
);
await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, {
  timeout: 600000,
  polling: 500,
});
await page.evaluate(() => window.__interior.setShot('window', true));
await page.waitForTimeout(3000);
const result = await page.evaluate(() => {
  const I = window.__interior;
  I.stop();
  const { renderer, camera, composer, landscape } = I;
  let phase = 'other';
  const passes = {},
    meshes = {};
  const orig = renderer.renderBufferDirect.bind(renderer);
  renderer.renderBufferDirect = (cam, scene, geometry, material, object, group) => {
    const index = geometry.index,
      pos = geometry.attributes.position;
    let start = 0,
      count = index ? index.count : pos ? pos.count : 0;
    const dr = geometry.drawRange;
    start = Math.max(start, dr.start);
    count = Math.min(count, dr.start + dr.count) - start;
    if (group) {
      const gs = Math.max(start, group.start),
        ge = Math.min(start + count, group.start + group.count);
      count = ge - gs;
    }
    let tris = Math.max(0, count) / 3;
    if (object.isInstancedMesh) tris *= object.count;
    else if (geometry.isInstancedBufferGeometry)
      tris *= Math.min(geometry.instanceCount, geometry._maxInstanceCount ?? Infinity);
    const p = cam === camera ? phase : `${phase} (other camera)`;
    passes[p] = (passes[p] ?? 0) + tris;
    if (p === 'scene' || p === 'ink' || p.startsWith('mirror')) {
      const k = `${p}: ${object.name || '(unnamed)'}`;
      meshes[k] = (meshes[k] ?? 0) + tris;
    }
    return orig(cam, scene, geometry, material, object, group);
  };
  const mirror = landscape.renderMirror.bind(landscape);
  landscape.renderMirror = (...a) => {
    phase = 'mirror';
    const r = mirror(...a);
    phase = 'other';
    return r;
  };
  for (const pass of composer.passes) {
    const name =
      pass.constructor.name === 'RenderPass'
        ? 'scene'
        : /ink|outline/i.test(pass.constructor.name)
          ? 'ink'
          : pass.constructor.name;
    const r = pass.render.bind(pass);
    pass.render = (...a) => {
      phase = name;
      const x = r(...a);
      phase = 'other';
      return x;
    };
  }
  I.draw();
  renderer.renderBufferDirect = orig;
  return { passes, meshes, info: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } };
});
// The plant meshes by kind, in the scene pass (what the window shows) and the ink pass.
const kinds = {};
for (const [k, tris] of Object.entries(result.meshes)) {
  const [pass, name] = k.split(': ');
  const m = /^kuchingTree\|(\d+)\|(\w+)\|[^ ]*?(\|(\w+))? (\w+)/.exec(name);
  let kind = 'other';
  if (m) {
    const pink = m[1] % 5 === 3 || /tabebuia/.test(m[4] ?? '');
    kind = pink ? 'pink' : 'kuching detailed';
    kind += ` ${m[5]}`;
  }
  const key = `${pass}: ${kind}`;
  kinds[key] = (kinds[key] ?? 0) + tris;
}
const round = (o) =>
  Object.fromEntries(
    Object.entries(o)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => [k, Math.round(v)]),
  );
const report = {
  passes: round(result.passes),
  kinds: round(kinds),
  meshes: round(result.meshes),
  info: result.info,
  s: (Date.now() - t0) / 1000,
};
fs.writeFileSync(out, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ passes: report.passes, kinds: report.kinds }, null, 1));
if (args.shot) await page.screenshot({ path: args.shot });
await browser.close();
