import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bakeCopies } from '../src/lib/three/vegetation/bakeCopies.js';
import { createTree } from '../src/lib/three/vegetation/tree.js';

const tree = createTree({ seed: 1, kind: 'oakBush' });
const part = (name) => {
  let found;
  tree.group.traverse((o) => o.name === name && (found = o.geometry));
  return found;
};
const place = (geometry, x, yaw, scale) => {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  return {
    geometry,
    matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, -50), q, new THREE.Vector3().setScalar(scale)),
    rotation: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q)),
    scale,
    root: [x, 0, -50, 2 * scale],
  };
};
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);

test('stems: each copy is placed, turned and packed small, one after the other', () => {
  const g = part('branches');
  const copies = [place(g, 3, 0.7, 1.5), place(g, 9, 2, 0.5)];
  const { geometry, ends } = bakeCopies(copies);
  const n = g.attributes.position.count;
  assert.deepEqual(ends, [g.index.count, g.index.count * 2]);
  assert.equal(geometry.attributes.normal.array.constructor, Int8Array);
  assert.ok(geometry.attributes.color.isFloat16BufferAttribute); // the bark is too dark for bytes
  assert.equal(geometry.attributes.position.array.constructor, Float32Array); // rounded, the plants would shift
  const p = new THREE.Vector3(),
    d = new THREE.Vector3();
  copies.forEach((c, k) => {
    for (let i = 0; i < n; i += 97) {
      p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(c.matrix);
      d.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(c.rotation);
      const at = k * n + i;
      for (const x of ['X', 'Y', 'Z']) {
        near(geometry.attributes.position[`get${x}`](at), p[x.toLowerCase()], 1e-4, 'position');
        near(geometry.attributes.normal[`get${x}`](at), d[x.toLowerCase()], 0.005, 'normal');
      }
      const limb = g.attributes.windLimb;
      near(geometry.attributes.windLimb.getW(at), limb.getW(i) * c.scale, 1e-5, 'limb length');
      if (limb.getW(i) === 0) assert.equal(geometry.attributes.windLimb.getX(at), 0);
      assert.equal(geometry.attributes.windRoot.getX(at), c.root[0]);
    }
  });
  assert.equal(geometry.index.array[g.index.count], g.index.array[0] + n);
});

test('leaves: each leaf once, its card turned and sized as the model has it', () => {
  const g = part('leaves');
  const copies = [place(g, 3, 0.7, 1.5), place(g, 9, 2, 0.5)];
  const { geometry, ends } = bakeCopies(copies, true);
  const leaves = g.attributes.position.count / 4;
  assert.ok(geometry.isInstancedBufferGeometry);
  assert.deepEqual(ends, [leaves, leaves * 2]);
  const { spin, corner } = geometry.attributes;
  const turn = (i) => THREE.DataUtils.fromHalfFloat(spin.array[i]);
  for (let L = 0; L < leaves; L += 41)
    for (let k = 0; k < 4; k++) {
      // the shaders turn the unit corner by the leaf's spin (tree.js SPIN_GLSL)
      const [cx, cy, sx, sy] = [corner.getX(k), corner.getY(k), turn((leaves + L) * 2), turn((leaves + L) * 2 + 1)];
      near(cx * sx - cy * sy, g.attributes.corner.getX(L * 4 + k) * 0.5, 2e-4, 'corner x');
      near(cx * sy + cy * sx, g.attributes.corner.getY(L * 4 + k) * 0.5, 2e-4, 'corner y');
    }
});
