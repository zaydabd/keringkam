import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Builder } from '../src/lib/three/scene/house/builder.js';
import { buildExterior } from '../src/lib/three/scene/house/exterior.js';
import { blockBacklight, shadeWalls } from '../src/lib/three/scene/house/surfaces.js';
import { sunAt } from '../src/lib/three/scene/settings/timeOfDay.js';
import { createLights } from '../src/lib/three/scene/stage/lights.js';
import { INTERIOR_THEME } from '../src/lib/three/scene/themes/index.js';
import { PLAN } from '../src/lib/three/scene/world/plan.js';

test('the opaque toon shader gates the sun and keeps the painted wall shading', (t) => {
  const scene = new THREE.Scene();
  const lights = createLights(scene, {
    L: INTERIOR_THEME.light,
    level: 1,
    size: { sun: 512, sky: 512, side: 512 },
    off: new Set(),
  });
  t.after(() => Object.values(lights).forEach((light) => light.dispose()));
  assert.equal(
    scene.children.find((o) => o.isDirectionalLight),
    lights.sun,
  );
  assert.ok(lights.sun.castShadow);

  // Exercise the installed three.js chunks so a shader change cannot silently drop the patch.
  const wall = new THREE.MeshToonMaterial();
  t.after(() => wall.dispose());
  shadeWalls(wall, PLAN.room.top);
  blockBacklight(wall);
  const shader = { ...THREE.ShaderLib.toon };
  wall.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /vWallFace/);
  assert.match(
    shader.fragmentShader,
    /#if UNROLLED_LOOP_INDEX == 0\s+directLight\.color \*= .*dot\(geometryNormal, directLight\.direction\)/,
  );
});

test('the solid lining blocks the wall between windows and leaves the openings clear', (t) => {
  const builder = new Builder();
  buildExterior(builder.as('house'));
  const material = new THREE.MeshBasicMaterial();
  const meshes = builder.build(Object.fromEntries([...builder.parts.keys()].map((key) => [key, material])));
  t.after(() => {
    for (const m of meshes) m.geometry.dispose();
    material.dispose();
  });
  const lining = meshes.find((m) => m.name === 'frame');
  const { backWindows, room } = PLAN;
  for (const hour of [8, 12, 17]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.5, room.z0), sunAt(hour), 0, 0.3);
    for (const { x0, x1 } of backWindows) {
      ray.ray.origin.x = (x0 + x1) / 2;
      assert.equal(ray.intersectObject(lining).length, 0);
    }
    for (let i = 1; i < backWindows.length; i++) {
      ray.ray.origin.x = (backWindows[i - 1].x1 + backWindows[i].x0) / 2;
      assert.ok(ray.intersectObject(lining).length > 0);
    }
  }
});
