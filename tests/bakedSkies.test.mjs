// The ready-made skies (src/assets/readymade/sky-*.webp): after a change to a time of day, the clouds or
// the painted sky, run `npm run ready-made`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';
import { SKY_FACE, keepLight, skyAt, skyMadeFrom } from '../src/lib/three/scene/post/bakedSkies.js';
import { TIMES } from '../src/lib/three/scene/settings/look.js';
import { sunAt } from '../src/lib/three/scene/settings/timeOfDay.js';

const file = (name) => new URL(`../src/assets/readymade/${name}`, import.meta.url);
const skies = JSON.parse(fs.readFileSync(file('skies.json'), 'utf8'));

test('every time of day has its sky, painted from that sun and cloud cover', async () => {
  assert.deepEqual(Object.keys(skies), Object.keys(TIMES));
  for (const [name, { top, ...from }] of Object.entries(skies)) {
    assert.deepEqual(from, skyMadeFrom(name), `${name}: out of date: run \`npm run ready-made\``);
    assert.ok(top > 1);
    const { width, height } = await sharp(fs.readFileSync(file(`sky-${name}.webp`))).metadata();
    assert.deepEqual([width, height], [SKY_FACE, SKY_FACE * 6]);
  }
});

test('a sky is used only for its own hour and cloud cover', () => {
  for (const [name, { hour, light }] of Object.entries(TIMES)) {
    assert.equal(skyAt(sunAt(hour), light.clouds), name);
    assert.equal(skyAt(sunAt(hour), light.clouds + 0.05), null);
    assert.equal(skyAt(sunAt(hour + 0.5), light.clouds), null);
  }
});

test('light is kept from black to the brightest, the dark parts finest', () => {
  assert.equal(keepLight(0, 8), 0);
  assert.equal(keepLight(8, 8), 1);
  assert.ok(keepLight(1, 8) > 0.4);
});
