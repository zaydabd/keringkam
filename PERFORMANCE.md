# Performance

How we keep the scene fast: every optimisation and what it links to, what a frame costs, what each
graphics setting changes, and how to measure it.

The Graphics panel is a tool for us, not for visitors. Its settings live in
`src/lib/three/scene/settings/quality.js` (OPTIONS, SLIDERS, PRESETS, GROUPS).

## The optimisations and how they link

They work in this order. Each step uses what the ones above it left.

| Step | What it does | Where | Linked to |
|---|---|---|---|
| **1. Leave out** | Plants never seen from the house are not drawn | `riverside/unseenPlants.js` | Each plant's exact place (`riverside/planting.js`). Move a listed plant and its entry must change too: `tests/unseenPlants.test.mjs` fails if not. |
| | Bridge triangles never seen from the house are not drawn in the view | `riverside/bridgeSeen.js` | The bridge's model and place. Measure again if either changes (`research/hidden-trees/bridge.mjs`). |
| **2. Simplify** | Less tree detail deeper and to the side; blobs at the far end | `riverside/treeView.js` | Where each tree stands in the window view; the Front tree, Main group and Back group sliders. |
| | Thin and far branches cut, leaves never | `vegetation/tree.js` BRANCH_PX, `vegetation/stylised.js` | Branch detail and Branches up to. |
| | One leaf card stored once, each leaf an instance of it | `vegetation/leafInstances.js` | The outlines, the reflection and the wind read the same layout. |
| | Far grass blades drawn simpler, or fewer | `riverside/fur.js` | Grass detail and Grass density. |
| **3. Join** | Plants, room plants and vines merged into fewer meshes | `vegetation/joinMeshes.js`, `joinVines.js` | After steps 1 and 2: the tree settings cannot change once joined. Off with Debug on. |
| **4. Trim the copies** | Hidden parts dropped from the outlines and the reflection | `style/inkTrim.js`, `style/mirrorTrim.js` | Scores the joined plants, so after 3; reads their data, so before 5. Both use the same rule (the back and inside of a clump first), written once in each file. |
| **5. Free memory** | The page's copy of the plants goes once the graphics card has them | `vegetation/stylised.js` release | Last: nothing can read it after. Off with Debug on. |
| **6. Every frame** | What the room's walls hide is skipped | `stage/viewCull.js` | The meshes' boxes, measured again after 3. |
| | Still shadows kept, only moving ones drawn again | `stage/shadows.js` | The wind labels; Moving shadows. |
| | Corner shading worked out only when the view moves | `post/ao.js` | The camera; Ambient occlusion. |
| | Reflection kept while the view is still; clouds baked into the sky | `riverside/water.js`, `post/takramClouds.js` | Lightest only. Baked clouds allow 5 times of day (BAKED_HOURS). |
| | Resolution capped, and stepped down on very sharp screens when frames are slow | `stage/resolution.js` | Resolution; PACE. |

Steps 3 to 5 run once, before the first frame, in the order written in
**`stage/loadSteps.js`** (`tests/loadSteps.test.mjs` checks it). Building the shaders side by side
(`stage/warmShaders.js`) is part of it too.

**Debug** (the last checkbox in the panel; `?live=1` or `?live=0` for one load) skips steps 3 and 5:
- **Off**, the default and what visitors get: a change waits for **Save and reload**.
- **On**: a change applies at once. Texture detail, Compact plant data, Branches up to and Baked clouds
  reload the page for it. Memory and draw calls are higher than the site's, so **measure with Debug off**.

`?quality=lightest|low|medium|high` picks a preset for one load and wins over the saved settings.

## Where a frame goes

