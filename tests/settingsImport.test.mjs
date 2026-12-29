import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIGHTNESS, normaliseLook } from '../src/lib/three/scene/settings/look.js';
import { presetSettings } from '../src/lib/three/scene/settings/quality.js';
import {
  applySettings,
  settingsFile,
  settingsFromFile,
  SETTINGS_FILE,
} from '../src/lib/three/scene/settings/profile.js';

function importProfile(t, data, { currentLook } = {}) {
  const calls = [];
  const stored = new Map();
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      setItem(key, value) {
        stored.set(key, JSON.parse(value));
      },
    },
  });
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
  });

  const change = settingsFromFile(
    { ...SETTINGS_FILE, ...data },
    {
      look: normaliseLook(currentLook),
      quality: presetSettings('veryHigh'),
    },
  );
  applySettings(change, {
    scene: {
      setLook(look) {
        calls.push(['look', look.brightness]);
      },
    },
    reload() {
      assert.ok(stored.has('keringkam.look'));
      if (data.graphics) assert.ok(stored.has('keringkam.graphics'));
      calls.push(['reload']);
    },
  });
  return { calls, stored };
}

test('an import of the look alone shows at once', (t) => {
  const { calls, stored } = importProfile(t, { look: { brightness: 3 } });
  assert.deepEqual(calls, [['look', BRIGHTNESS.max]]);
  assert.equal(stored.get('keringkam.look').times.noon.brightness, BRIGHTNESS.max);
});

test('a mixed import that changes colour mix reloads once', (t) => {
  const { calls, stored } = importProfile(
    t,
    {
      look: { mix: true },
      graphics: { reflectTrees: 45 },
    },
    { currentLook: { mix: false } },
  );
  assert.deepEqual(calls, [['reload']]);
  assert.equal(stored.get('keringkam.look').mix, true);
});

test('a mixed import saves both sections and reloads once', (t) => {
  const { calls, stored } = importProfile(t, { look: { brightness: 1 }, graphics: { reflectTrees: 47 } });
  assert.deepEqual(calls, [['reload']]);
  assert.deepEqual(stored.get('keringkam.graphics'), { version: 2, preset: 'veryHigh', reflectTrees: 45 });
});

test('an exported file brings its preset back, whatever the page was on', () => {
  const quality = { ...presetSettings('low'), grassDensity: 80 };
  const file = JSON.parse(JSON.stringify(settingsFile({ look: normaliseLook(), quality, showFps: true })));
  assert.deepEqual(file.graphics, { version: 2, preset: 'low', grassDensity: 80 });
  const current = { look: normaliseLook(), quality: { ...presetSettings('veryHigh'), reflectGrass: 20 } };
  assert.deepEqual(settingsFromFile(file, current).quality, quality);
  // One from before 2026-12-29 names today's High Medium.
  const older = { ...SETTINGS_FILE, graphics: { preset: 'medium', grassDensity: 80 } };
  assert.deepEqual(settingsFromFile(older, current).quality, { ...presetSettings('high'), grassDensity: 80 });
  // One from before the names: every value, no name.
  const { preset, ...values } = presetSettings('medium');
  assert.equal(settingsFromFile({ ...SETTINGS_FILE, graphics: values }, current).quality.preset, preset);
});
