import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWindClock } from '../src/lib/three/scene/wind/clock.js';

function strongestPush(sine, strength, more = {}) {
  const river = { uWind: { value: new THREE.Vector2(1, 0) }, uWindStrength: { value: 0.5 } };
  const clock = createWindClock({
    river,
    setRiver: (s) => (river.uWindStrength.value = s),
    on: true,
    control: { sine, strength: 0.5, lean: 1, pickup: 0.5, curtains: 1, ...more },
  });
  clock.setControl({ sine, strength });
  let most = 0;
  for (let t = 0; t < 60; t += 1 / 30) {
    clock.update(t);
    if (t > 20) most = Math.max(most, clock.strengthAt(0, 0));
  }
  clock.dispose();
  return most;
}

test('the wind strength sets how hard the sine breeze pushes', () => {
  const [calm, middle, strong] = [0.2, 0.5, 0.85].map((s) => strongestPush(true, s));
  assert.ok(Math.abs(middle - 1) < 0.01); // as the sine was before
  assert.ok(calm < 0.6 && strong > 1.5);
});

test('the steady wind holds the strength it is given', () => {
  for (const s of [0.2, 0.85]) assert.ok(Math.abs(strongestPush(false, s) - s) < 0.01);
});

/** The sine's strength at one place over 60 s, at 30 frames a second, with a change of control half way. */
function record(first, then) {
  const river = { uWind: { value: new THREE.Vector2(1, 0) }, uWindStrength: { value: 0.5 } };
  const setRiver = (s) => (river.uWindStrength.value = s);
  const control = { sine: true, strength: 0.5, pickup: 0.5, ...first };
  const clock = createWindClock({ river, setRiver, on: true, control });
  const seen = [];
  for (let i = 0; i < 1800; i++) {
    if (i === 900 && then) clock.setControl({ sine: true, ...then });
    clock.update(i / 30);
    seen.push(clock.strengthAt(0, 0));
  }
  clock.dispose();
  return seen;
}
/** How many pushes: how often it rises past the middle. */
const pushes = (seen) => {
  const middle = (Math.min(...seen) + Math.max(...seen)) / 2;
  return seen.filter((v, i) => i && v >= middle && seen[i - 1] < middle).length;
};

test('the sine pushes as often, and rests as much, as the time of day asks', () => {
  const calm = record({ period: 9, lull: 0.05, vary: 0, varyGap: 0 });
  const gusty = record({ period: 4, lull: 0.3, vary: 0, varyGap: 0 });
  assert.ok(Math.abs(pushes(calm) - 60 / 9) <= 1);
  assert.ok(Math.abs(pushes(gusty) - 60 / 4) <= 1);
  assert.ok(Math.abs(Math.min(...calm) - 0.05) < 0.01 && Math.abs(Math.min(...gusty) - 0.3) < 0.01);
});

test('changing the time of day never makes the wind jump', () => {
  const seen = record(
    { period: 9, lull: 0.05, strength: 0.2, pickup: 0 },
    { period: 4, lull: 0.3, strength: 0.85, pickup: 0.85 },
  );
  const steps = seen.slice(1).map((v, i) => Math.abs(v - seen[i]));
  const usual = Math.max(...steps.slice(1200)); // the new pushes themselves
  assert.ok(Math.max(...steps.slice(890, 1000)) <= usual * 1.2);
});

test('the pushes differ as much as asked, and the strongest is still a full one', () => {
  const peaks = (vary) => {
    const seen = record({ period: 6, lull: 0, vary });
    return seen.filter((v, i) => i && i < seen.length - 1 && v > 0.2 && v > seen[i - 1] && v > seen[i + 1]);
  };
  const same = peaks(0);
  const varied = peaks(1);
  assert.ok(Math.max(...same) - Math.min(...same) < 0.03);
  assert.ok(Math.max(...varied) - Math.min(...varied) > 0.5);
  assert.ok(Math.max(...varied) > 0.97 && Math.max(...varied) <= 1.0001);
});

