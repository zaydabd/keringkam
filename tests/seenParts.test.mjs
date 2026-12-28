// Drawing only what shows (src/lib/three/scene/stage/seenParts.js, geometry/parts.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { drawParts, keepParts, partCount, partPoint } from '../src/lib/three/geometry/parts.js';
import { MIRROR_LAYER, SUN_SHADOW_LAYER } from '../src/lib/three/scene/shared/layers.js';
import { SEEN, createSeenParts } from '../src/lib/three/scene/stage/seenParts.js';

const PARTS = 400;
const range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i));

/** Each kind of mesh, its part i at x = i: triangles, triangles by an index, leaves and instances. */
const KINDS = {
  triangles() {
    const g = new THREE.BufferGeometry();
    const corners = range(PARTS * 9, (i) => (i % 3 ? 0 : Math.floor(i / 9)));
    return new THREE.Mesh(g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)));
  },
  'indexed triangles'() {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        range((PARTS + 1) * 3, (i) => (i % 3 ? 0 : i / 3)),
        3,
      ),
    );
    return new THREE.Mesh(g.setIndex(range(PARTS * 3, (i) => Math.floor(i / 3))));
  },
  leaves() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('corner', new THREE.Float32BufferAttribute(range(8), 2));
    g.setAttribute(
      'position',
      new THREE.InstancedBufferAttribute(Float32Array.from(range(PARTS * 3, (i) => (i % 3 ? 0 : i / 3))), 3),
    );
    g.instanceCount = PARTS;
    return new THREE.Mesh(g.setIndex([0, 1, 2, 0, 2, 3]));
  },
  instances() {
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), undefined, PARTS);
    for (let i = 0; i < PARTS; i++) mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i, 0, 0));
    return mesh;
  },
};
const EYES = { seat: [0, 1, 0], window: [0, 1.5, -4] };
const v = new THREE.Vector3();
const drawn = (mesh) => {
  const g = mesh.geometry;
  const n =
    mesh.isInstancedMesh || g.isInstancedBufferGeometry
      ? partCount(mesh)
      : Math.min(partCount(mesh), g.drawRange.count / 3);
  return range(n, (i) => Math.round(partPoint(mesh, i, v).x));
};

for (const [kind, make] of Object.entries(KINDS))
  test(`${kind}: only the parts asked for stay, in that order`, () => {
    const mesh = make();
    assert.equal(partCount(mesh), PARTS);
    keepParts(mesh, [7, 3, 399]);
    assert.deepEqual(drawn(mesh), [7, 3, 399]);
    drawParts(mesh, 2);
    assert.deepEqual(drawn(mesh), [7, 3]);
  });

/** A scene of one mesh of each kind, and the lists made for it by `marks` (a part's number -> its marks). */
async function sceneAndLists(marks) {
  const make = () => {
    const scene = new THREE.Scene();
    for (const [name, kind] of Object.entries(KINDS)) scene.add(Object.assign(kind(), { name }));
    return scene;
  };
  const { found } = await createSeenParts({ scene: make(), lists: null, record: true });
  assert.equal(found.length, 4);
  const seen = Uint8Array.from(range(PARTS, marks));
  return {
    scene: make(),
    lists: { eyes: EYES, meshes: found.map(({ name, parts, places }) => ({ name, parts, places, seen })) },
  };
}
const marks = (i) =>
  i < 20
    ? SEEN.window
    : i < 25
      ? SEEN.window | SEEN.seat
      : i < 35
        ? SEEN.seat
        : i < 50
          ? SEEN.leg4
          : i < 90
            ? SEEN.elsewhere
            : 0;
const sortedOnce = (list) => [...list].sort((a, b) => a - b);

