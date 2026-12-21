// Heap snapshot memory by holder: node scripts/measure/heap-snapshot.mjs <file.heapsnapshot>
// Groups a heap snapshot's ArrayBuffer backing stores by their retainer path (names of the first holders).
import fs from 'node:fs';
const s = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const m = s.snapshot.meta,
  nf = m.node_fields,
  ef = m.edge_fields,
  N = nf.length,
  E = ef.length;
const types = m.node_types[0],
  etypes = m.edge_types[0];
const nodes = s.nodes,
  edges = s.edges,
  str = s.strings;
const iType = nf.indexOf('type'),
  iName = nf.indexOf('name'),
  iSize = nf.indexOf('self_size'),
  iEC = nf.indexOf('edge_count');
const eType = ef.indexOf('type'),
  eName = ef.indexOf('name_or_index'),
  eTo = ef.indexOf('to_node');
const count = nodes.length / N;
const firstEdge = new Uint32Array(count + 1);
for (let i = 0, e = 0; i < count; i++) {
  firstEdge[i] = e;
  e += nodes[i * N + iEC] * E;
}
firstEdge[count] = edges.length;
// retainers
const retCount = new Uint32Array(count);
for (let i = 0; i < count; i++)
  for (let e = firstEdge[i]; e < firstEdge[i + 1]; e += E) {
    const t = etypes[edges[e + eType]];
    if (t === 'weak') continue;
    retCount[edges[e + eTo] / N]++;
  }
const retStart = new Uint32Array(count + 1);
for (let i = 0; i < count; i++) retStart[i + 1] = retStart[i] + retCount[i];
const ret = new Uint32Array(retStart[count]);
const retEdge = new Uint32Array(retStart[count]);
const fill = retStart.slice();
for (let i = 0; i < count; i++)
  for (let e = firstEdge[i]; e < firstEdge[i + 1]; e += E) {
    const t = etypes[edges[e + eType]];
    if (t === 'weak') continue;
    const to = edges[e + eTo] / N;
    ret[fill[to]] = i;
    retEdge[fill[to]++] = e;
    (fill[to]++, fill[to]--);
  }
const name = (i) => str[nodes[i * N + iName]],
  type = (i) => types[nodes[i * N + iType]];
const edgeName = (e) => {
  const t = etypes[edges[e + eType]];
  return t === 'element' || t === 'hidden' ? `[${edges[e + eName]}]` : str[edges[e + eName]];
};
const groups = {};
let total = 0;
for (let i = 0; i < count; i++) {
  if (type(i) !== 'native' || !/ArrayBuffer|backing/i.test(name(i))) continue;
  const size = nodes[i * N + iSize];
  if (size < 4096) continue;
  total += size;
  // walk up: skip ArrayBuffer / typed arrays / BufferAttribute, collect 4 meaningful property names
  const path = [];
  let cur = i,
    guard = 0;
  while (path.length < 6 && guard++ < 40) {
    if (retStart[cur] === retStart[cur + 1]) break;
    // prefer a non-system retainer
    let pick = -1;
    for (let r = retStart[cur]; r < retStart[cur + 1]; r++) {
      const o = ret[r];
      if (type(o) !== 'hidden' && type(o) !== 'synthetic') {
        pick = r;
        break;
      }
    }
    if (pick < 0) pick = retStart[cur];
    const o = ret[pick];
    path.push(`${edgeName(retEdge[pick])}<${name(o).slice(0, 30)}>`);
    cur = o;
  }
  const key = path.slice(1, 6).join(' / ');
  groups[key] = (groups[key] ?? 0) + size;
}
console.log('total MB', (total / 2 ** 20).toFixed(0));
for (const [k, v] of Object.entries(groups)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 40))
  console.log((v / 2 ** 20).toFixed(1).padStart(7), k);
