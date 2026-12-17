# Performance

What a frame costs, what each graphics setting changes, and how to measure it. All numbers
were measured on 2026-12-16 at the "Look out of the window" view, 1240×894, on an RX 9070
(a UHD 620 is about 35× slower). Use them to compare one thing against another, not as
absolute times.

Settings live in `src/lib/three/scene/settings/quality.js` (OPTIONS, SLIDERS, PRESETS, GROUPS).
They apply on **Save and reload**. `?quality=lightest|low|medium|high` in the address picks a
preset for that one load and wins over saved settings.

## Where a frame goes

| Part | High | Lightest | What drives it |
|---|---|---|---|
| Scene (the picture) | ~2.0 ms | ~1.0 ms | Triangles, mostly the trees outside. Draw calls matter less now. |
| Takram clouds | ~1.4 ms | ~0 (baked) | Fixed cost, the same at any resolution. Was 3.8 ms before the shadow map went to 256. |
| Outlines (ink) | ~1 ms | off | A second draw of the plants into the edge buffer, then the line pass. |
| River reflection | ~0.4 ms | ~0 while still | A second draw of the lite trees and grass. |
| Post (rays, glow, AO, SMAA, finish) | ~1.5 ms | ~0.5 ms | Mostly the pixel count. |
| **Total GPU** | **~5.9 ms** | **~1.25 ms** | Lightest aims for 24 fps on a UHD 620. |

Other facts:
- Draw calls: High ~210 (from ~650 before joining meshes), Lightest ~96–110.
- Triangles: High ~3.0 M, Lightest ~1.3 M.
- The room and the near garden are ~0.6 M triangles but cost only ~0.25 ms. **The outside trees are the expensive part.**
- CPU is ~5–6 ms a frame at High, mostly three.js walking the scene.
- Page memory at High is ~0.37 GB: plant data is dropped from the CPU once it is on the GPU, and leaves are instances.

## What each setting does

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

### Trees (the biggest lever)
Two systems decide how detailed a tree is:
- **Tree groups On** (Lightest, Low): the groups drawn on the map (`riverside/treeZones.js`). The hero tree uses *Stair and near trees*, the main group uses *Main group detail*, and the groups behind step down to *Detail at the furthest*. The 195 plants never seen from the house are deleted, and the far leaves use coarser cards.
- **Tree groups Off** (Medium, High): detail falls off in a straight line, from *Full-detail trees up to* (metres) down to *Detail at the furthest*.

| Setting | Cost | Look |
|---|---|---|
| Branches up to (m) | Branch triangles | Trees further than this have leaves only. |
| Branch detail | Branch triangles | Thin branches on screen go first. Leaves are never cut. |
| Leaf tightness | None | Pulls the outer leaves into each clump so none float. |
| Blob trees | Small | The simple trees far behind the shore row. |
| Remove hidden trees | Triangles | Parts never seen from the house. The river still shows them. |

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
| Tree groups | On | On | Off | Off |

Medium and High are the design. Lightest and Low trade some of the look for speed.

## Load time
About 20 s. Roughly 5 s goes to building the trees on the main thread, about 10 s to shaders
compiling on the first frame (warmed in parallel by `stage/warmShaders.js`), and the rest to
takram's sky tables. Settings marked *reload* rebuild things at load, so they cost nothing per
frame afterwards.

## Rules learned the hard way
- **A mesh joined after the wind is set up needs the ink's `windCode` attribute.** Without it, the outlines stand still while the leaves sway, which looks like a ghost. `wind/index.js patchOverrides` codes them.
- **Moving things stay out of the AO.** It is worked out once while the view is still, so a swaying vine leaves a grey copy.
- **Clouds are not laid over anything nearer than 40–80 m.** Takram works them out at quarter size and blends over frames, so they bled onto thin near leaves.
- **Don't use 1-byte vertex attributes with itemSize 1.** ANGLE on D3D11 converts them every draw, costing +2 ms GPU and +3 ms CPU. Use 4-byte aligned data.
- **Joining near meshes into big ones costs GPU time,** because they cull less. Join far things freely, but near things only where materials truly match.
- **Kept shadows need the write-back quad drawn on both sides,** or they flicker every other frame.
- **Trust pass medians, not frame totals.** The GPU timer's frame total jumps 1–2 ms at random.

## How to measure
- **Live:** `?debug=1` shows the stats. **Note:** `?debug=1` turns the wind off, so check ghosting without it.
- **Per-pass GPU times:** `node research/tools/perf-run-core.cjs out.json --gl=default --url=http://localhost:5174 --q=quality=high`
- **Window shot:** `node research/uhd620/shot.mjs out.png --q=quality=lightest` (takes `--w --h --dpr --t`).
- **Window shot with the wind on, as a visitor sees it:** `node research/uhd620/plainshot.mjs out.png`
- **Before/after pixel diff:** `node research/memory/diff.mjs a.png b.png diff.png`. About 1.5% is noise.
- **Triangles by tree kind:** `node research/kuching-budget/measure.mjs`
- **Memory:** `research/memory/mem.mjs`, `snap.mjs`
