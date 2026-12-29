// What of the garden and the house's outside can be seen from inside the room. Every triangle (a
// leaf card or a vine's leaf counts as one part) is drawn in its own colour from a grid of places a
// person can stand, all round but backwards, and the colours that reach the picture are counted.
// The curtains, furniture and carved panels are left out and the hedge's cards drawn a quarter
// smaller, so it finds too much rather than too little. The side window counts as shut (its curtain:
// stage/viewCull.js SIDE_OPEN). Takes about half a minute after the load.
//   node scripts/measure/seen-outside.mjs [out.json] [--url=http://localhost:5174] [--q=quality=veryHigh]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { setOptions } from './options.mjs';

const argv = process.argv.slice(2);
const args = Object.fromEntries(
  argv.filter((a) => a.startsWith('--')).map((a) => [a.slice(2, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]),
);
const out = argv.find((a) => !a.startsWith('--'));
const base = args.url ?? 'http://localhost:5174';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await setOptions(page, `debug=1&t=10&sway=off&${args.q ?? 'quality=veryHigh'}`);
await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__interior && !document.querySelector('.veil'), null, {
  timeout: 90000,
  polling: 250,
});
const result = await page.evaluate(async () => {
  const THREE = await import('/node_modules/.vite/deps/three.js');
  const { PLAN } = await import('/src/lib/three/scene/world/plan.js');
  const I = window.__interior;
  I.stop();
  const { renderer, scene } = I;
  const world = new THREE.Scene();
  world.background = new THREE.Color(0);
  const vertex = (body) => `attribute vec3 id; varying vec3 vId; varying vec2 vUv; ${body}`;
  const solid = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: vertex(
      'void main() { vId = id; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    ),
    fragmentShader: 'varying vec3 vId; void main() { gl_FragColor = vec4(vId, 1.0); }',
  });
  const wall = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide });
  const cards = (map, cells) =>
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { map: { value: map } },
      vertexShader: vertex(`attribute vec2 corner; attribute float kind;
        void main() { vId = id; vec4 mv = modelViewMatrix * vec4(position, 1.0); float r = length(mv.xyz);
          mv.xy += corner * 0.75; gl_Position = projectionMatrix * mv;
          vec4 q = projectionMatrix * vec4(0.0, 0.0, -r, 1.0); gl_Position.z = q.z / q.w * gl_Position.w;
          vUv = vec2((uv.x + kind) / ${cells}.0, uv.y); }`),
      fragmentShader:
        'uniform sampler2D map; varying vec3 vId; varying vec2 vUv; void main() { if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(vId, 1.0); }',
    });
  let next = 1;
  const parts = []; // { name, first, count, at: Float32Array (each part's place), tris: triangles a part }
  const p = new THREE.Vector3();
  const add = (o, positions, perPart, material, extra = {}) => {
    const g = new THREE.BufferGeometry();
    const n = positions.length / 3;
    const count = n / perPart;
    const id = new Uint8Array(n * 3);
    const at = new Float32Array(count * 3);
    for (let i = 0; i < n; i++) {
      const k = next + Math.floor(i / perPart);
      id.set([k & 255, (k >> 8) & 255, k >> 16], i * 3);
      for (let a = 0; a < 3; a++) at[Math.floor(i / perPart) * 3 + a] += positions[i * 3 + a] / perPart;
    }
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('id', new THREE.BufferAttribute(id, 3, true));
    for (const [k, a] of Object.entries(extra)) g.setAttribute(k, a);
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    world.add(mesh);
    parts.push({ name: o.name, first: next, count, at, tris: perPart / 3 });
    next += count;
  };
  const flat = (a, index) => {
    const r = new Float32Array(index.length * a.itemSize);
    for (let i = 0; i < index.length; i++)
      for (let c = 0; c < a.itemSize; c++) r[i * a.itemSize + c] = a.getComponent(index[i], c);
    return r;
  };
  for (const root of ['shell', 'garden'])
    scene.getObjectByName(root).traverse((o) => {
      if (!o.isMesh || o.name === 'bush core' || o.name === 'floor') return;
      const g = o.geometry;
      const index = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()];
      const local = flat(g.attributes.position, index);
      if (o.isInstancedMesh) {
        const all = new Float32Array(local.length * o.count);
        const m = new THREE.Matrix4();
        for (let k = 0; k < o.count; k++) {
          m.fromArray(o.instanceMatrix.array, k * 16).premultiply(o.matrixWorld);
          for (let i = 0; i < local.length; i += 3)
            p.fromArray(local, i)
              .applyMatrix4(m)
              .toArray(all, k * local.length + i);
        }
        return add(o, all, index.length, solid);
      }
      for (let i = 0; i < local.length; i += 3) p.fromArray(local, i).applyMatrix4(o.matrixWorld).toArray(local, i);
      if (!/^bush /.test(o.name)) return add(o, local, 3, solid);
      const map = o.material.uniforms.map.value;
      add(o, local, 6, cards(map, Math.round(map.image.width / map.image.height)), {
        corner: new THREE.BufferAttribute(flat(g.attributes.corner, index), 2),
        kind: new THREE.BufferAttribute(flat(g.attributes.kind, index), 1),
        uv: new THREE.BufferAttribute(flat(g.attributes.uv, index), 2),
      });
    });
  // What hides it: the room's walls, floor, ceiling and window frames, and the side window's curtain.
  scene.getObjectByName('room').traverse((o) => {
    if (!o.isMesh || !['wall', 'frame', 'floor', 'ceiling'].includes(o.name)) return;
    const mesh = new THREE.Mesh(o.geometry, wall);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(o.matrixWorld);
    world.add(mesh);
  });
  const R = PLAN.room;
  const s = PLAN.sideWindow;
  const shut = new THREE.Mesh(new THREE.PlaneGeometry(s.z1 - s.z0 + 0.3, 3), wall);
  shut.rotation.y = Math.PI / 2;
  shut.position.set(R.x1 - 0.01, 1.5, (s.z0 + s.z1) / 2);
  world.add(shut);

  const S = 1280;
  const target = new THREE.WebGLRenderTarget(S, S, { colorSpace: THREE.NoColorSpace });
  const cam = new THREE.PerspectiveCamera(92, 1, 0.05, 400);
  const pixels = new Uint8Array(S * S * 4);
  const words = new Uint32Array(pixels.buffer);
  const seen = new Uint32Array(next); // how many views each part shows in
  const last = new Int32Array(next).fill(-1);
  let view = 0;
  renderer.autoClear = true;
  for (const y of [0.9, 1.5])
    for (const z of [R.z0 + 0.3, R.z0 + 0.6, R.z0 + 0.95, R.z0 + 1.6, R.z0 + 2.8, 0])
      for (let x = R.x0 + 0.3; x <= R.x1 - 0.29; x += 0.61)
        for (const [yaw, pitch] of [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          cam.position.set(x, y, z);
          cam.rotation.set((pitch * Math.PI) / 2, (yaw * Math.PI) / 2, 0);
          cam.updateMatrixWorld();
          renderer.setRenderTarget(target);
          renderer.clear();
          renderer.render(world, cam);
          renderer.readRenderTargetPixels(target, 0, 0, S, S, pixels);
          for (let i = 0; i < words.length; i++) {
            const k = words[i] & 0xffffff;
            if (k && k < next && last[k] !== view) ((last[k] = view), seen[k]++);
          }
          view++;
        }
  return {
    views: view,
    glError: renderer.getContext().getError(),
    parts: parts.map((q) => {
      const shown = [];
      for (let i = 0; i < q.count; i++) if (seen[q.first + i]) shown.push(i);
      return { name: q.name, count: q.count, tris: q.tris, shown, at: [...q.at].map((v) => +v.toFixed(3)) };
    }),
  };
});
await browser.close();
console.log('views', result.views, 'gl error', result.glError);
for (const q of result.parts)
  console.log(
    `${q.name.padEnd(34)} ${String(q.count * q.tris).padStart(7)} triangles, ${((100 * q.shown.length) / q.count).toFixed(1)}% of its parts seen`,
  );
if (out) fs.writeFileSync(out, JSON.stringify(result));
