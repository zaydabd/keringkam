import test from 'node:test';
import assert from 'node:assert/strict';
import { RestylePass, STYLES } from '../src/lib/three/scene/post/restyle.js';
import { DEFAULT_THEME, THEMES } from '../src/lib/three/scene/themes/index.js';

test('every restyled theme has its shader, and the older themes have none', () => {
  const used = Object.values(THEMES)
    .map((theme) => theme.style)
    .filter(Boolean);
  assert.deepEqual([...used].sort(), [...STYLES].sort());
  for (const name of [DEFAULT_THEME, 'detailed', 'clay']) assert.equal(THEMES[name].style ?? null, null);
});

test('a restyle pass sizes its dabs in screen pixels, within what the filter can afford', (t) => {
  for (const name of STYLES) {
    const pass = new RestylePass(name);
    t.after(() => pass.dispose());
    pass.setPixelRatio(3);
    pass.setSize(1200, 800);
    const radius = pass.materials.strokes.uniforms.radius.value;
    assert.ok(radius >= 2 && radius <= 8, `${name}: ${radius}`);
    assert.equal(pass.strokes.width, 1200);
  }
});
