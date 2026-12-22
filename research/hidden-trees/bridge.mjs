// Which bridge triangles show from inside the house: an ID pass over the scene's depth, from every spot.
// node bridge.mjs out.json [--url=http://localhost:5174] [--write]   --write puts the list in riverside/bridgeSeen.js
// Only the kept half of the bridge is built (bridgePlace.js KEEP_TO); the ids are mapped back to the whole
// model's triangles, which is what bridgeSeen.js counts.
import { chromium } from 'file:///D:/Downloads/keringkam/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const out = process.argv[2];
const url = process.argv.find((a) => a.startsWith('--url='))?.slice(6) ?? 'http://localhost:5174';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
// the page's own copy of bridge.js also hands over which triangles it kept
await page.route('**/riverside/bridge.js*', async (route) => {
  const response = await route.fetch(), text = await response.text();
  const body = text.replace('set(mesh, compact(whole, keep));', '$& (window.__keep ??= {})[mesh.name] = Array.from(keep);');
  if (body === text) throw new Error('bridge.js: the kept triangles are no longer where this script looks');
  await route.fulfill({ response, body });
});
await page.goto(`${url}/?debug=1`);
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil') && !window.__interior.landscape.pending, null, { timeout: 600000, polling: 500 });
await page.waitForTimeout(1500);
const r = await page.evaluate(async () => {
  const I = window.__interior; I.stop();
  const { renderer, scene, camera, landscape } = I;
  landscape.setHidden(false); // measure with everything drawn
  renderer.shadowMap.autoUpdate = false;
  const RT = (I.composer.readBuffer ?? I.composer.renderTarget1 ?? I.composer.inputBuffer).constructor;
  const Cam = camera.constructor;
  const meshes = [];
  scene.traverse((o) => { if (o.isMesh && (o.name === 'bridge' || o.name === 'bridge-soft')) meshes.push(o); });
  const Scene = scene.constructor, Mesh = meshes[0].constructor, SM = Object.getPrototypeOf(meshes[0].material).constructor;
  // the ShaderMaterial class: find one in the scene
  let ShaderMaterial = null;
  scene.traverse((o) => { if (!ShaderMaterial && o.material?.isShaderMaterial && !o.material.isRawShaderMaterial) ShaderMaterial = o.material.constructor; });
  const idMat = new ShaderMaterial({
    vertexShader: 'flat varying float vId; void main(){ vId = float(gl_VertexID / 3 + 1); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'flat varying float vId; void main(){ float id = vId; gl_FragColor = vec4(mod(id, 256.0) / 255.0, mod(floor(id / 256.0), 256.0) / 255.0, floor(id / 65536.0) / 255.0, 1.0); }',
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: 2,
  });
  idMat.depthFunc = 3; // LessEqualDepth
  const idScenes = meshes.map((m) => { const s = new Scene(); const c = new Mesh(m.geometry, idMat); c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); c.matrixWorld.copy(m.matrixWorld); c.layers.enableAll(); c.frustumCulled = false; s.add(c); return s; });
  const seen = meshes.map(() => new Set());
  const views = [];
  const spots = [[0, 0.9, 0], [0, 1.5, 0], [-0.475, 1.5, -4.62], [-2.47, 1.5, -5.0], [-2.47, 1.1, -4.8], [-0.475, 1.5, -5.0], [-0.475, 1.1, -4.8], [0.96, 1.5, -5.0], [0.96, 1.1, -4.8], [0.95, 1.5, -1.95], [-1.5, 1.5, -2.5]];
  // Tiles over the bridge from each spot, about 0.01 degrees a pixel (5x the window shot at 1080p),
  // so no thin truss member is lost between pixels.
  const corners = [];
  for (const m of meshes) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) corners.push([x, y, z]); }
  const TILE = 20, PX = 2048;
  for (const e of spots) {
    let y0 = Infinity, y1 = -Infinity, p0 = Infinity, p1 = -Infinity;
    for (const [x, y, z] of corners) {
      const dx = x - e[0], dy = y - e[1], dz = z - e[2];
      const yaw = Math.atan2(dx, -dz) * 180 / Math.PI, pitch = Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI;
      y0 = Math.min(y0, yaw); y1 = Math.max(y1, yaw); p0 = Math.min(p0, pitch); p1 = Math.max(p1, pitch);
    }
    for (let yaw = y0 + TILE / 2 - 1; yaw < y1 + TILE / 2; yaw += TILE - 2) for (let pitch = p0 + TILE / 2 - 1; pitch < p1 + TILE / 2; pitch += TILE - 2) views.push({ e, yaw, pitch, fov: TILE, w: PX, h: PX });
  }
  for (const e of spots) for (const yaw of [-90, -60, -30, 0, 30, 60, 90]) for (const pitch of [-8, 15]) views.push({ e, yaw, pitch, fov: 90, w: 1536, h: 1536 });
  for (const yaw of [-15, 0, 15]) views.push({ e: [-0.475, 1.5, -4.62], yaw, pitch: 4.3, fov: 54, w: 2560, h: 1440 });
  const t0 = performance.now();
  const targets = {};
  for (const v of views) {
    const key = `${v.w}x${v.h}`;
    const rt = (targets[key] ??= new RT(v.w, v.h));
    renderer.setPixelRatio(1); renderer.setSize(v.w, v.h, false);
    const cam = new Cam(v.fov, v.w / v.h, 0.05, 5000); cam.layers.mask = camera.layers.mask;
    cam.position.set(...v.e); cam.rotation.set(v.pitch * Math.PI / 180, -v.yaw * Math.PI / 180, 0, 'YXZ'); cam.updateMatrixWorld();
    renderer.setRenderTarget(rt);
    renderer.autoClear = true; renderer.render(scene, cam);
    renderer.autoClear = false;
    const buf = new Uint8Array(v.w * v.h * 4);
    idScenes.forEach((s, k) => {
      renderer.setClearColor(0x000000, 1); renderer.clearColor();
      renderer.render(s, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, v.w, v.h, buf);
      for (let i = 0; i < buf.length; i += 4) { const id = buf[i] + buf[i + 1] * 256 + buf[i + 2] * 65536; if (id) seen[k].add(id - 1); }
    });
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
  }
  return { ms: performance.now() - t0, views: views.length, meshes: meshes.map((m, k) => ({ name: m.name, tris: m.geometry.attributes.position.count / 3, whole: window.__keep[m.name].length, seen: (() => { const ids = []; window.__keep[m.name].forEach((v, t) => v && ids.push(t)); return [...seen[k]].map((t) => ids[t]).sort((a, b) => a - b); })() })) };
});
fs.writeFileSync(out, JSON.stringify(r));
console.log((r.ms / 1000).toFixed(1), 's', r.views, 'views', r.meshes.map((m) => `${m.name}: ${m.seen.length} of ${m.tris} seen`).join('; '));
if (process.argv.includes('--write')) {
  const file = new URL('../../src/lib/three/scene/riverside/bridgeSeen.js', import.meta.url);
  const head = fs.readFileSync(file, 'utf8').split('export const BRIDGE_SEEN')[0];
  const runs = (ids) => ids.reduce((a, id) => { if (a.length && a.at(-2) + a.at(-1) === id) a[a.length - 1]++; else a.push(id, 1); return a; }, []);
  const body = r.meshes.map((m) => `  '${m.name}': { triangles: ${m.whole}, seen: [${runs(m.seen).join(', ')}] },`).join('\n');
  fs.writeFileSync(file, `${head}export const BRIDGE_SEEN = {\n${body}\n};\n`);
}
await browser.close();
