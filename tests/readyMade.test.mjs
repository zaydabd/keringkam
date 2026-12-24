// The ready-made files (src/assets/readymade/) hold what the code would work out. After a change to
// the grass, the bank's ground or the pot plant's paint, run `npm run ready-made`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';
import { dropReady, pack, putReady, takeReady, unpack } from '../src/lib/three/readyMade.js';
import { keepShaderTime, shaderWay } from '../src/lib/three/shaderVisits.js';
import * as THREE from 'three';
import { byMaterial, opensAtWindow } from '../src/lib/three/scene/stage/windowFirst.js';
import { drape } from '../src/lib/three/scene/house/drape.js';
import { PLAN } from '../src/lib/three/scene/world/plan.js';
import { buildFarBank } from '../src/lib/three/scene/riverside/banks.js';
import { SlotWriter } from '../src/lib/three/scene/riverside/contract.js';
import { placeFarFur, READY_GRASS } from '../src/lib/three/scene/riverside/fur.js';
import { FAR_GRASS_GROUND } from '../src/lib/three/scene/riverside/grass.js';
import { startShaders } from '../src/lib/three/scene/stage/shadersFirst.js';
import { paintPixels } from '../src/lib/three/vegetation/plants/pottedKit.js';
import { READY_PAINT } from '../src/lib/three/vegetation/plants/schismatoglottis.js';

const RERUN = 'out of date: run `npm run ready-made`';
const file = (name) => fs.readFileSync(new URL(`../src/assets/readymade/${name}`, import.meta.url));
const unzipped = (name) => {
  const bytes = gunzipSync(file(name));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
};

test('a file of numbers reads back as it was written', () => {
  const value = { a: Float32Array.of(1.5, -2), b: { c: Float32Array.of(3), name: 'é', list: [1, null] } };
  assert.deepEqual(unpack(pack(value).buffer), value);
});

test('contents are given out once', () => {
  putReady('x', 1);
  assert.equal(takeReady('x'), 1);
  assert.equal(takeReady('x'), null);
  putReady('x', 1);
  dropReady();
  assert.equal(takeReady('x'), null);
});

test('the grass file is the grass the code places', () => {
  const made = placeFarFur(buildFarBank(new SlotWriter(), { seed: READY_GRASS.seed, paint: FAR_GRASS_GROUND }));
  const kept = unpack(unzipped('grass.bin'));
  assert.deepEqual(kept.stats, made.stats, RERUN);
  for (const part of ['view', 'mirror']) {
    assert.deepEqual(Object.keys(kept[part]), Object.keys(made[part]), RERUN);
    for (const [name, numbers] of Object.entries(made[part])) {
      assert.equal(kept[part][name].length, numbers.length, RERUN);
      // another computer's Math may round the last digit another way
      const off = numbers.findIndex((v, i) => Math.abs(v - kept[part][name][i]) > 1e-4);
      assert.equal(off, -1, `${part} ${name}: ${RERUN}`);
    }
  }
});

test('the fabrics file is how the code settles them', () => {
  const kept = unpack(unzipped('fabrics.bin'));
  assert.equal(kept.length, PLAN.fabrics.length, RERUN);
  PLAN.fabrics.forEach((place, k) => {
    const made = drape(place);
    for (const key of ['name', 'cols', 'rows', 'out']) assert.equal(kept[k][key], made[key], RERUN);
    assert.ok(kept[k].position instanceof Float32Array);
    const off = made.position.findIndex((v, i) => Math.abs(v - kept[k].position[i]) > 0.002);
    assert.equal(off, -1, `${place.name}: ${RERUN}`);
  });
});

for (const { name, size, paint } of Object.values(READY_PAINT))
  test(`${name}.png is what the code paints`, async () => {
    const pixels = new Uint8ClampedArray(size[0] * size[1] * 4);
    paintPixels(...size, paint, pixels);
    const kept = await sharp(file(`${name}.png`))
      .ensureAlpha()
      .raw()
      .toBuffer();
    assert.equal(kept.length, pixels.length, RERUN);
    // a hash of a sine may differ in its last digit on another computer, and with it a few pixels
    const off = pixels.reduce((n, v, i) => n + (Math.abs(v - kept[i]) > 2 ? 1 : 0), 0);
    assert.ok(off < pixels.length / 1000, `${off} bytes differ: ${RERUN}`);
  });

test('three gets the started program for a listed shader, and its own for any other', () => {
  const calls = [];
  const gl = new Proxy(
    { VERTEX_SHADER: 1, FRAGMENT_SHADER: 2 },
    {
      get: (own, name) =>
        own[name] ??
        ((...args) => {
          calls.push([name, ...args]);
          if (name.startsWith('create')) return { made: calls.length };
          return args[0];
        }),
    },
  );
  const list = {
    lines: ['v', 'f', 'end'],
    texts: [
      [0, 2],
      [1, 2],
    ],
    programs: [[0, 1, [[0, 'position']]]],
  };
  const shaders = startShaders(gl, list);
  const link = (vertex, fragment) => {
    const program = gl.createProgram();
    for (const [type, text] of [
      [1, vertex],
      [2, fragment],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, 'position');
    gl.linkProgram(program);
    return program;
  };
  const listed = link('v\nend', 'f\nend');
  assert.notEqual(gl.useProgram(listed), listed);
  const again = link('v\nend', 'f\nend'); // started once, so the second is three's own
  assert.equal(gl.useProgram(again), again);
  const other = link('v\nend', 'g\nend');
  assert.equal(gl.useProgram(other), other);
  assert.deepEqual(shaders.stats, { started: 1, used: 1, missed: 2 });
});

test('a device times both ways of building its shaders and keeps the faster', () => {
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  try {
    const visits = (first, plain, version = 'v1') =>
      Array.from({ length: 4 }, () => {
        const way = shaderWay('list', version);
        keepShaderTime('list', version, way, way === 'first' ? first : plain);
        return way;
      });
    assert.deepEqual(visits(8000, 4000), ['first', 'plain', 'plain', 'plain']); // a browser that keeps them
    assert.deepEqual(visits(8000, 16000, 'v2'), ['first', 'plain', 'first', 'first']); // one that does not
    kept.set('keringkam.shaders.list', 'not json');
    assert.equal(shaderWay('list', 'v2'), 'first');
    globalThis.localStorage = undefined; // blocked
    assert.deepEqual(visits(8000, 4000), ['first', 'first', 'first', 'first']);
  } finally {
    delete globalThis.localStorage;
  }
});

test('the page opens at the window, except where its address asks for a view or a measurement', () => {
  const opens = (query) => opensAtWindow(new URLSearchParams(query));
  for (const q of ['', 'debug=1', 'quality=low', 'ready=off']) assert.equal(opens(q), true, q);
  for (const q of ['first=all', 'view=seat', 't=10', 'perf', 'debug=nopost', 'eye=0,1,0', 'off=clouds'])
    assert.equal(opens(q), false, q);
});

test('the room is loaded a material at a time', () => {
  const [wood, cloth] = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()];
  const root = new THREE.Group();
  const [a, b, c] = [wood, cloth, wood].map((m) => new THREE.Mesh(undefined, m));
  root.add(a, b, c, new THREE.Group());
  assert.deepEqual(byMaterial([root]), [[a, c], [b]]);
});
