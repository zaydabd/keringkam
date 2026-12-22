import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('context graph follows the scene, plant glob and fabric worker in both directions', () => {
  const script = fileURLToPath(new URL('../scripts/context.mjs', import.meta.url));
  const { nodes, missing } = JSON.parse(execFileSync(process.execPath, [script, '--json'], { encoding: 'utf8' }));
  assert.deepEqual(missing, []);
  const graph = new Map(nodes.map((n) => [n.file, n]));
  for (const [source, target] of [
    ['src/App.svelte', 'src/lib/components/Interior.svelte'],
    ['src/lib/three/scene/riverside/index.js', 'src/lib/three/scene/riverside/treeView.js'],
    ['src/lib/three/vegetation/preview.js', 'src/lib/three/vegetation/plants/rubberPlant.js'],
    ['src/lib/three/scene/house/fabrics.js', 'src/lib/three/scene/house/drapeWorker.js'],
  ]) {
    assert.ok(graph.get(source).imports.includes(target), target);
    assert.ok(graph.get(target).usedBy.includes(source), source);
  }
});
