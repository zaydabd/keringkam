# Working in Keringkam

- Start in `README.md`. For rendering changes, use `src/lib/three/scene/README.md` to find the owning module.
- UI lives in `src/lib/components/`. Graphics defaults and presets live in `src/lib/three/scene/settings/quality.js`. Plant builders live in `src/lib/three/vegetation/`.
- To find where something lives or what uses it, run `npm run context -- <file or name>` before searching. `CONTEXT.md` has starting points by kind of change.
- For every use of one function, or a rename across files, use Serena when it is available. Its first lookup in a chat takes about 25 seconds. In `.svelte` files its line numbers can be a few lines off. Read and edit files with the normal tools otherwise.
- Search the owning directory and its tests first. Open `research/`, `.claude/skills/`, asset manifests, and generated output only when the task needs them.
- Run the relevant test with `node --test tests/<name>.test.mjs`. Before merging, run `npm test`, `npm run check`, and `npm run build`.
- For a visual change, start with one fixed before-and-after shot at the affected view and preset. Reuse `scripts/measure/README.md` for shots and measurements.
- Follow `BEST_PRACTICES.md` for code and resource ownership. Use the pull-request checks for validation. The Pages workflow publishes the live site.
