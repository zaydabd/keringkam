# Keringkam

A painted 3D room in a Sarawak kampung house, looking out over the Sarawak River at Kuching, made
with three.js, Svelte and Vite. The room shows the keringkam fabrics; the window shows the river,
the bridge and the far bank's trees.

## Run it
```
npm install
npm run dev        # the dev server
npm test           # the guards and settings tests
npm run check      # svelte-check
npm run build      # the release build in dist/
```
A push to `main` redeploys the site on GitHub Pages. Do not run the Pages workflow on a branch: it
replaces the live site.

## Where things are
- `src/lib/three/scene/` — the scene. Its `README.md` explains each folder (stage, world, house,
  riverside, post, style, wind, effects).
- `src/lib/three/vegetation/` — the procedural plants and trees.
- `src/lib/three/scene/settings/quality.js` — every graphics setting and preset.
- `src/lib/components/` — the Svelte panels and views.
- `scripts/` — build helpers; `scripts/measure/` the shot, diff, triangle, GPU and memory scripts.
- `research/` — notes, plans and one-off scripts (its `README.md` lists them).
- `tests/` — `npm test`.

## Docs
- `BEST_PRACTICES.md` — how code is written here, and the checklist before a commit.
- `PERFORMANCE.md` — what a frame costs, what each setting changes, and how to measure.
- `research/CREDITS.md` — outside sources and licences. The repo is public: do not commit a
  reference image whose licence is unknown.
