import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Ellipsoid, Geodetic, radians } from '@takram/three-geospatial';
import { createTakramWeather } from '../src/lib/three/scene/post/takramWeather.js';

const N = 512;
const LAYERS = [750, 1000].map((altitude, i) => ({
  altitude,
  height: [650, 1200][i],
  coverageFilterWidth: 0.6,
  densityScale: 0.2,
}));

/** The weather over the house with an all-cloud map, the sun `up` and to the east-south-east. */
async function weather(up = 0.4, create = createTakramWeather) {
  globalThis.Image = class {
    width = N;
    set src(_) {
      queueMicrotask(() => this.onload());
    }
  };
  const pixels = { data: new Uint8ClampedArray(N * N * 4).fill(230) };
  globalThis.document = {
    createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => pixels }) }),
  };
  const site = new Geodetic(radians(110.344), radians(1.558), 5).toECEF();
  const frame = Ellipsoid.WGS84.getEastNorthUpFrame(site, new THREE.Matrix4());
  const toSun = new THREE.Vector3(0.8, up, 0.5).normalize();
  const w = create(frame, toSun, LAYERS);
  await w.ready;
  return w;
}

test('the sky by the sun stays clear while the clouds drift', async () => {
  const w = await weather();
  assert.ok(w.coverAt(0.4) < 0.02, 'clear at the start');
  w.slide(3000, 0);
  assert.ok(w.coverAt(0.4) > 0.5, 'the clouds have moved, the strip not yet');
  for (const metres of [3000, 40000, 250000]) {
    w.slide(metres, 0);
    w.update();
    assert.ok(w.coverAt(0.4) < 0.02, `clear after ${metres} m`);
  }
});

test('a strip drawn again leaves no trace of the last', async () => {
  const w = await weather();
  const first = w.texture.image.data.slice();
  w.slide(5000, 0);
  w.update();
  assert.notDeepEqual(w.texture.image.data, first);
  w.slide(0, 0);
  w.update();
  assert.deepEqual(w.texture.image.data, first);
});
