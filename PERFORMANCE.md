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
| **2. Simplify** | Less tree detail deeper and to the side | `riverside/treeView.js` | Where each tree stands in the window view; the Front tree, Main group and Back group sliders. |
| | Thin and far branches cut, leaves never | `vegetation/tree.js` BRANCH_PX, `vegetation/stylised.js` | Each tree's distance, the same on every preset, no slider; no branches past 100 m (`riverside/index.js` BRANCH_REACH). |
| | One leaf card stored once, each leaf an instance of it | `vegetation/leafInstances.js` | The outlines, the reflection and the wind read the same layout. |
| | Far grass blades drawn simpler, or fewer | `riverside/fur.js` | Grass detail and Grass density. |
| | Furniture carving and the far railing with fewer sides | `shared/roundness.js`, `quality.js` MODELS | Model detail (Low). The furniture's outside sizes stay: the fabrics lie on them. |
| | Plants stored small from the start, each copy written straight into its packed form | `vegetation/bakeCopies.js` | One full-size model per design stays; positions and wind values are full size. The joining, the outlines and the reflection read the packed data. |
| **3. Join** | Plants, room plants and vines merged into fewer meshes | `vegetation/joinMeshes.js`, `joinVines.js` | After steps 1 and 2: the tree settings cannot change once joined. |
| | Each mesh's triangles, leaves and blades sorted by the shots they show from; what never shows goes | `stage/seenParts.js`, `geometry/parts.js` | Ready-made lists of the joined meshes (Seen parts, below). A list that does not fit the scene is not used. |
| | Everything's vertex data small: each number in its smallest form, a value that is the same all over a mesh stored once, equal vertices stored once | `geometry/packGeometry.js`, `geometry/vertexFormats.js` | After the joining, which reads the arrays as they were made; before 4, whose twins share the packed data. The bridge comes later and packs its own (`riverside/bridge.js`). |
| **4. Trim the copies** | Far plants dropped from the outlines; hidden parts from the reflection | `style/inkTrim.js`, `style/mirrorTrim.js` | Work on the joined plants, so after 3; read their data, so before 5. The outlines go by distance only, the reflection by the back and inside of a clump first, and never the trunks; then what never shows in the river goes too (Seen parts). |
| **5. Free memory** | The page's copy of the plants goes once the graphics card has them | `vegetation/stylised.js` release | Last: nothing can read it after. |
| | The lists the far bank is built in go once its meshes are made | `riverside/contract.js` `release` | Nothing after that line of `riverside/index.js` may read them. |
| **6. Every frame** | Only the parts that show from where the camera is are sent; the shadows get all | `stage/seenParts.js` `show` | The order made in 3, and the camera's place (`stage/camera.js` `place`): a shot, a leg of the way between the seat and the window, or elsewhere. |
| | What the room's walls hide is skipped | `stage/viewCull.js` | The boxes of the meshes no list covers, measured again after 3. |
| | Still shadows kept, only moving ones drawn again; their maps hold depth and no colour | `stage/shadows.js` | The wind labels; Moving shadows. |
| | Corner shading worked out only when the view moves, and laid on by the ink's own full-screen draw | `post/ao.js`, `style/toon.js` | The camera; Ambient occlusion. With no ink a pass of its own lays it on. |
| | Solid things drawn before the cut-out leaves, see-through things last | `stage/drawOrder.js` | A phone's chip paints a cut-out to know what is left of it: what is already down in front of it is not painted. |
| | Depth that nothing reads is not written back to memory, nor a picture read back that is painted over whole | `post/fullScreen.js` `dropDepth`, `PicturePass` | A phone's chip works in small tiles and pays for each of these copies. |
| | Reflection kept while the view is still; clouds baked into the sky | `riverside/water.js`, `post/takramClouds.js` | All but Very High. |
| | The sun beams worked out every second frame while the view is still | `post/sunRays.js` `stillEvery` | The camera and the sun: a move of either draws them at once. |
| | The beams, the glow and the tone map in one full-screen pass | `post/finish.js` | The glow reads the beams' light too, so a bright beam still glows. |
| | Resolution capped, and stepped down on very sharp screens when frames are slow, until the visitor has saved settings | `stage/resolution.js` | Resolution; PACE. |

