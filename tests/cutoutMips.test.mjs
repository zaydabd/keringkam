import test from 'node:test';
import assert from 'node:assert/strict';
import { cutoutMips } from '../src/lib/three/vegetation/cutoutMips.js';

test('a thin leaf keeps its share of every smaller copy, in its own colour', () => {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 48; x < 90; x++) data.set([200, 200, 200, 255], (y * size + x) * 4); // a third of the card
  const levels = cutoutMips(data, size);
  assert.deepEqual(
    levels.map((l) => l.width),
    [128, 64, 32, 16, 8, 4, 2, 1],
  );
  for (const { data: d, width } of levels) {
    let kept = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 128) kept++;
    assert.ok(kept >= Math.ceil((42 / 128) * width * width), `${width}: ${kept}`);
  }
  assert.ok(levels.at(-1).data[0] > 100);
});