test('each view draws all it shows, and little more', async () => {
  const { scene, lists } = await sceneAndLists(marks);
  const seen = await createSeenParts({ scene, lists, eyes: EYES });
  assert.deepEqual(seen.stats, { sorted: 4, mirrored: 0, missing: [] });
  for (const mesh of scene.children) {
    seen.show('seat');
    assert.deepEqual(
      sortedOnce(drawn(mesh)),
      range(15, (i) => i + 20),
    );
    seen.show('window'); // the bigger one takes the smaller one's parts with it
    assert.deepEqual(sortedOnce(drawn(mesh)), range(35));
    // on the way: both shots' and what each leg shows more, from the smaller one's end
    seen.show('leg1');
    assert.deepEqual(sortedOnce(drawn(mesh)), range(35));
    seen.show('leg4');
    assert.deepEqual(sortedOnce(drawn(mesh)), range(50));
    seen.show('fabric-settee');
    assert.deepEqual(sortedOnce(drawn(mesh)), range(90));
    seen.show(null); // what never shows is gone
    assert.deepEqual(sortedOnce(drawn(mesh)), range(90));
  }
});

test('the shadows and the mirror get every part', async () => {
  const { scene, lists } = await sceneAndLists(marks);
  const [shade, mirrored] = scene.children;
  shade.castShadow = true;
  shade.layers.enable(SUN_SHADOW_LAYER);
  mirrored.layers.enable(MIRROR_LAYER);
  const seen = await createSeenParts({ scene, lists, eyes: EYES });
  seen.show('seat');
  assert.equal(drawn(shade).length, 15);
  shade.onBeforeShadow();
  assert.equal(drawn(shade).length, PARTS);
  shade.onAfterShadow();
  assert.equal(drawn(shade).length, 15);
  seen.show(null);
  assert.equal(drawn(mirrored).length, PARTS);
});

test("what the river's mirror shows is told in the order the parts now have", async () => {
  const { scene, lists } = await sceneAndLists(marks);
  const inRiver = (i) => (i % 3 ? 0 : 1);
  const mirrorLists = {
    eyes: EYES,
    meshes: lists.meshes.map((m) => ({ ...m, seen: Uint8Array.from(range(PARTS, inRiver)) })),
  };
  for (const mesh of scene.children) mesh.layers.enable(MIRROR_LAYER);
  const { mirrored } = await createSeenParts({ scene, lists, mirrorLists, eyes: EYES });
  assert.equal(mirrored.size, 4);
  for (const [mesh, shown] of mirrored) assert.deepEqual([...shown], drawn(mesh).map(inRiver));
});

test('a mesh with nothing to show leaves the view, not the shadows', async () => {
  const { scene, lists } = await sceneAndLists(() => SEEN.window);
  const [mesh] = scene.children;
  mesh.castShadow = true;
  mesh.layers.enable(SUN_SHADOW_LAYER);
  const all = mesh.layers.mask;
  const seen = await createSeenParts({ scene, lists, eyes: EYES });
  seen.show('seat');
  assert.equal(mesh.layers.mask, 1 << SUN_SHADOW_LAYER);
  seen.show('window');
  assert.equal(mesh.layers.mask, all);
});

test('no list is used when a mesh of them has moved, changed or gone', async () => {
  const changes = {
    moved: (scene) => scene.getObjectByName('leaves').geometry.attributes.position.array.fill(3, 60, 200),
    fewer: (scene) => (scene.getObjectByName('instances').count = PARTS - 1),
    gone: (scene) => scene.getObjectByName('triangles').removeFromParent(),
  };
  for (const [name, change] of Object.entries(changes)) {
    const { scene, lists } = await sceneAndLists(marks);
    change(scene);
    const seen = await createSeenParts({ scene, lists, eyes: EYES });
    assert.equal(seen.stats.sorted, 0, name);
    assert.equal(seen.stats.missing.length, 1, name);
    seen.show('seat');
    for (const mesh of scene.children) assert.equal(drawn(mesh).length, partCount(mesh), name);
  }
});

test('no list is used when a shot stands elsewhere', async () => {
  const { scene, lists } = await sceneAndLists(marks);
  const seen = await createSeenParts({ scene, lists, eyes: { ...EYES, window: [0, 1.6, -4] } });
  assert.deepEqual(seen.stats, { sorted: 0, mirrored: 0, missing: ['the shots'] });
});
