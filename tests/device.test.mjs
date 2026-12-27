import test from 'node:test';
import assert from 'node:assert/strict';
import { presetForCard, presetForTest, TEST_MS } from '../src/lib/three/scene/settings/device.js';
import { createSteady } from '../src/lib/three/scene/stage/steady.js';

test('a card whose name says enough gets its preset, any other is tested', () => {
  const names = {
    'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)': 'lightest',
    'ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'lightest',
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)': 'lightest',
    'Mali-T830': 'lightest',
    'Adreno (TM) 506': 'lightest',
    'ANGLE (AMD, AMD Radeon RX 9070 (0x00007550) Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
    'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002520) Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
    'ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 4070/PCIe/SSE2, OpenGL 4.5.0)': 'high',
    'NVIDIA GeForce GTX 1080/PCIe/SSE2': 'high',
    'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)': null,
    'ANGLE (AMD, AMD Radeon 780M Graphics (0x000015BF) Direct3D11 vs_5_0 ps_5_0, D3D11)': null,
    'ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)': null,
    'ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)': null,
    'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)': null,
    'Apple GPU': null,
    'Adreno (TM) 740': null,
    'Mali-G78': null,
    'NVIDIA GeForce GTX 980, or similar': null,
    '': null,
  };
  for (const [name, preset] of Object.entries(names)) assert.equal(presetForCard(name), preset, name);
});

test('the slower the test, the lighter the preset', () => {
  const picks = [1, 5, 10, 40].map((slower) => presetForTest(TEST_MS * slower));
  assert.deepEqual(picks, ['high', 'medium', 'low', 'lightest']);
});

test("a phone starts on the phone's Medium without a test, unless its card is known to be weak", () => {
  for (const name of ['Apple GPU', 'Adreno (TM) 740', 'Mali-G78', ''])
    assert.equal(presetForCard(name, true), 'phone', name);
  assert.equal(presetForCard('Mali-T830', true), 'lightest');
});

/** Offers `count` frames `ms(i)` apart; returns those drawn. */
function run(steady, count, ms, from = 0) {
  const drawn = [];
  let now = from;
  for (let i = 0; i < count; i++) {
    now += ms(i);
    if (steady.draws(now)) drawn.push(now);
  }
  return drawn;
}
const make = (onDips = () => {}, watching = () => true, limit = 60) => createSteady({ limit, watching, onDips });

/** The screen's frames between two drawn ones, once its rate is known: more than one number is an uneven pace. */
function every(limit, hz, clock) {
  const steady = make(undefined, undefined, limit);
  let i = 0;
  let last = 0;
  const gaps = new Set();
  for (; i < 6000; i++) {
    if (!steady.draws(clock((i * 1000) / hz, i))) continue;
    if (i > 100) gaps.add(i - last);
    last = i;
  }
  assert.equal(steady.held, limit === 30, `${hz} Hz`);
  return [...gaps];
}

test('the limit: an even count of the screen frames, nearest 60 on a computer and 30 on a phone or tablet', () => {
  const clocks = { exact: (t) => t, whole: Math.round, uneven: (t, i) => t + (((i * 7) % 5) - 2) * 0.15 };
  const expected = {
    30: [1, 1],
    60: [1, 2],
    75: [1, 3],
    90: [1, 3],
    100: [2, 3],
    120: [2, 4],
    144: [2, 5],
    165: [3, 5],
    240: [4, 8],
  };
  for (const [hz, [computer, phone]] of Object.entries(expected)) {
    for (const [name, clock] of Object.entries(clocks)) {
      if (hz !== '30') assert.deepEqual(every(60, +hz, clock), [computer], `computer ${hz} Hz, ${name}`);
      assert.deepEqual(every(30, +hz, clock), [phone], `phone ${hz} Hz, ${name}`);
    }
  }
});

test('the limit holds when some frames are slow and others quick', () => {
  for (const hz of [60, 120]) {
    for (const work of [(n) => (n % 90 < 60 ? 22 : 10), (n) => (n % 7 ? 28 : 12), (n) => (n < 200 ? 45 : 9)]) {
      const steady = make(undefined, undefined, 30);
      const drawn = [];
      // The browser offers the next frame at the first refresh after the drawn one's work is through.
      for (let i = 0; i < 6000;) {
        const now = (i * 1000) / hz;
        const draws = steady.draws(now);
        if (draws) drawn.push(now);
        i += draws ? Math.max(1, Math.ceil((work(drawn.length) * hz) / 1000)) : 1;
      }
      const quickest = Math.min(...drawn.slice(1).map((t, i) => t - drawn[i]));
      assert.ok(quickest > 33, `${hz} Hz: ${quickest}`);
    }
  }
});

test('a phone stays at 30 however long it keeps up', () => {
  const steady = make(undefined, undefined, 30);
  assert.equal(run(steady, 60000, () => 16.67).length, 30000);
  assert.equal(steady.held, true);
});

test('one that cannot is held at an even 30 or a little over', () => {
  for (const ms of [6.94, 8.33, 13.33, 16.67]) {
    const steady = make();
    run(steady, 400, (i) => (i % 2 ? 33.3 : 16.7));
    assert.equal(steady.held, true);
    const drawn = run(steady, 1000, () => ms, 12000).slice(10); // the first few: the screen's new rate is learnt
    const gaps = new Set(drawn.slice(1).map((t, i) => Math.round(t - drawn[i])));
    assert.ok(gaps.size <= 2 && Math.max(...gaps) <= 35 && Math.min(...gaps) >= 26, `${ms}: ${[...gaps]}`);
  }
});

test('held, it tries every frame again after a while', () => {
  const steady = make();
  run(steady, 400, () => 33.3);
  assert.equal(steady.held, true);
  run(steady, 1200, () => 33.3, 14000);
  assert.equal(steady.held, true); // tried, still slow
  run(steady, 12000, () => 16.7, 60000);
  assert.equal(steady.held, false);
});

test('one slow moment does not hold it, and loading does not count', () => {
  const steady = make();
  run(steady, 900, (i) => (i < 90 ? 40 : 16.7));
  assert.equal(steady.held, false);
  const loading = make(undefined, () => false);
  run(loading, 900, () => 80);
  assert.equal(loading.held, false);
});

test('dips are told once, when more than the slowest hundredth is under 30', () => {
  let told = 0;
  run(
    make(() => told++),
    3000,
    (i) => (i % 200 ? 16.7 : 60),
  );
  assert.equal(told, 0);
  run(
    make(() => told++),
    3000,
    (i) => (i % 40 ? 16.7 : 60),
  );
  assert.equal(told, 1);
});
