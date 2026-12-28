# Working in Keringkam

- Start in `README.md`. For rendering changes, use `src/lib/three/scene/README.md` to find the owning module.
- UI lives in `src/lib/components/`. Graphics defaults and presets live in `src/lib/three/scene/settings/quality.js`. Plant builders live in `src/lib/three/vegetation/`.
- To find where something lives or what uses it, run `npm run context -- <file or name>` before searching with Serena. `CONTEXT.md` has starting points by kind of change.
- Search with Serena, not plain search (`grep`, `rg` or a built-in search tool). This applies to every agent, helper agents included. Read `SERENA.md` before the first search: it has the calls and the few cases for plain search. Pass this rule on when you start a helper agent.
- Search the owning directory and its tests first. Open `research/`, `.claude/skills/`, asset manifests, and generated output only when the task needs them.
- Run the relevant test with `node --test tests/<name>.test.mjs`. Before merging, run `npm test`, `npm run check`, and `npm run build`.
- After changing a shader, a graphics preset, the far bank's grass or ground, a fabric's place or the pot plant's paint, run `npm run ready-made` (`PERFORMANCE.md`, Load time). After moving, adding, removing or reshaping anything in the scene, or changing a shot or the wind, run `npm run ready-made -- seen`: the page draws only what these lists say shows (`PERFORMANCE.md`, Seen parts).
- For a visual change, start with one fixed before-and-after shot at the affected view and preset. Reuse `scripts/measure/README.md` for shots and measurements.
- Follow `BEST_PRACTICES.md` for code and resource ownership. Use the pull-request checks for validation. The Pages workflow publishes the live site.
