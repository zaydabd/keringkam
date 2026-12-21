import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { noSunShadowsBehind, shadeWalls } from '../src/lib/three/scene/house/surfaces.js';
import { PLAN } from '../src/lib/three/scene/world/plan.js';

// The vines hang outside the back wall; their shadows must not show on the inside of the boards.
test('the walls drop the sun shadows on the side turned from the sun, and keep their painted shading', (t) => {
  const wall = new THREE.MeshToonMaterial();
  t.after(() => wall.dispose());
  shadeWalls(wall, PLAN.room.top);
  noSunShadowsBehind(wall);
  const shader = {
    vertexShader: THREE.ShaderLib.toon.vertexShader,
    fragmentShader: THREE.ShaderLib.toon.fragmentShader,
  };
  wall.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /vWallFace/); // shadeWalls still applied
  assert.doesNotMatch(shader.fragmentShader, /#include <lights_fragment_begin>/);
  assert.match(
    shader.fragmentShader,
    /!\( UNROLLED_LOOP_INDEX == 0 && dot\( geometryNormal, directLight\.direction \) < 0\.0 \)/,
  );
});
