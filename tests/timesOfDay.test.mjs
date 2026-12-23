import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pickTime,
  timeChanged,
  BRIGHTNESS,
  TIMES,
  atTime,
  changedLight,
  mergeLook,
  normaliseLook,
  percentOf,
  stopsOf,
  timeNear,
  upgradeLook,
  withSetting,
} from '../src/lib/three/scene/settings/look.js';

test('each time of day keeps its own light', () => {
  let look = normaliseLook();
  assert.equal(look.hour, TIMES.noon.hour);
  const noon = look.brightness;
  assert.equal(noon, TIMES.noon.light.brightness);
  look = withSetting(atTime(look, 'morning'), 'brightness', -1);
  assert.equal(look.brightness, -1);
  assert.equal(atTime(look, 'noon').brightness, noon);
  assert.equal(atTime(atTime(look, 'late'), 'morning').brightness, -1);
});

test('the wind and switches stay the same all day', () => {
  const look = withSetting(atTime(normaliseLook(), 'morning'), 'lean', 3);
  assert.equal(atTime(look, 'late').lean, 3);
});

test('a look saved with any hour opens at the nearest time', () => {
  assert.equal(normaliseLook({ hour: 9.25 }).hour, TIMES.lateMorning.hour);
  assert.equal(timeNear(14.75), 'afternoon');
});

test('a look from before the times keeps its sliders at every time', () => {
  const look = normaliseLook({ hour: 12, bloom: 0.2 });
  for (const name of Object.keys(TIMES)) assert.equal(look.times[name].bloom, 0.2);
});

test('a saved look comes back the same, and bad values are put right', () => {
  const look = withSetting(atTime(normaliseLook(), 'late'), 'clouds', 0.3);
  assert.deepEqual(normaliseLook(JSON.parse(JSON.stringify({ ...look }))), look);
  assert.equal(normaliseLook({ times: { late: { brightness: 9 } } }).times.late.brightness, BRIGHTNESS.max);
});

test('an import changes only the times it names; an old file changes them all', () => {
  const look = normaliseLook();
  const one = mergeLook(look, { times: { late: { rays: 0.1 } } });
  assert.equal(one.times.late.rays, 0.1);
  assert.equal(one.times.noon.rays, look.times.noon.rays);
  const all = mergeLook(look, { rays: 0.9 });
  assert.equal(all.rays, 0.9);
  assert.equal(all.times.morning.rays, 0.9);
});

test('the slider stops at 8, 10, 12, 2:30 and 5, in order', () => {
  assert.deepEqual(
    Object.values(TIMES).map((t) => t.hour),
    [8, 10, 12, 14.5, 17],
  );
});

test('from morning to late afternoon: more cloud, more wind, and less bright after noon', () => {
  const { times } = normaliseLook();
  const [morning, lateMorning, noon, afternoon, late] = Object.keys(TIMES).map((name) => times[name]);
  assert.ok(morning.windStrength < noon.windStrength && lateMorning.windStrength < noon.windStrength);
  assert.ok(noon.windStrength < afternoon.windStrength && afternoon.windStrength < late.windStrength);
  for (const l of [morning, lateMorning, noon]) {
    assert.ok(l.clouds < afternoon.clouds && l.brightness > afternoon.brightness);
  }
  assert.ok(afternoon.clouds < late.clouds && afternoon.brightness > late.brightness);
});

test('an older save takes the designed light but keeps what was changed', () => {
  const old = normaliseLook(
    upgradeLook({ v: 2, hour: 17, times: { late: { brightness: 0, clouds: 0.6, windStrength: 0.5, rays: 0.2 } } }),
  );
  assert.equal(old.hour, 17);
  assert.equal(old.rays, 0.2);
  assert.equal(old.clouds, TIMES.late.light.clouds);
});

test('one wind from before the times does not hide how it changes over the day', () => {
  const winds = (saved) => Object.values(normaliseLook(upgradeLook(saved)).times).map((t) => t.windStrength);
  const designed = Object.values(TIMES).map((t) => t.light.windStrength);
  assert.deepEqual(winds({ v: 2, windStrength: 0.8 }), designed);
  const copied = { morning: {}, lateMorning: {}, noon: {}, late: {} };
  for (const l of Object.values(copied)) l.windStrength = 0.7; // the afternoon is designed with 0.7: not saved
  assert.deepEqual(winds({ v: 3, times: { ...copied, afternoon: {} } }), designed);
  const own = upgradeLook({ v: 3, hour: 17, times: { late: { windStrength: 0.5 } } });
  assert.equal(normaliseLook(own).windStrength, 0.5); // changed for one time: kept
});

test('only changed light is saved', () => {
  const look = withSetting(normaliseLook(), 'bloom', 0.1);
  const saved = changedLight(look.times);
  assert.deepEqual(saved.noon, { bloom: 0.1 });
  assert.deepEqual(saved.late, {});
  assert.deepEqual(normaliseLook({ hour: look.hour, times: saved }), look);
});

test('brightness is 0 to 100% in the panel, and 5 pm is 20%', () => {
  for (let p = 0; p <= 100; p++) assert.equal(percentOf(stopsOf(p)), p);
  assert.equal(stopsOf(75), 0); // the exposure as set
  assert.deepEqual(
    Object.values(TIMES).map((t) => percentOf(t.light.brightness)),
    [75, 80, 90, 50, 20],
  );
});

test('the sine breeze is on, also for older saves, until it is turned off', () => {
  assert.equal(normaliseLook().sine, true);
  assert.equal(normaliseLook(upgradeLook({ v: 4, sine: false, times: {} })).sine, true);
  assert.equal(normaliseLook(upgradeLook({ v: 5, sine: false, times: {} })).sine, false);
});

test('a brightness saved on the old slider does not turn a time to 0%, and the other sliders stay', () => {
  for (const v of [2, 3, 4, 5]) {
    const look = normaliseLook(upgradeLook({ v, hour: 12, times: { noon: { brightness: -1.5, rays: 0.2 } } }));
    assert.equal(percentOf(look.brightness), 90);
    assert.equal(look.rays, 0.2);
  }
  const now = { v: 6, hour: 12, times: { noon: { brightness: -1 } } };
  assert.equal(normaliseLook(upgradeLook(now)).brightness, -1); // moved since: kept
});

test('picking a time always gives its preset, over sliders moved before', () => {
  for (const [name, { light, hour }] of Object.entries(TIMES)) {
    let look = pickTime(normaliseLook(), name);
    assert.equal(timeChanged(look), false);
    for (const key of Object.keys(light)) look = withSetting(look, key, key === 'pushEvery' ? 20 : 0);
    assert.equal(timeChanged(look), true);
    for (const back of [pickTime(look, name), pickTime(pickTime(look, 'noon'), name)]) {
      assert.equal(back.hour, hour);
      assert.equal(timeChanged(back), false);
      for (const [key, value] of Object.entries(light)) assert.equal(back[key], value);
    }
  }
});