test("the opening's push rises out of a calm and dies back into it at any time of day, then the breeze blends in", () => {
  for (const day of [
    { period: 12, lull: 0.05, pickup: 0.8 },
    { period: 3.5, lull: 0.3, pickup: 0.85 },
  ]) {
    const river = { uWind: { value: new THREE.Vector2(1, 0) }, uWindStrength: { value: 0.5 } };
    const control = { sine: true, strength: 0.5, vary: 0.8, varyGap: 0.8, ...day };
    const clock = createWindClock({ river, setRiver: () => {}, on: true, control });
    clock.gust();
    const seen = [];
    for (let i = 0; i < 2400; i++) {
      if (i === 165) clock.breeze();
      if (i === 60) clock.setControl({ sine: true, lull: day.lull }); // a change meanwhile waits
      clock.update(i / 30);
      seen.push(clock.strengthAt(0, 0));
    }
    clock.dispose();
    const top = seen.indexOf(Math.max(...seen.slice(0, 165)));
    assert.ok(seen[0] < 0.01 && Math.abs(top / 30 - 1.5) < 0.1 && seen[top] > 0.98);
    for (let i = 1; i < 165; i++) assert.ok(i <= top ? seen[i] >= seen[i - 1] - 1e-6 : seen[i] <= seen[i - 1] + 1e-6);
    assert.ok(Math.max(...seen.slice(140, 166)) < 0.01);
    const steps = seen.slice(1).map((v, i) => Math.abs(v - seen[i]));
    assert.ok(Math.max(...steps.slice(160, 230)) <= Math.max(...steps.slice(400)) * 1.2);
    assert.ok(Math.max(...seen.slice(300)) > 0.9); // the day's own pushes again, over a whole round
  }
});

test('there is no wind until the opening lets it blow, then it comes in without a jump', () => {
  for (const sine of [true, false]) {
    const river = { uWind: { value: new THREE.Vector2(1, 0) }, uWindStrength: { value: 0.5 }, run: { value: 1 } };
    const control = { sine, strength: 0.85, period: 3.5, lull: 0.3, pickup: 0.85 };
    const clock = createWindClock({ river, setRiver: () => {}, on: true, control });
    const places = [-60, -9, 0, 30, 150]; // m downwind
    clock.update(3);
    clock.gust();
    for (let i = 0; i < 90; i++) clock.update(3); // the time stands still while the view fades in
    assert.ok(places.every((x) => clock.strengthAt(x, 0) === 0));
    assert.ok(clock.shared.windOn.value === 0 && river.run.value === 0);
    let was = places.map(() => 0);
    for (let i = 1; i < 165; i++) {
      clock.update(3 + i / 30);
      const now = places.map((x) => clock.strengthAt(x, 0));
      assert.ok(now.every((v, k) => Math.abs(v - was[k]) < 0.1));
      was = now;
    }
    assert.ok(clock.shared.windOn.value === 1 && river.run.value === 1);
    clock.dispose();
  }
});

test('a quick push rests until the next', () => {
  const seen = record({ period: 9, lull: 0, pickup: 0.8, varyGap: 0 });
  const resting = seen.filter((v) => v < 0.02).length / seen.length;
  assert.ok(resting > 0.6);
});

test('the waits between pushes differ as much as asked', () => {
  const waits = (varyGap) => {
    const seen = record({ period: 4, lull: 0, pickup: 0.85, vary: 0, varyGap });
    const starts = seen.map((v, i) => (i && v >= 0.5 && seen[i - 1] < 0.5 ? i / 30 : 0)).filter(Boolean);
    return starts.slice(1).map((s, i) => s - starts[i]);
  };
  const [even, uneven] = [waits(0), waits(1)];
  assert.ok(Math.max(...even) - Math.min(...even) < 0.2);
  assert.ok(Math.min(...uneven) < 2.2 && Math.max(...uneven) > 7);
});
