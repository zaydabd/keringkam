// How many of the tree meshes' materials are the same in all but the object: shaders, uniforms, textures' pixels.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://localhost:5174/?debug=1&quality=high`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, { timeout: 600000, polling: 500 });
const r = await page.evaluate(() => {
  const { scene } = window.__interior;
  const roots = []; scene.traverse((o) => o.name === 'flora-stylised' && roots.push(o));
  const texKey = new Map();
  const tk = (t) => {
    if (!t) return null;
    if (texKey.has(t)) return texKey.get(t);
    const img = t.image; let k = `${t.constructor.name}:${img?.width}x${img?.height}`;
    try {
      if (img?.data) { let h = 0; const d = img.data; for (let i = 0; i < d.length; i += 7) h = (h * 31 + d[i]) | 0; k += ':' + h; }
      else if (img) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 7) h = (h * 31 + d[i]) | 0; k += ':' + h; }
    } catch (e) { k += ':?' + t.uuid; }
    k += `:${t.repeat?.x},${t.repeat?.y},${t.wrapS},${t.wrapT}`;
    texKey.set(t, k); return k;
  };
  const val = (v) => v?.isTexture ? tk(v) : v?.toArray ? v.toArray().map((x) => +(+x).toFixed(5)) : Array.isArray(v) ? v.map(val) : typeof v === 'number' ? +v.toFixed(5) : v;
  const sig = (m) => {
    const u = m.uniforms ? Object.fromEntries(Object.entries(m.uniforms).map(([k, x]) => [k, val(x.value)])) : null;
    const plain = {}; for (const k of ['color', 'map', 'roughness', 'side', 'transparent', 'alphaTest', 'vertexColors', 'emissive']) if (k in m) plain[k] = val(m[k]);
    return JSON.stringify([m.type, m.name, (m.vertexShader ?? '').length, (m.fragmentShader ?? '').length, m.defines, u, plain, m.userData?.wind ?? null, m.onBeforeCompile?.toString().length]);
  };
  const mats = new Map(), sigs = new Map();
  const meshes = [];
  for (const root of roots) root.traverse((o) => o.isMesh && o.parent === root && meshes.push(o));
  for (const o of meshes) { const m = o.material; mats.set(m.uuid, m); }
  for (const m of mats.values()) { const s = sig(m); sigs.set(s, (sigs.get(s) ?? 0) + 1); }
  // meshes if joined by (material signature, square, view/mirror)
  const joined = new Set();
  for (const o of meshes) joined.add(sig(o.material) + (o.name.match(/\[.*\]/)?.[0] ?? '') + o.layers.mask);
  const joinedNoCell = new Set();
  for (const o of meshes) joinedNoCell.add(sig(o.material) + o.layers.mask);
  const byPart = {}; for (const o of meshes) { const p = o.name.replace(/^\S+ /, "").replace(/ \[.*$/, ""); byPart[p] ??= new Set(); byPart[p].add(sig(o.material)); }
  return { byPart: Object.fromEntries(Object.entries(byPart).map(([k, v]) => [k, v.size])), meshes: meshes.length, materials: mats.size, distinct: sigs.size, joinedPerSquare: joined.size, joinedNoSquares: joinedNoCell.size, sample: [...sigs.keys()].slice(0, 3).map((s) => s.slice(0, 300)) };
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
