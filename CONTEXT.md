# Keringkam context graph

Use the diagram to choose a starting point. Use the commands below to follow the actual files in this checkout. The graph is rebuilt in memory on each run and never loaded by the website.

## Trace a change

```sh
npm run context                         # count files and check local links
npm run context -- treeView             # who imports it, its dependencies and symbols
npm run context -- DEFAULT_PRESET       # find a top-level declaration
npm run context -- main.js treeView     # shortest import path from startup
npm run context -- main.js drapeWorker  # includes the fabric worker
node scripts/context.mjs --json          # full graph for tools
```

Search accepts a path fragment or declaration name. Multiple hits give a list of paths. Use the full path to narrow it down. Follow `usedBy` upstream to see what may be affected, or `imports` downstream to locate an implementation.

## Scene overview

Arrows show how responsibilities connect. Some steps go through intermediate files.

```mermaid
flowchart TD
  Main[main.js] --> App[App.svelte]
  App --> Interior[Interior.svelte]
  App --> Preview[VegetationPreview.svelte]
  Preview --> Library[Plant library]
  Interior --> Panels[Graphics, Look and Fabric panels]
  Panels --> Settings[Settings and showcase data]
  Interior --> Scene[scene/index.js · createScene]
  Scene --> Settings
  Scene --> Stage[Camera, culling, shadows and resolution]
  Scene --> House[House and garden]
  House --> Cloth[Fabric loading and drape worker]
  House --> Plants[Vegetation builders]
  Scene --> River[Riverside]
  River --> Site[Bank, stairs, bridge and Assembly]
  River --> Layout[Plant positions and visibility]
  Layout --> Plants
  Plants --> Library
  River --> Water[Water and reflection]
  Scene --> Wind[Wind and effects]
  Scene --> Post[Outlines, clouds, AO, rays and glow]
```

## Where to start

| Change | Starting point | Follow through |
|---|---|---|
| Tree positions and density | [plants.js](src/lib/three/scene/riverside/plants.js) | [planting.js](src/lib/three/scene/riverside/planting.js), [farBankPlan.js](src/lib/three/scene/riverside/farBankPlan.js) and [riverside assembly order](src/lib/three/scene/riverside/index.js) |
| Missing or simpler trees | [treeView.js](src/lib/three/scene/riverside/treeView.js) | [unseenPlants.js](src/lib/three/scene/riverside/unseenPlants.js) and [model selection](src/lib/three/vegetation/stylised.js) |
| Leaves and branches | [kuchingTree.js](src/lib/three/vegetation/plants/kuchingTree.js) | [tree.js](src/lib/three/vegetation/tree.js) |
| Stairs, railings and bridge clearance | [forecourt.js](src/lib/three/scene/riverside/forecourt.js) | [banks.js](src/lib/three/scene/riverside/banks.js), [waterfront.js](src/lib/three/scene/riverside/waterfront.js) and [bridgePlace.js](src/lib/three/scene/riverside/bridgePlace.js) |
| Graphics presets and Debug | [quality.js](src/lib/three/scene/settings/quality.js) | [GraphicsPanel](src/lib/components/interior/GraphicsPanel.svelte), [Interior](src/lib/components/Interior.svelte) and [scene lifecycle](src/lib/three/scene/index.js) |
| Snow | [snow.js](src/lib/three/scene/style/snow.js) | [snowfall.js](src/lib/three/scene/effects/snowfall.js) and [look.js](src/lib/three/scene/settings/look.js) (`litLook`), [windowSnow.js](src/lib/three/scene/house/windowSnow.js) (in the room) |
| Fabric display | [showcase](src/lib/showcase/index.js) | [FabricPanel](src/lib/components/interior/FabricPanel.svelte) and [fabricLoader.js](src/lib/three/scene/house/fabricLoader.js) |
| Frame and memory costs | [Performance notes](PERFORMANCE.md), the map of the optimisations | [loadSteps.js](src/lib/three/scene/stage/loadSteps.js) and the [Measuring scripts](scripts/measure/README.md). Measure with Graphics Debug off. |

For landscaping, check placement before changing detail. The window eye comes from [site.js](src/lib/three/scene/world/site.js). Moving a tree can change which detail band it falls in and whether a position-based exclusion still matches. Check the window view, reflections and bridge clearance after moving plants.

## Coverage

[The scanner](scripts/context.mjs) reads JavaScript, Svelte scripts, CSS entry points, tests, scripts and Vite configuration. It follows relative literal imports, re-exports, worker URLs and Vite plant globs. Asset patterns stay on the importing node. Runtime callbacks, object relationships, generated paths, external packages and research experiments are outside the import graph. See the [scene guide](src/lib/three/scene/README.md) for runtime order.
