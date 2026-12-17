// Every outside plant copy's most pixels from inside the house: 11 spots, 7 directions each, a 90°
// lens at 768 px (as research/hidden-trees/hidden.mjs), with Hidden trees off so every copy is drawn.
// One render a view: each plant mesh writes its depth into a float target (its own cut-outs kept),
// everything else writes nothing but still hides what is behind it; each plant pixel goes to the copy
// nearest where it lands (its crown's spread, plus 3 m).
// node research/uhd620/visible.mjs out.json
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
if (process.env.LS) await page.addInitScript((v) => localStorage.setItem('keringkam.graphics', v), process.env.LS);
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto('http://localhost:5174/?debug=1&t=10', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
await page.waitForTimeout(2000);
const result = await page.evaluate(async () => {
  const I = window.__interior; I.stop();
  const { renderer, scene, camera } = I;
  const threeUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js/.test(n));
  const THREE = await import(threeUrl);
  let flora = [];
  const plantMeshes = new Set();
  scene.traverse((o) => {
    if (o.name !== 'flora-stylised') return;
    if (o.userData.copies) flora = flora.concat(o.userData.copies);
    o.traverse((m) => m.isMesh && m.geometry.attributes.windRoot && plantMeshes.add(m));
  });
  // Materials: plants write their windRoot, the rest black with alpha 0.
  const swapped = [];
  const blank = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: false });
  blank.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace(/}\s*$/, '  gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);\n}'); };
  const idOf = new Map();
  scene.traverse((o) => {
    if (!o.isMesh && !o.isPoints && !o.isLine) return;
    swapped.push([o, o.material]);
    if (!plantMeshes.has(o)) { if (o.isMesh && o.material && !o.material.transparent) o.material = blank; else o.visible = (o.userData.__wasVisible = o.visible, false); return; }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const made = mats.map((m) => {
      if (idOf.has(m)) return idOf.get(m);
      const c = m.clone();
      if (m.uniforms) c.uniforms = m.uniforms; // the same values (textures, wind)
      const prev = m.onBeforeCompile;
      c.onBeforeCompile = (s, r) => {
        prev?.call(m, s, r);
        s.fragmentShader = s.fragmentShader.replace(/}\s*$/, '  gl_FragColor = vec4(gl_FragCoord.z, 0.0, 1.0, 1.0);\n}');
      };
      c.customProgramCacheKey = () => (m.customProgramCacheKey?.() ?? '') + '|id';
      c.transparent = false; c.blending = THREE.NoBlending;
      idOf.set(m, c);
      return c;
    });
    o.material = Array.isArray(o.material) ? made : made[0];
  });
  const S = 768;
  const rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType, format: THREE.RGBAFormat, samples: 0 });
  const cam = new THREE.PerspectiveCamera(90, 1, 0.05, 5000);
  cam.layers.mask = camera.layers.mask;
  const buf = new Float32Array(S * S * 4);
  const spots = [
    ['seat', [0, 0.9, 0]], ['seat standing', [0, 1.5, 0]], ['window shot', [-0.475, 1.5, -4.62]],
    ['left window', [-2.47, 1.5, -5.0]], ['left window sitting', [-2.47, 1.1, -4.8]],
    ['middle window', [-0.475, 1.5, -5.0]], ['middle window sitting', [-0.475, 1.1, -4.8]],
    ['right window', [0.96, 1.5, -5.0]], ['right window sitting', [0.96, 1.1, -4.8]],
    ['side window', [0.95, 1.5, -1.95]], ['room middle', [-1.5, 1.5, -2.5]],
  ];
  const yaws = [-90, -60, -30, 0, 30, 60, 90];
  const bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null;
  renderer.setClearColor(0x000000, 0);
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  const copies = flora.filter((f) => !/behind the house/.test(f.group)).map((f) => ({ ...f, px: 0, where: null }));
  const CELL = 20, grid = new Map();
  for (const c of copies) { const k = `${Math.floor(c.at[0] / CELL)},${Math.floor(c.at[2] / CELL)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c); }
  const nearest = (x, z) => {
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL); let bd = Infinity, b = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of grid.get(`${gx + i},${gz + j}`) ?? []) {
      const d = Math.hypot(c.at[0] - x, c.at[2] - z) - (c.width ?? 4) / 2;
      if (d < bd) { bd = d; b = c; }
    }
    return bd < 3 ? b : null;
  };
  const v = new THREE.Vector3();
  let stray = 0;
  for (const [spot, eye] of spots) for (const yaw of yaws) {
    cam.position.set(...eye); cam.rotation.set(-8 * Math.PI / 180, -yaw * Math.PI / 180, 0, 'YXZ');
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf); renderer.setRenderTarget(null);
    const n = new Map();
    for (let i = 0, p = 0; i < buf.length; i += 4, p++) {
      if (buf[i + 3] < 0.5) continue;
      v.set(((p % S) + 0.5) / S * 2 - 1, (Math.floor(p / S) + 0.5) / S * 2 - 1, buf[i] * 2 - 1).unproject(cam);
      const c = nearest(v.x, v.z);
      if (c) n.set(c, (n.get(c) ?? 0) + 1); else stray++;
    }
    for (const [c, px] of n) if (px > c.px) { c.px = px; c.where = `${spot} yaw ${yaw}`; }
  }
  for (const [o, m] of swapped) { o.material = m; if ('__wasVisible' in o.userData) { o.visible = o.userData.__wasVisible; delete o.userData.__wasVisible; } }
  scene.background = bg; scene.fog = fog; renderer.toneMapping = tm;
  return { copies, stray };
});
fs.writeFileSync(out, JSON.stringify(result, null, 1));
const c = result.copies;
console.log(out, 'copies', c.length, 'stray px', result.stray, 'unseen', c.filter((x) => x.px === 0).length, '<=5px', c.filter((x) => x.px <= 5).length);
await browser.close();
