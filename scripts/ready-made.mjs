// Makes the files the page downloads in place of working things out (src/lib/three/readyMade.js),
// into src/assets/readymade/. Run it after a change to the far bank's ground or grass, to a fabric's
// place or the furniture under it, to the pot plant's paint, to the clouds, the painted sky or the times
// of day, or to any shader or graphics preset:
//   npm run ready-made              everything
//   npm run ready-made -- shaders   only the shader lists (or: files, skies, seen)
// The skies (scene/post/bakedSkies.js) are painted by the page in the installed Chrome and read back. They
// come before the shader lists: a preset with ready-made skies does not need the clouds' shaders.
// The shader lists are read from the installed Chrome, one load per preset, side by side. They hold the
// shaders' own text, which is the same on every system, so it does not matter where this runs.
// The seen and mirror lists (seen/record.mjs) say what shows of the scene from the camera's shots, in the view and in the
// river (scene/stage/seenParts.js): made
// again after anything in the scene is moved, added, taken away or reshaped, or a shot or the wind is changed.
// tests/readyMade.test.mjs fails when the grass, the fabrics or the paint no longer match what the code makes.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { setOptions } from './measure/options.mjs';
import { recordSeen } from './seen/record.mjs';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/assets/readymade');
const only = process.argv[2];
const SETTLED = 5000; // ms without a new shader before a list is taken as whole
fs.mkdirSync(OUT, { recursive: true });
const write = (name, bytes) => {
  fs.writeFileSync(path.join(OUT, name), bytes);
  console.log(name, (bytes.length / 1024).toFixed(0), 'KB');
};
const zip = (bytes) => gzipSync(bytes, { level: 9 });

async function makeFiles() {
  const { pack } = await import('../src/lib/three/readyMade.js');
  const { buildFarBank } = await import('../src/lib/three/scene/riverside/banks.js');
  const { SlotWriter } = await import('../src/lib/three/scene/riverside/contract.js');
  const { placeFarFur } = await import('../src/lib/three/scene/riverside/fur.js');
  const { FAR_GRASS_GROUND } = await import('../src/lib/three/scene/riverside/grass.js');
  const { paintPixels } = await import('../src/lib/three/vegetation/plants/pottedKit.js');
  const { READY_PAINT } = await import('../src/lib/three/vegetation/plants/schismatoglottis.js');
  const { drape } = await import('../src/lib/three/scene/house/drape.js');
  const { PLAN } = await import('../src/lib/three/scene/world/plan.js');
  const { default: sharp } = await import('sharp');

  const bank = buildFarBank(new SlotWriter(), { paint: FAR_GRASS_GROUND });
  write('grass.bin', zip(pack(placeFarFur(bank))));
  write('fabrics.bin', zip(pack(PLAN.fabrics.map(drape))));
  for (const { name, size, paint } of Object.values(READY_PAINT)) {
    const [width, height] = size;
    const pixels = new Uint8ClampedArray(width * height * 4);
    paintPixels(width, height, paint, pixels);
    const picture = sharp(Buffer.from(pixels.buffer), { raw: { width, height, channels: 4 } }).removeAlpha();
    write(`${name}.png`, await picture.png({ compressionLevel: 9 }).toBuffer());
  }
}

/** Calls work(chromium, url) with the page served at `url`. */
async function withPage(work) {
  const { chromium } = await import('playwright-core');
  const { createServer } = await import('vite');
  const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' });
  await server.listen();
  try {
    await work(chromium, server.resolvedUrls.local[0]);
  } finally {
    await server.close();
  }
}

async function makeShaderLists() {
  const { PRESETS } = await import('../src/lib/three/scene/settings/quality.js');
  await withPage((chromium, url) =>
    Promise.all(Object.keys(PRESETS).map((preset) => recordPreset(chromium, url, preset))),
  );
}

async function makeSeenLists() {
  const { PRESETS, sameScene } = await import('../src/lib/three/scene/settings/quality.js');
  const { pack } = await import('../src/lib/three/readyMade.js');
  const scenes = Object.keys(PRESETS).filter((preset) => sameScene(PRESETS[preset]) === preset);
  await withPage((chromium, url) =>
    Promise.all(
      scenes.map(async (scene) => {
        const lists = await recordSeen(chromium, url, scene);
        for (const [kind, list] of Object.entries(lists)) write(`${kind}-${scene}.bin`, zip(pack(list)));
      }),
    ),
  );
}