Measured on 2026-12-22 at the "Look out of the window" view, 1920×1080, on an RX 9070, one run each
(the sum of the passes' medians). Use the numbers to compare one thing with another: a UHD 620 is
about 35× slower (an estimate from 2026-12-16).

| GPU time (ms) | High | Medium | Low | Lightest |
|---|---|---|---|---|
| Scene (the picture) | 1.57 | 1.41 | 1.26 | 0.99 |
| Takram clouds | 1.36 | 1.36 | 1.22 | 0 (baked) |
| Outlines (edge buffer and lines) | 0.59 | 0.58 | 0.09 | 0.05 |
| River reflection | 0.41 | 0.41 | 0.15 | 0 while still |
| The other passes | 1.38 | 1.37 | 0.94 | 0.22 |
| **Total** | **5.3** | **5.1** | **3.7** | **1.3** |
| Draw calls | 181–206 | 182 | 107 | 84 |
| Triangles, all passes | 2.4–2.5 M | 2.2 M | 1.2 M | 1.1 M |
| CPU a frame | 2.1 ms | 2.1 ms | 1.2 ms | 0.9 ms |

What that says:
- **Medium is hardly cheaper than High** (0.2 ms).
- **The clouds are a third of Low.** They cost nearly the same at any resolution.
- High with Low's trees: 5.0 ms (0.3 ms less). High with low, still shadows: no real change.
- The page's memory read about 700 MB on Low and Lightest against 430–455 MB on High and Medium. Not looked into yet.

## What each setting does

The costs in these tables are from 2026-12-16, before the trees and the bridge changed.

### Screen
| Setting | Cost it saves | Look it changes |
|---|---|---|
| Resolution (540p / 720p / 1080p) | All per-pixel work. 720p saves ~1.7 ms on High. | Softer picture. |
| Anti-aliasing (Off / Auto / SMAA) | ~0.1 ms | Auto turns it off at 2× screens, where it only blurred. |
| Ambient occlusion (Off / Half / Auto / Full) | Small | Soft dark corners in the room. Auto is half while moving and full when still. |
| Outlines (Off / Light / Full) | Off skips the edge buffer, ~1 ms | The ink lines. Light drops lines on the view outside. |
| Outline detail (slider) | Fewer plant parts in the edge buffer | The hidden backs of clumps lose their lines first. |

### Light and sky
| Setting | Cost | Look |
|---|---|---|
| Shadows (Low / High) | ~0 measured | Shadow sharpness. |
| Moving shadows (Off / On) | Shadow redraws each frame | Off: shadows stand still while the plants sway. |
| Clouds (Every frame / Kept while still / Baked) | Up to ~1.4 ms | Kept: plain sky while moving. Baked: drawn into the sky once, with the time of day limited to 5 hours. |
| Sun rays (Off / On) | ~0.15 ms, two passes | The beams in the room's air. |
| Glow (Fine / Fewer passes) | 12 → 6 draws | Slightly coarser bloom. |

### River
| Setting | Cost | Look |
|---|---|---|
| River reflection (Every frame / Kept) | ~0.4 ms while still | Kept: redrawn only when the view moves. |
| Reflected trees, grass (sliders) | Triangles in the mirror draw | Fewer things in the river. |
| Reflection detail (slider) | Triangles | The insides and backs of clumps go first, solid pieces stay. |
| Reflected branches | Triangles | Leaves stay, branches go. |

### Trees
One rule decides how a tree is drawn, on every preset: **where it stands in the window view**
(`riverside/treeView.js`, the user's graph of 2026-12-18: depth straight out against degrees to the
side, `research/tree-view/graph-user.png`). Behind the user's line on that graph a Kuching tree is a
blob, and in front of it never; the trees inside their circle are left out. Every other Kuching tree and
oak bush is in a band round the middle of the view: best (the middle, nearest), second, third, worst
(deep or to the side); the stair and verge trees are the hero. A band behind is never finer than one in front.
Below full detail the leaves become fewer, bigger cards, spread evenly and pulled into their clumps
(`tree.js LOW_CARDS`); the trees in front keep the design's card size. At full detail (High) the groups change nothing: every tree is as designed.

| Setting | Cost | Look |
|---|---|---|
| Front tree | The hero's triangles | The big tree at the left stair, and the stair and verge trees. |
| Main group | The middle of the view | The best band. |
| Back group | Deep or to the side | The worst band; the two between step evenly from the main group. |
| Branches up to (m) | Branch triangles | Trees further than this have leaves only. |
| Branch detail | Branch triangles | Thin branches on screen go first. Leaves are never cut. |
| Blob trees | Small | The trees behind the user's line. |

The plants never seen from the house (`riverside/unseenPlants.js`) are always left out, on every preset, and most of them from the river too (on High a crown behind the pink tree leaves a small gap of sky).

Two size rules are separate on purpose: the far rain trees' leaf clumps grow with distance
(`riverside/index.js FAR_LEAVES`, so far crowns do not go see-through), and each plant kind swaps to
its far model past its `switchAt` distance (the pedada's thinner crown; the Kuching trees in front of the house go by the line instead).

### Grass
- **Grass detail:** Low draws the far blades with 2 triangles instead of 6.
- **Grass density:** fewer blades, with the rest drawn wider.

### Memory
- **Texture detail:** Low uses smaller textures and the preview fabrics.
- **Compact plant data:** packs the plants' vertex data into fewer bytes (~140 MB less GPU memory).

## Presets
| | Lightest | Low | Medium | High |
|---|---|---|---|---|
| For | Intel UHD 620 class | Iris Xe, M1 class | Older dedicated GPUs | Modern GPUs |
| Resolution | 540p | 720p | 1080p | 1080p |
| Outlines | Off | Off | Light | Light |
| Clouds | Baked | Every frame | Every frame | Every frame |
| Reflection | Kept | Every frame | Every frame | Every frame |
| Front / Main / Back group | 70 / 35 / 0 | 70 / 50 / 0 | 100 / 100 / 75 | 100 / 100 / 100 |

Medium and High are the design. Lightest and Low trade some of the look for speed.

## Load time
From opening the page to the first picture, on the dev server (2026-12-22): about 18 s on High and
Medium, 15 s on Low, 12 s on Lightest. The goal is 6 s. On High about 4.6 s goes to building the scene on
the main thread; most of the rest is shaders compiling and takram's sky tables. Settings marked *reload*
rebuild things at load, so they cost nothing per frame afterwards.

## Rules learned the hard way
- **A mesh joined after the wind is set up needs the ink's `windCode` attribute.** Without it, the outlines stand still while the leaves sway, which looks like a ghost. `wind/index.js patchOverrides` codes them.
- **Moving things stay out of the AO.** It is worked out once while the view is still, so a swaying vine leaves a grey copy.
- **Clouds are not laid over anything nearer than 40–80 m.** Takram works them out at quarter size and blends over frames, so they bled onto thin near leaves.
- **Don't use 1-byte vertex attributes with itemSize 1.** ANGLE on D3D11 converts them every draw, costing +2 ms GPU and +3 ms CPU. Use 4-byte aligned data.
- **Joining near meshes into big ones costs GPU time,** because they cull less. Join far things freely, but near things only where materials truly match.
- **Kept shadows need the write-back quad drawn on both sides,** or they flicker every other frame.
- **Trust pass medians, not frame totals.** The GPU timer's frame total jumps 1–2 ms at random.

## How to measure
- `?debug=1` shows stats with the live rendering settings. Add `&sway=off` to stop the wind.
The scripts are in `scripts/measure/`; its README has every option.
- **Per-pass GPU times:** `node scripts/measure/gpu-times.cjs out.json --gl=default --url=http://localhost:5174 --q=quality=high`
- **Window shot:** `node scripts/measure/window-shot.mjs out.png --q=quality=lightest` (takes `--w --h --dpr --t`).
- **Window shot with the wind on, as a visitor sees it:** `node scripts/measure/visitor-shot.mjs out.png`
- **Before/after pixel diff:** `node scripts/measure/diff.mjs a.png b.png diff.png`. Take the same shot twice first to see the noise: about 1.5% on Lightest, up to 6% on High (the clouds and the glow move between loads).
- **Triangles by pass and tree kind:** `node scripts/measure/triangles.mjs out.json --q=quality=high`
- **Memory:** `scripts/measure/memory.mjs`, `heap-snapshot.mjs`
