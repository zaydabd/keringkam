import test from 'node:test';
import assert from 'node:assert/strict';
import { debugOptions } from '../src/lib/utils/testOptions.js';

test('plain inspection uses the visitor render with either Graphics Debug setting', () => {
  for (const live of ['0', '1']) {
    const params = new URLSearchParams({ live, quality: 'high' });
    assert.deepEqual(debugOptions(params), { inspecting: false, view: null });
    params.set('debug', '1');
    assert.deepEqual(debugOptions(params), { inspecting: true, view: null });
    params.set('debug', '0');
    assert.deepEqual(debugOptions(params), { inspecting: false, view: null });
  }
});

test('only named diagnostic views select a different render', () => {
  for (const view of ['flat', 'nopost', 'ao', 'meter', 'water-foam', 'paint-edge']) {
    assert.deepEqual(debugOptions(new URLSearchParams({ debug: view })), { inspecting: true, view });
  }
  assert.equal(debugOptions(new URLSearchParams('debug=unknown')).view, null);
});
