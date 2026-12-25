import test from 'node:test';
import assert from 'node:assert/strict';
import { optionsIn } from '../src/lib/utils/urlOptions.js';

test('an address sets nothing for a visitor', () => {
  assert.equal([...optionsIn('?quality=low&live=1&perf=6&hour=17&debug=1&theme=clay')].length, 0);
});

test('test mode reads the options', () => {
  const options = optionsIn('?test&quality=low&hour=17');
  assert.equal(options.get('quality'), 'low');
  assert.equal(options.get('hour'), '17');
});
