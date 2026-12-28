import test from 'node:test';
import assert from 'node:assert/strict';
import { createBloom, NO_GLOW } from '../src/lib/three/scene/post/bloom.js';
import { NO_BEAMS } from '../src/lib/three/scene/post/sunRays.js';
import { createFinish } from '../src/lib/three/scene/post/finish.js';
import { segmentsAt } from '../src/lib/three/scene/shared/roundness.js';

test('the glow leaves the picture as it is, and the finish adds it', () => {
  const bloom = createBloom();
  assert.equal(bloom.pass.needsSwap, false); // a swap hands the finish the picture without its paint
  const { uniforms } = createFinish({ beams: NO_BEAMS, glow: bloom.glow });
  assert.equal(uniforms.bloomStrength, bloom.glow.uniforms.bloomStrength);
});

test('the glow slider at 0 skips the pass and adds nothing', () => {
  const bloom = createBloom();
  bloom.glow.uniforms.bloomStrength.value = 0.5; // as the last frame left it
  bloom.setAmount(0);
  assert.equal(bloom.pass.enabled, false);
  assert.equal(bloom.glow.uniforms.bloomStrength.value, 0);
});

test('the finish works with neither beams nor glow', () => {
  const { fragmentShader } = createFinish({ beams: NO_BEAMS, glow: NO_GLOW }).material;
  for (const made of ['vec3 sunBeams(', 'vec3 glow(']) assert.ok(fragmentShader.includes(made));
});

test('full roundness keeps the design, less of it never goes under 5 sides', () => {
  assert.deepEqual([3, 12, 40].map(segmentsAt(1)), [3, 12, 40]);
  assert.deepEqual([7, 12, 40].map(segmentsAt(0.6)), [5, 7, 24]);
});