Steps 3 to 5 run once, before the first frame, in the order written in
**`stage/loadSteps.js`** (`tests/loadSteps.test.mjs` checks it). Building the shaders side by side
(`stage/warmShaders.js`) is part of it too.

A graphics change waits for **Save and reload**: it is built in at load. A saved setting keeps its preset's
name and only what differs from it (`quality.js` `keptForm`), so changing a preset reaches everyone on it.

An address sets nothing: the settings panels are the only thing that does. The measuring scripts hand the page
their options another way (`src/lib/utils/testOptions.js`), such as `--q=quality=veryHigh`, which wins over the saved settings.

## Where a frame goes

Measured on 2026-12-22 at the "Look out of the window" view, 1920×1080, on an RX 9070, one run each
(the sum of the passes' medians). Use the numbers to compare one thing with another: a UHD 620 is
about 35× slower (an estimate from 2026-12-16).

| GPU time (ms) | Very High | High | (old) Low | Low |
|---|---|---|---|---|
| Scene (the picture) | 1.72 | 1.44 | 1.00 | 0.92 |
| Takram clouds | 1.38 | 0 (baked) | 0 (baked) | 0 (baked) |
| Outlines (edge buffer and lines) | 0.65 | 0.61 | 0.06 | 0.05 |
| River reflection | 0.80 | 0 while still | 0 while still | 0 while still |
| The other passes | 1.41 | 1.77 | 1.80 | 1.85 |
| **Total, still** | **6.0** | **3.8** | **2.9** | **2.8** |
| **Total, moving** | **6.5** | **4.5** | **1.9** | **1.3** |
| Draw calls, still (most while moving) | 185-210 (270) | 124 (235) | 87 (132) | 81 (122) |
| Triangles, all passes | 2.9 M | 1.8 M | 1.1 M | 1.1 M |
| CPU a frame | 3.2 ms | 2.4 ms | 1.8 ms | 1.5 ms |

On 2026-12-28 the beams, the glow and the tone map became one pass, timed old against new, one run each (the frame's median at the window, the same card and size; Medium at a phone's 393×655, 3×):

| GPU time (ms) | Very High | High | (old) Low | Low | Medium |
|---|---|---|---|---|---|
| Before | 5.42 | 3.17 | 1.87 | 1.27 | 1.74 |
| After | 4.86 | 3.03 | 1.29 | 0.93 | 1.49 |
| Of it, the finish pass | 0.42 → 0.04 | 0.42 → 0.05 | 0.19 → 0.02 | 0.14 → 0.02 | 0.19 → 0.02 |

The page's own memory after loading went from 97 to 43 MB, a phone's first download from 22.7 to 6.3 MB.

The same day the vertex data was packed, the AO folded into the ink's draw and solid things drawn first, timed the same way (the
frame's median, one run each). This card gains little from them: they are for a phone's, whose memory is slow and shared.

| GPU time (ms), window / moving | Very High | High | Low | Medium |
|---|---|---|---|---|
| Before | 4.84 / 5.57 | 2.97 / 3.68 | 0.93 / 1.17 | 1.51 / 2.11 |
| After | 4.80 / 5.42 | 3.01 / 3.40 | 0.87 / 0.92 | 1.41 / 1.69 |

On Medium the vertex data on the card went from 95.6 to 64.1 MB, and what a frame's drawing steps read back
from memory, by the size of their targets, from 16.6 to 3.7 MB. Packing takes about 0.35 s of the load, won back by a
faster scoring of the reflection (`style/mirrorTrim.js`).

What that says:
- **Low and the old Low read higher standing still than moving.** The extra 1 to 1.6 ms is all in the glow pass and
  is the same in the version before these presets, timed back to back, so it is not their cost. Probably the
  graphics card slowing its clock when it has little to do (not proven).
- **Very High's clouds and full reflection are over a third of its frame.** High keeps the picture without them.
- Loading, three runs each on the dev server: the page's memory peaks at 845-919 MB on Very High and 904-912 MB on
  Low (977-1017 and 906-963 before the plants were stored small from the start).

## Seen parts

The camera only ever stands at a few shots, so what can be seen is known ahead of time: of the 784,000 triangles, leaves and blades of
High's scene, about 95,000 show from the seat and 121,000 from the window, on any screen and in any wind. The rest stands behind
something else. `stage/seenParts.js` draws only those (2026-12-28; the user: "make the solution alot smarter isntead of linear"),
so nothing had to be made simpler and the picture stays the same.

Measured 2026-12-28 on this PC, before and after:

| Medium, 393 x 655 at 3x | Room | Window |
| --- | --- | --- |
| Triangles a frame, all passes | 1.65 M to 0.37 M | 1.63 M to 0.39 M |
| Graphics card's time a frame, the middle one | 1.46 to 0.80 ms | 1.41 to 0.87 ms |

High went from 2.18 to 1.71 ms and 2.69 to 0.92 ms, Low from 0.96 to 0.51 and 0.87 to 0.52. Medium's vertex data on the card went from 64 to 42 MB.
Loading at a quarter of the PC's speed takes 0.2 s longer (20 s in all): sorting costs about 0.4 s there and packing less data gives some back.

On 2026-12-29 the way between the seat and the window and the river's mirror got lists of their own, and the shadow maps lost the colour picture nothing reads.
Before and after, one run each on this PC (the sum of the passes' medians):

| | Moving | Still, at the window | Textures and vertex data on the card |
| --- | --- | --- | --- |
| Medium, 393 x 655 at 3x | 1.20 M to 0.91 M triangles, 1.31 to 1.14 ms | the same (its mirror is kept) | 245 to 204 MB |
| Very High, 1920 x 1080 | 1.74 M to 1.33 M, 4.58 to 4.30 ms | 1.05 M to 0.88 M, 3.59 to 3.44 ms | 468 to 390 MB |

The timed run (`gpu-times.cjs`) shows one frame of about 67 ms at the start of the move, on every preset. It is the timing's own: with no timing the move has no such frame.

The same day Medium's move lost its corner shading (`ao: 'still'`, `post/ao.js`) and three in four of its river pictures (`MOVING_EVERY`,
`riverside/water.js`): the user saw the frame rate drop on the way back on an iPhone, where each frame draws over twice a still one.
On this PC the move went from 0.91 M to 0.68 M triangles and from 1.17 to 0.94 ms (the sum of the passes' medians; 0.86 still at the window).
One frame in 4 still draws the river's picture (up to 0.81 M). Not yet timed on an iPhone.

What changes no picture is on every preset (the user, 2026-12-29: "things that doesnt effect graphics but do help performance put it on all
levels"). Each setting was switched on Very High in still air, one at a time, and the pictures compared at the seat and the window at 1080p. Only
the river's fewer pictures left every pixel the same, so all presets have them now. The rest stays where it was, with the share of pixels that
changed by more than 4 of 256 levels: preview fabrics 6.9% (seat), half-size ambient occlusion 5.9% (seat), glow in fewer passes 3.8% (window),
half the reflection's triangles 0.8% (window), simpler far grass 0.2% (window). `ao: 'still'` is the same while still, but lightens the corners on the way.
While the camera moves (1080p, this PC, one run each): Very High 1.33 M to 1.15 M triangles and 4.34 to 4.10 ms, High 0.94 M to 0.84 M and 2.66 to 2.53 ms, Low 0.44 M to 0.41 M and 0.56 ms as before.

- **The lists** (`src/assets/readymade/seen-*.bin`) are made by `npm run ready-made -- seen` (`scripts/seen/record.mjs`, about 3 minutes). It draws
  the page's own scene with its own shaders, each pixel in the number of the part it shows (`partIds.js`), from the seat, the window, the fabrics' views
  and the ways between them, in still air, ordinary wind and the strongest the sliders allow, and with the curtains, garlands and fabrics there and gone. The
  last pictures test the lists: it prints how many pixels show a part not marked before (13 in a million or fewer from the shots, 46 on a leg of the way,
  which draws the shots' parts and the earlier legs' too, so it misses less).
- **Hairlines** (`scripts/seen/neighbours.mjs`): the thin edge of a board can fall between two rows of pixels in every picture and still light up on another screen. A long
  thin triangle beside one that shows is taken to show too. Without this, bright lines ran through the wooden wall.
- **What drifts is drawn whole** (the river's hyacinth, the loose leaves): it shows from new places all the time. Such a mesh's data is marked `DynamicDrawUsage`.
- **One list for each scene**, not each preset: Medium and High share one (`settings/quality.js` `sameScene`). With Graphics settings that change the trees,
  the grass or the models, in another theme, or from a script's own camera, everything is drawn as before.
- **A list that does not fit is not used.** Each mesh is known by its name, its number of parts and where they stand; if one of them is missing or has changed,
  or a shot has moved, the page draws everything, and the console says which: `[seen] {"sorted":0,"missing":[...]}`. Something added is drawn whole.
  What it cannot see: something taken away or moved that no list knows (a small or see-through mesh, a fabric), which uncovers what a list calls hidden.
- **The way between the seat and the window is known in four legs** (`stage/shotMove.js` `LEGS`): a leg draws what both shots show, and what shows
  more from that leg and those before it, from the shot that shows less of the mesh. The fabrics' views and the ways to them are one list, `elsewhere`.
- **The river's mirror has its own lists** (`mirror-*.bin`), made the same way through its own camera. `style/mirrorTrim.js` makes its cut first, as
  before, and then leaves out what never shows. They fit only the preset's own reflection settings (`sameMirror`); with others the river draws all its cut keeps.
- **The shadows get every part**: they are drawn from other places.

## What each setting does

The costs in these tables are from 2026-12-16, before the trees and the bridge changed.

### Screen
| Setting | Cost it saves | Look it changes |
|---|---|---|
| Resolution (540p / 720p / 1080p) | All per-pixel work. 720p saves ~1.7 ms on Very High. | Softer picture. |
| Anti-aliasing (Off / Auto / SMAA) | ~0.1 ms | Auto turns it off at 2× screens, where it only blurred. |
| Ambient occlusion (Off / Half / Only while still / Auto / Full) | Small | Soft dark corners in the room. Auto is half while moving and full when still; Only while still (Medium) fades them out while the camera moves. |
| Outlines (Off / Light / Full) | Off skips the edge buffer, ~1 ms | The ink lines. Light drops lines on the view outside. |

### Light and sky
| Setting | Cost | Look |
|---|---|---|
| Shadows (Low / High) | ~0 measured | Shadow sharpness. |
| Moving shadows (Off / On) | Shadow redraws each frame | Off: shadows stand still while the plants sway. |
| Clouds (Every frame / Kept while still / Baked) | Up to ~1.4 ms | Kept: plain sky while moving. Baked: a sky made ahead for each of the 5 times of day. |
| Sun rays (Off / On) | ~0.15 ms, one pass, half as often while still | The beams in the room's air. |
| Glow (Fine / Fewer passes) | 12 → 6 draws | Slightly coarser bloom. |

### River
| Setting | Cost | Look |
|---|---|---|
| River reflection (Every frame / Kept while still) | ~0.4 ms while still | Kept: drawn again only when the view or the light changes, so the trees' sway does not show in it. On one frame in 4 while the camera moves, with either. |
| Reflected trees, grass (sliders) | Triangles in the mirror draw | Fewer things in the river. |
| Reflection detail (slider) | Triangles | The insides and backs of clumps go first, solid pieces and tree trunks stay. 15% at the least. |

### Trees
One rule decides how a tree is drawn, on every preset: **where it stands in the window view**
(`riverside/treeView.js`, the user's graph of 2026-12-18: depth straight out against degrees to the
side, `research/tree-view/graph-user.png`). The trees inside the user's circle are left out. Every other Kuching tree and
oak bush is in a band round the middle of the view: best (the middle, nearest), second, third, worst
(deep or to the side); the stair and verge trees are the hero. A band behind is never finer than one in front.
Below full detail the leaves become fewer, bigger cards, spread evenly and pulled into their clumps
(`tree.js LOW_CARDS`); the trees in front keep the design's card size. At full detail (Very High) the groups change nothing: every tree is as designed.

| Setting | Cost | Look |
|---|---|---|
| Front tree | The hero's triangles | The big tree at the left stair, and the stair and verge trees. |
| Main group | The middle of the view | The best band. |
| Back group | Deep or to the side | The worst band; the two between step evenly from the main group. |

On every preset, branches too thin to see are left out, and trees past 100 m have a trunk and leaves only.

The plants never seen from the house (`riverside/unseenPlants.js`) are always left out, on every preset, from the view and the river (on Very High a crown behind the pink tree leaves a small gap of sky).

Two size rules are separate on purpose: the far rain trees' leaf clumps grow with distance
(`riverside/index.js FAR_LEAVES`, so far crowns do not go see-through), and each plant kind swaps to
its far model past its `switchAt` distance (the pedada's thinner crown; the Kuching trees never do).

### Grass
- **Grass detail:** Low draws the far blades with 2 triangles instead of 6.
- **Grass density:** fewer blades, with the rest drawn wider.

### Textures and models
- **Texture detail:** Low uses smaller textures and the preview fabrics. Medium has High's textures, and a fabric's photo comes when its view is opened: about 17 MB less to download at the start.
- **Model detail:** Low has fewer sides on the furniture's carving and the far railing, and no feet or caps on its posts.
- The vertex data is always stored small (`geometry/vertexFormats.js`), on every preset.

## Presets
The same on every device (the user, 2026-12-29: "presets shouldnt take into account devices.. Just Very High, High, medium Low"). The device only
picks the one a new visitor starts on (Load time). The numbers in this file from before that day are under today's names: Very High was
called High, High was Medium, Medium was the phones' own Medium and Low was Lightest. The old Low, between Low and Medium, is gone.

| | Low | Medium | High | Very High |
|---|---|---|---|---|
| For | Intel UHD 620 class | Phones, Iris Xe, M1 class | Older dedicated GPUs | Modern GPUs |
| Resolution | 540p | 720p | 1080p | 1080p |
| Anti-aliasing | Off | Off | Auto | Auto |
| Ambient occlusion | Off | Only while still | Half | Auto |
| Outlines | Off | Light | Light | Light |
| Clouds | Baked | Baked | Baked | Every frame |
| Sun rays | Off | On | On | On |
| Shadows / Moving shadows | Low / Off | High / Off | High / Off | High / On |
| Reflection | Kept | Kept | Kept | Every frame |
| Reflected trees and grass / detail | 50 / 15 | 100 / 50 | 100 / 50 | 100 / 100 |
| Front / Main / Back group | 70 / 35 / 0 | 100 / 75 / 75 | 100 / 75 / 75 | 100 / 100 / 100 |
| Grass detail / density | Low / 50 | Low / 100 | Low / 100 | High / 100 |
| Textures | Low | Medium | High | High |
| Models | Low | High | High | High |

Baked clouds limit the time of day to five hours, so only Very High has the free slider.
High and Very High are the design. Medium draws it on fewer pixels. Low trades some of the look for speed.

**Medium** (2026-12-26, made for phones) is High on fewer pixels. The trees, grass, shadows, lines and sun rays are High's (the rays cost 0.25 ms of the window's time below and 0.13 of the seat's; the user keeps them). The aim is 30 frames a second on an iPhone in Low Power Mode, which draws about 15 times slower than the RX 9070 (worked out from the frame rates on both). Graphics time at 5 pm on the RX 9070, a 393 x 655 page at 3x:

| | Window | Seat |
|---|---|---|
| Very High, what phones got before | 5.9 ms | 5.2 ms |
| Medium | 1.9 ms | 1.9 ms |

By the same factor that is about 27 ms a frame on that iPhone, under the 33 ms of 30 frames. Not yet tried on one.

## Load time
Local release build, Very High, RX 9070 (2026-12-23), from opening the page to the first picture:

| | Before | Now |
|---|---|---|
| First visit | 16.8 s | 7.3-8.0 s |
| First visit at 20 Mbps | 18.0 s | 8.8 s |
| Return visit | 6.2-7.0 s | 3.5-4.3 s |

Since 2026-12-24 the page opens at the window (`stage/windowFirst.js`). The loading screen takes everything: when the room is in too, it is drawn once from the seat and once from the window, so no first draw is left for later. Then the view is empty for 0.8 s, in the loading screen's colour; the window fades in with its curtains and the garden's bushes, then the far bank with its trees, then the river, then the sky (live clouds gather with it, the Clouds slider from 0 up). One push of wind rises, dies down to a calm (the same at every time of day: `wind/settings.js` `opening`; 5.5 s with the curtains coming to rest; 1 s for a visitor who presses something) and the camera moves to the seat, over 4.5 s (`stage/shotMove.js`). The fade lays the picture from before over the new one, so it needs no other shaders. First visits, Very High, 1080p, on the same PC:

| | Loading screen goes | Wind | Camera leaves the window | Longest stop after loading |
|---|---|---|---|---|
| Direct3D | 5.6-6.0 s | 10.4-10.8 s | 15.9-16.3 s | under 0.05 s |
| OpenGL | 13.1-14.0 s | 17.9-18.8 s | 23.4-24.3 s | 0.05 s |

The other presets take 6.1-6.4 s on Direct3D and 12.5-19 s on OpenGL (High the longest, 16.7-19 s). Return visits: 3.5-4.4 s on Direct3D; on OpenGL 3.8 s, but 12-15 s on some (cause not known; the versions before did the same). For its first 5 s or more after loading OpenGL draws an even 32 frames a second on every preset, with the page and the card nearly idle, then 60: the same in the version before, and a rest does not end it (cause not known).

**The preset for a new visitor** (`settings/device.js`): a phone starts on Medium, or on Low when its card's name says weak. It is not tested: with the card busy for a moment the test read 90 times too slow, and the pick is kept. Any other device: by the graphics card's name when that says enough (clearly weak: Low; clearly strong: Very High), else by a short drawing test (0.1-0.25 s here) against this PC's time for it: the best preset that should reach about 40 frames a second. The limits are an estimate until weaker devices are tried. Each draw of the test is blended with the one before: without that a phone's card may paint only the last of them, which is probably why iPhones were given High. The pick is kept in the browser; saved Graphics settings win.

**The frame rate's limit** (`stage/steady.js`, 2026-12-27): 30 on phones and tablets, 60 on computers, on every preset, or the nearest the screen shows evenly (144 Hz: 72, 165 Hz: 55, 75 and 90 Hz: every frame). A timed run (`perf`) has none.

**A steady 30** (`stage/steady.js`): a computer that misses a quarter of its frames at 60 is held at an even 30, and tries again after 30 s. When more than 1 in 100 frames takes over 45 ms, the next visit starts one preset lower (only for a preset picked for it, and not on a phone: those stay on Medium).

What made the difference:
- **Ready-made files** (`src/assets/readymade/`, about 3.5 MB, and 0.1 MB a sky): the far bank's grass, the pot plant's painted leaves, how the fabrics hang, a list of every shader per preset, what shows from the shots per scene (Seen parts), and the baked skies. `loadReadyMade.js` fetches them; anything late or missing is worked out as before. `?ready=off` loads without them.
- **Baked skies** (`post/bakedSkies.js`, `loadSkies.js`): one picture for each time of day, the page's own first and the rest after loading. Picking a time used to paint the sky on the visitor's card, 61 frames with 1.4 ms more each on the RX 9070; now it is laid in within one frame. Baked presets also no longer need the clouds' 3 MB of files, tables and shaders (High: 80 programs, 96 before). When the Clouds slider is moved off a time's own amount, or in another theme, the sky is painted here as before.
- **Shaders first** (`stage/shadersFirst.js`): all shaders start building at once, before the scene does. What the scene asks the graphics card is asked before that (`askFirst`), or each question waits for the shaders; so does a change of the canvas's size, so `stage/resolution.js` sets it first. Return visits gain from it too (Direct3D 3.2 s against 5.1 s, Vulkan 3.0 against 5.3).
- **No shader made twice.** 118 programs became 96. three makes another program when a mesh's attributes, layer's lights, fog or blending differ, so what is built ahead must match what is drawn: `stage/warmShaders.js` `waysDrawn` lists the ways each mesh is drawn, and a mesh whose model comes later has the model's attributes from the start (`riverside/bridge.js` `placeholder`).
- **No shader built again at its first draw** (Direct3D, through ANGLE): it does that for a shader with several outputs, drawn ahead of time unseen (`drawAhead`: the clouds' 1 s), and for bytes read as floats without `normalized` (the ink's `windCode` and `kind`, 0.7 s).
- **Nothing waits for a shader while the scene is built**: the painted shadows outside are drawn just before the first frame (`style/blend.js` `repaint`).
- **The bridge's paint** counts its loops to a uniform. With fixed counts Direct3D wrote out 864 hashes and took 5 s over that one shader. Since 2026-12-26 the strokes are painted once into a picture (`riverside/bridgeStrokes.js`): on every frame they had cost 0.27 ms of the RX 9070's time, the bridge now 0.06.
- **The bougainvillea's leaves** are painted once, not once per bush.
- **Built in pieces** (2026-12-28, `utils/breathe.js`): `createScene` hands the page back between pieces of work, so the loading bar keeps moving. What arrives in its own time (the fabrics, the bridge) waits for `built`. Everything is then sent to the graphics card in batches (`stage/sendToCard.js`), after waiting for the card to finish its shaders: sent sooner, the first piece held the page for a second. The batches draw the kept shadows with most of the scene hidden, so they are drawn again after. The longest stop of the page is 0.2-0.6 s (2.3-4.5 s before); the loading time is the same.

**Run `npm run ready-made` after changing a shader, a preset, a time of day, the clouds or the painted sky, the far bank's grass or ground, a fabric's place or the pot plant's paint, or after moving, adding, removing or reshaping anything in the scene, a shot or the wind (`-- seen`).** The tests catch stale grass, fabrics and paint, and skies whose hour or cloud amount moved. They do not catch stale shaders or seen lists: with `--q=debug=1` the console's `[shaders] started first` line should say `missed: 0`, and its `[seen]` line `missing: []`.

Nothing here is for one system. The lists hold the same text everywhere, and the loading screen goes when the graphics card says it is through with the first picture (`stage/cardDone.js`). OpenGL is slower because its driver builds one shader at a time, about 0.05 s each, and most again at their first real draw, another 0.05-0.4 s: about 10 s of the first visit for 96 shaders. Drawing them once with nothing real bound did not spare the second build. So only fewer shaders before the first picture makes it faster there: each is worth about 0.1 s.

What is left on Direct3D is building the scene (about 3 s of the page's own work) and the clouds' shaders. Takram's sky tables as files would add about 11 MB for almost no time.

Earlier, on the dev server:
From opening the page to the first picture, on the dev server (2026-12-22): 19-21 s on Very High, 17 s on Low. The goal is 6 s. On Very High about 4.6 s goes to building the scene on
the main thread; most of the rest is shaders compiling and takram's sky tables.

## Rules learned the hard way
- **Small leaves need their own small pictures.** Averaged down, a leaf's cut-out falls under the 0.5 cut and whole trees vanish in a small window. `vegetation/cutoutMips.js` keeps the leaf's share in every size.
- **A mesh joined after the wind is set up needs the ink's `windCode` attribute.** Without it, the outlines stand still while the leaves sway, which looks like a ghost. `wind/index.js patchOverrides` codes them.
- **Moving things stay out of the AO.** It is worked out once while the view is still, so a swaying vine leaves a grey copy.
- **Clouds are not laid over anything nearer than 40–80 m.** Takram works them out at quarter size and blends over frames, so they bled onto thin near leaves.
- **Every vertex attribute fills whole steps of 4 bytes.** ANGLE on D3D11 converts 1-byte attributes with itemSize 1 every draw, costing +2 ms GPU and +3 ms CPU, and on Metal (every iPhone) it makes a second copy of any other size. `geometry/vertexFormats.js` has the forms that do.
- **After the scene is packed, read an attribute with `getX` and its like, not from `array`.** A normal or a colour has four numbers and may be bytes, and a value that is the same all over is there once.
- **Joining near meshes into big ones costs GPU time,** because they cull less. Join far things freely, but near things only where materials truly match.
- **Kept shadows need the write-back quad drawn on both sides,** or they flicker every other frame.
- **Trust pass medians, not frame totals.** The GPU timer's frame total jumps 1–2 ms at random.

## How to measure
- `--q=debug=1` shows stats with the visitor's rendering settings. Add `&sway=off` to stop the wind.
The scripts are in `scripts/measure/`; its README has every option.
- **Per-pass GPU times:** `node scripts/measure/gpu-times.cjs out.json --gl=default --url=http://localhost:5174 --q=quality=veryHigh`
- **Window shot:** `node scripts/measure/window-shot.mjs out.png --q=quality=low` (takes `--w --h --dpr --t`).
- **Window shot with the wind on, as a visitor sees it:** `node scripts/measure/visitor-shot.mjs out.png`
- **Before/after pixel diff:** `node scripts/measure/diff.mjs a.png b.png diff.png`. Take the same shot twice first to see the noise: about 1.5% on Low, up to 6% on Very High (the clouds and the glow move between loads).
- **Triangles by pass and tree kind:** `node scripts/measure/triangles.mjs out.json --q=quality=veryHigh`
- **Memory:** `scripts/measure/memory.mjs`, `heap-snapshot.mjs`
