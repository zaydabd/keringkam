// joinMeshes (vegetation/joinMeshes.js): meshes with the same material values join into one per
// square; with `palette`, meshes whose materials differ only in their uniforms' values join too.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { joinMeshes, shareColours } from '../src/lib/three/vegetation/joinMeshes.js';

const material = (tone) =>
  new THREE.ShaderMaterial({
    uniforms: { tone: { value: new THREE.Color(tone) }, sunDir: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 tone;\nvoid main() { gl_FragColor = vec4(tone, 1.0); }',
  });
const mesh = (m, cell) => {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
  o.name = `tree leaves [${cell}]`;
  return o;
};

test('meshes with the same material values join per square', () => {
  const root = new THREE.Group();
  root.add(mesh(material(0x226622), '0,0'), mesh(material(0x226622), '0,0'), mesh(material(0x226622), '1,0'));
  const r = joinMeshes(root, { cellOf: (o) => o.name.slice(-5) });
  assert.equal(r.before, 3);
  assert.equal(r.after, 2); // one in square 0,0 (two joined), one in 1,0
  const joined = root.children.find((o) => /joined 2/.test(o.name));
  assert.equal(joined.geometry.attributes.position.count, 8);
  assert.equal(joined.geometry.index.count, 12);
  assert.equal(r.materials.length, 0);
});

test('a palette joins materials that differ only in their values', () => {
  const root = new THREE.Group();
  root.add(mesh(material(0x226622), '0,0'), mesh(material(0x884422), '0,0'));
  const r = joinMeshes(root, { palette: true });
  assert.equal(r.after, 1);
  assert.equal(r.materials.length, 1);
  const [m] = r.materials;
  assert.ok(m.uniforms.palette && !m.uniforms.tone);
  assert.match(m.fragmentShader, /tone = palV0\.xyz;/);
  // each mesh's vertices carry its material's row
  assert.deepEqual([...new Set(root.children[0].geometry.attributes.palId.array)], [0, 1]);
  m.dispose();
});

test('a palette joins the shadow materials by the same rows', () => {
  const root = new THREE.Group();
  const a = mesh(material(0x226622), '0,0'),
    b = mesh(material(0x884422), '0,0');
  a.customDepthMaterial = material(0x000001);
  b.customDepthMaterial = material(0x000002);
  root.add(a, b);
  const r = joinMeshes(root, { palette: true });
  assert.equal(r.after, 1);
  assert.equal(r.materials.length, 2); // the picture's and the shadow's
  assert.ok(root.children[0].customDepthMaterial.uniforms.palette);
  r.materials.forEach((m) => m.dispose());
});

test('parts that differ only in colour share one white material, their colour in their vertices', () => {
  const painted = (colour, extra = {}) => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(4 * 3).fill(0.5), 3));
    return new THREE.Mesh(g, new THREE.MeshToonMaterial({ color: colour, vertexColors: true, ...extra }));
  };
  const root = new THREE.Group();
  const gloss = () => (shader) => shader; // one function's text, two closures: kept apart
  const a = painted(0xff0000),
    b = painted(0x00ff00),
    lone = painted(0x0000ff, { side: THREE.DoubleSide });
  const g1 = painted(0x808080),
    g2 = painted(0x404040);
  g1.material.onBeforeCompile = gloss();
  g2.material.onBeforeCompile = gloss();
  root.add(a, b, lone, g1, g2);
  const swapped = shareColours(root);
  assert.equal(a.material, b.material);
  assert.equal(a.material.color.getHex(), 0xffffff);
  assert.deepEqual([...a.geometry.attributes.color.array.slice(0, 3)], [0.5, 0, 0]);
  assert.equal(lone.material.color.getHex(), 0x0000ff); // no other like it: as it was
  assert.notEqual(g1.material, g2.material);
  assert.equal(swapped.size, 2);
  assert.equal(joinMeshes(root).after, 4);
});
