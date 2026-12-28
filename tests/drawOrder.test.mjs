import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { isCutOut, solidFirst } from '../src/lib/three/scene/stage/drawOrder.js';

const leaf = new THREE.ShaderMaterial({ fragmentShader: 'void main() { if (gl_FragCoord.x < 1.0) discard; }' });
const wall = new THREE.MeshBasicMaterial();

test('a cut-out is told by its shader or its alpha test', () => {
  assert.deepEqual([leaf, wall, new THREE.MeshBasicMaterial({ alphaTest: 0.5 })].map(isCutOut), [true, false, true]);
});

test('solid things are drawn before cut-outs, within the order they were given', () => {
  const item = (name, material, renderOrder = 0, z = 0) => ({
    name,
    material,
    renderOrder,
    z,
    groupOrder: 0,
    materialVariant: 0,
    id: 0,
  });
  const drawn = [
    item('leaf', leaf),
    item('far wall', wall, 0, 9),
    item('wall', wall, 0, 2),
    item('first leaf', leaf, -1),
    item('last wall', wall, 1),
  ].sort(solidFirst);
  assert.deepEqual(
    drawn.map((d) => d.name),
    ['first leaf', 'wall', 'far wall', 'leaf', 'last wall'],
  );
});
