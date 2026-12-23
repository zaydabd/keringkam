import test from 'node:test';
import assert from 'node:assert/strict';
import { normaliseEffects } from '../src/lib/three/scene/settings/effects.js';
import { BRIGHTNESS, normaliseLook } from '../src/lib/three/scene/settings/look.js';
import { presetSettings } from '../src/lib/three/scene/settings/quality.js';
import { applySettings, settingsFromFile, SETTINGS_FILE } from '../src/lib/three/scene/settings/profile.js';

function importProfile(t, data, { currentLook, liveDebug = true, graphicsReload = false } = {}) {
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
      quality: presetSettings('high'),
      effects: normaliseEffects(),
    },
  );
  applySettings(change, {
    liveDebug,
    scene: {
      setLook(look) {
        calls.push(['look', look.brightness]);
      },
      setEffects(effects) {
        calls.push(['effects', effects.flood.waves]);
      },
      setQuality(quality) {
        calls.push(['graphics', quality.reflectTrees]);
        return { reload: graphicsReload };
      },
    },
    reload(options) {
      assert.ok(stored.has('keringkam.look'));
      assert.ok(stored.has('keringkam.graphics'));
      calls.push(['reload', options]);
    },
  });
  return { calls, stored };
}

test('a mixed import applies both Look and live Graphics settings in Debug', (t) => {
  const { calls, stored } = importProfile(t, {
    look: { brightness: 3 },
    graphics: { reflectTrees: 47 },
  });
  assert.deepEqual(calls, [
    ['graphics', 45],
    ['look', BRIGHTNESS.max],
  ]);
  assert.equal(stored.get('keringkam.look').times.noon.brightness, BRIGHTNESS.max);
  assert.equal(stored.get('keringkam.graphics').reflectTrees, 45);
});

test('imported Effects are saved and show at once, without Debug too', (t) => {
  const { calls, stored } = importProfile(t, { effects: { flood: { waves: 2 } } }, { liveDebug: false });
  assert.deepEqual(calls, [['effects', 2]]);
  assert.deepEqual(stored.get('keringkam.effects').flood, { waves: 2 });
});

test('a mixed import that changes colour mix reloads once and drops both URL overrides', (t) => {
  const { calls, stored } = importProfile(
    t,
    {
      look: { mix: true },
      graphics: { reflectTrees: 45 },
    },
    { currentLook: { mix: false } },
  );
  assert.deepEqual(calls, [['reload', { mix: null, quality: null }]]);
  assert.equal(stored.get('keringkam.look').mix, true);
});

test('without Debug a mixed import saves both sections and reloads once', (t) => {
  const { calls } = importProfile(
    t,
    {
      look: { brightness: 1 },
      graphics: { reflectTrees: 45 },
    },
    { liveDebug: false },
  );
  assert.deepEqual(calls, [['reload', { quality: null }]]);
});

test('a Graphics change that needs a scene rebuild reloads without applying Look live', (t) => {
  const { calls } = importProfile(
    t,
    {
      look: { brightness: 1 },
      graphics: { textures: 'low' },
    },
    { graphicsReload: true },
  );
  assert.deepEqual(calls, [
    ['graphics', 100],
    ['reload', { quality: null }],
  ]);
});
