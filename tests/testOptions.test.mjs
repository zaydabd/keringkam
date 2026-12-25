import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, globSync } from 'node:fs';
import { testOptions } from '../src/lib/utils/testOptions.js';

test('only a script can set options, never the address', (t) => {
  t.after(() => delete globalThis.window);
  globalThis.window = { location: { search: '?quality=low&debug=1&hour=17' } };
  assert.equal([...testOptions()].length, 0);
  globalThis.window.__test = 'quality=low&hour=17';
  assert.equal(testOptions().get('quality'), 'low');
});

test("no source file reads the address's options", () => {
  const readers = globSync('src/**/*.{js,svelte}').filter((f) =>
    /location\.search|searchParams/.test(readFileSync(f, 'utf8')),
  );
  assert.deepEqual(readers, []);
});