async function makeSkies() {
  const { TIMES } = await import('../src/lib/three/scene/settings/look.js');
  const { SKY_FACE, keepLight, skyMadeFrom } = await import('../src/lib/three/scene/post/bakedSkies.js');
  const { default: sharp } = await import('sharp');
  const index = {};
  const one = async (browser, url, name) => {
    const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
    const { hour } = TIMES[name];
    await setOptions(page, `quality=medium&ready=off&debug=1&hour=${hour}`);
    await page.goto(url, { waitUntil: 'commit' });
    await page.waitForFunction(
      () => window.__interior?.takram?.bake?.shown >= 0 && !window.__interior.takram.bake.due,
      null,
      { timeout: 120000, polling: 250 },
    );
    // the six faces' light as half floats, r g b a, bottom row first
    const base64 = await page.evaluate((side) => {
      const { renderer, takram } = window.__interior;
      const cube = takram.bake.cubes[takram.bake.shown];
      const size = side * side * 4;
      const all = new Uint16Array(size * 6);
      for (let face = 0; face < 6; face++)
        renderer.readRenderTargetPixels(cube, 0, 0, side, side, all.subarray(face * size, (face + 1) * size), face);
      const bytes = new Uint8Array(all.buffer);
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(text);
    }, SKY_FACE);
    await page.close();
    const bytes = Buffer.from(base64, 'base64');
    const texels = SKY_FACE * SKY_FACE * 6;
    const light = new Float32Array(texels * 3);
    for (let i = 0; i < texels; i++)
      for (let c = 0; c < 3; c++) light[i * 3 + c] = THREE.DataUtils.fromHalfFloat(bytes.readUInt16LE((i * 4 + c) * 2));
    const top = +light.reduce((a, b) => Math.max(a, b), 0).toFixed(3);
    const pixels = Buffer.alloc(light.length);
    light.forEach((v, i) => (pixels[i] = Math.round(255 * keepLight(v, top))));
    const picture = sharp(pixels, { raw: { width: SKY_FACE, height: SKY_FACE * 6, channels: 3 } });
    write(`sky-${name}.webp`, await picture.webp({ quality: 92, smartSubsample: true, effort: 6 }).toBuffer());
    index[name] = { ...skyMadeFrom(name), top };
  };
  await withPage(async (chromium, url) => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist'] });
    await Promise.all(Object.keys(TIMES).map((name) => one(browser, url, name)));
    await browser.close();
  });
  const sorted = Object.fromEntries(Object.keys(TIMES).map((name) => [name, index[name]]));
  write('skies.json', JSON.stringify(sorted, null, 2) + '\n');
}

/** Every program one load of `preset` links, as { lines, texts, programs } (shadersFirst.js). */
async function recordPreset(chromium, url, preset) {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const texts = new WeakMap();
    const made = new WeakMap();
    const programs = (window.__programs = []);
    const before = (name, look) => {
      const own = gl[name];
      gl[name] = function (...args) {
        look.apply(this, args);
        return own.apply(this, args);
      };
    };
    before('shaderSource', (shader, text) => texts.set(shader, text));
    before('attachShader', function (program, shader) {
      if (!made.has(program)) made.set(program, { places: [] });
      const type = this.getShaderParameter(shader, this.SHADER_TYPE);
      made.get(program)[type === this.VERTEX_SHADER ? 'vertex' : 'fragment'] = texts.get(shader);
    });
    before('bindAttribLocation', (program, place, name) => made.get(program)?.places.push([place, name]));
    before('linkProgram', (program) => programs.push(made.get(program)));
    // how many pictures each one draws into at once, at its first draw
    const outputs = new WeakMap(); // frame buffer -> its count
    let target = null;
    let current = null;
    before('bindFramebuffer', function (which, buffer) {
      if (which !== this.READ_FRAMEBUFFER) target = buffer;
    });
    before('drawBuffers', function (buffers) {
      if (target) outputs.set(target, buffers.filter((b) => b !== this.NONE).length);
    });
    before('useProgram', (program) => (current = program));
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'])
      before(name, () => {
        const made_ = made.get(current);
        if (made_) made_.outputs ??= outputs.get(target) ?? 1;
      });
  });
  await setOptions(page, `quality=${preset}&ready=skies`);
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForSelector('#splash.done', { state: 'attached', timeout: 120000 });
  // Then the room's, asked for behind the window view (stage/windowFirst.js), until none is new for a while.
  let programs = [];
  for (let before = -1; before !== programs.length;) {
    before = programs.length;
    await page.waitForTimeout(SETTLED);
    programs = await page.evaluate(() => window.__programs);
  }
  await browser.close();
  const texts = [...new Set(programs.flatMap((p) => [p.vertex, p.fragment]))];
  const number = new Map(texts.map((text, n) => [text, n]));
  // The shaders share most of their lines, so each line is kept once: far smaller than zipping alone.
  const lines = [...new Set(texts.flatMap((text) => text.split('\n')))];
  const lineNumber = new Map(lines.map((line, n) => [line, n]));
  const list = {
    lines,
    texts: texts.map((text) => text.split('\n').map((line) => lineNumber.get(line))),
    programs: programs.map((p) => [number.get(p.vertex), number.get(p.fragment), p.places, p.outputs ?? 1]),
  };
  // the longest fragment shaders first: they take the longest to build
  list.programs.sort((a, b) => texts[b[1]].length - texts[a[1]].length);
  console.log(preset, programs.length, 'programs');
  write(`shaders-${preset}.bin`, zip(JSON.stringify(list)));
}

const wants = (job) => !only || only === job;
if (wants('skies')) await makeSkies();
if (wants('seen')) await makeSeenLists();
await Promise.all([wants('files') && makeFiles(), wants('shaders') && makeShaderLists()]);
