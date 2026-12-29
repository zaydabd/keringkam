import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAO, NO_SHADE } from '../src/lib/three/scene/post/ao.js';
import { AO } from '../src/lib/three/scene/settings/quality.js';
import { createBloom, NO_GLOW } from '../src/lib/three/scene/post/bloom.js';
import { NO_BEAMS } from '../src/lib/three/scene/post/sunRays.js';
import { createFinish } from '../src/lib/three/scene/post/finish.js';
import { segmentsAt } from '../src/lib/three/scene/shared/roundness.js';
import { INTERIOR_THEME } from '../src/lib/three/scene/themes/index.js';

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

test('the ambient occlusion leaves the picture to the ink, which lays it on', () => {
  const ao = createAO(new THREE.Scene(), new THREE.PerspectiveCamera(), INTERIOR_THEME.light.ao);
  assert.equal(ao.needsSwap, false); // it draws nothing: a swap would hand on an empty picture
  assert.equal(ao.shade.uniforms.aoIntensity.value, 0); // none until it is worked out
  for (const { glsl } of [ao.shade, NO_SHADE]) assert.ok(glsl.includes('vec3 shade(vec2 uv, float away)'));
});

test('set to only while still, the ambient occlusion fades away on the way between shots, and is not worked out there', () => {
  let resting = true;
  const camera = new THREE.PerspectiveCamera();
  const ao = createAO(new THREE.Scene(), camera, INTERIOR_THEME.light.ao, { resting: () => resting });
  const laidOn = () => ao.shade.uniforms.aoIntensity.value;
  const full = INTERIOR_THEME.light.ao.intensity;
  ao.render(null, null, null, AO.fade / 2);
  assert.ok(Math.abs(laidOn() - full / 2) < 1e-9);
  camera.position.x = 1;
  ao.render(null, null, null, AO.fade);
  assert.equal(laidOn(), 0);
  assert.equal(ao.computes, 0);
  resting = false;
  // worked out as soon as the camera stops: with no renderer to do it, that is where it fails
  assert.throws(() => ao.render(null, null, null, AO.fade / 2));
  assert.equal(ao.computes, 1);
  assert.ok(Math.abs(laidOn() - full / 2) < 1e-9);
});
