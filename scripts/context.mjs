// Read source without running the application or its tests.
import { globSync, readFileSync } from 'node:fs';
import { posix as path } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { parse } from 'svelte/compiler';

const root = fileURLToPath(new URL('../', import.meta.url));
const slash = (s) => s.replaceAll('\\', '/');
const scan = (pattern) => globSync(pattern, { cwd: root }).map(slash).sort();
const files = ['src/**/*.{js,svelte,css}', 'tests/**/*.mjs', 'scripts/**/*.{mjs,cjs}', 'vite.config.js'].flatMap(scan);
const nodes = new Map(files.map((file) => [file, { file, imports: [], usedBy: [], symbols: [], assets: [] }]));
const missing = [];

for (const [file, node] of nodes) {
  if (file.endsWith('.css')) continue;
  const source = readFileSync(path.join(root, file), 'utf8');
  let code = source;
  if (file.endsWith('.svelte')) {
    const { instance, module } = parse(source, { modern: true });
    code = [module, instance]
      .filter(Boolean)
      .map(({ content }) => source.slice(content.start, content.end))
      .join('\n');
  }
  const ast = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  function link(spec, glob = false) {
    if (!spec || !ts.isStringLiteralLike(spec) || !spec.text.startsWith('.')) return;
    const target = path.join(path.dirname(file), spec.text.split('?')[0]);
    if (target.startsWith('src/assets/')) {
      node.assets.push(target);
      return;
    }
    for (const name of glob ? scan(target) : [target]) {
      const other = nodes.get(name);
      if (!other) missing.push({ file, target: name });
      else if (!node.imports.includes(name)) {
        node.imports.push(name);
        other.usedBy.push(file);
      }
    }
  }
  function visit(n) {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) link(n.moduleSpecifier);
    if (ts.isCallExpression(n)) {
      const call = n.expression.getText(ast);
      if (['import', 'require', 'import.meta.glob'].includes(call)) link(n.arguments[0], call === 'import.meta.glob');
    }
    if (
      ts.isNewExpression(n) &&
      n.expression.getText(ast) === 'URL' &&
      n.arguments?.[1]?.getText(ast) === 'import.meta.url' &&
      !n.arguments[0].text?.endsWith('/')
    )
      link(n.arguments[0]);
    if (n.parent === ast) {
      if (n.name && ts.isIdentifier(n.name)) node.symbols.push(n.name.text);
      if (ts.isVariableStatement(n)) {
        for (const d of n.declarationList.declarations) if (ts.isIdentifier(d.name)) node.symbols.push(d.name.text);
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(ast);
}

const list = [...nodes.values()];
const [query, destination] = process.argv.slice(2).map(slash);
function find(q) {
  const search = q.toLowerCase();
  const matches = list.filter(
    (n) => n.file.toLowerCase().includes(search) || n.symbols.some((s) => s.toLowerCase().includes(search)),
  );
  const exact = matches.filter((n) =>
    [n.file, path.basename(n.file), ...n.symbols].some((s) => s.toLowerCase() === search),
  );
  return exact.length ? exact : matches;
}
function one(q) {
  const matches = find(q);
  if (matches.length === 1) return matches[0].file;
  throw new Error(
    matches.length ? 'Use a longer path for ' + q + '\n' + matches.map((n) => n.file).join('\n') : 'No match for ' + q,
  );
}
function route(start, end) {
  const queue = [[start]],
    seen = new Set([start]);
  for (const chain of queue) {
    const last = chain.at(-1);
    if (last === end) return chain;
    for (const next of nodes.get(last).imports) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([...chain, next]);
    }
  }
}
if (query === '--json') console.log(JSON.stringify({ nodes: list, missing }, null, 2));
else if (!query) {
  console.log(files.length + ' files, ' + list.reduce((sum, n) => sum + n.imports.length, 0) + ' local links');
  console.log('npm run context -- <file or symbol> [destination]\nSee CONTEXT.md for starting points.');
} else if (destination) {
  const chain = route(one(query), one(destination));
  console.log(chain?.join('\n  -> ') ?? 'No import path in that direction.');
  if (!chain) process.exitCode = 1;
} else {
  const matches = find(query);
  if (!matches.length) {
    console.error('No match for ' + query);
    process.exitCode = 1;
  }
  if (matches.length > 1) console.log(matches.map((n) => n.file).join('\n'));
  else
    for (const n of matches) {
      console.log(n.file);
      for (const key of ['usedBy', 'imports', 'symbols', 'assets']) {
        if (n[key].length) console.log(key + '\n  ' + n[key].join('\n  '));
      }
    }
}
if (missing.length) {
  console.error('Unresolved local links', missing);
  process.exitCode = 1;
}
