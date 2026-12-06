# Wind refactor plan (review item 6)

Status: **done, merged to main (2026-12-07).** Census before = after: same 123 moving parts, kinds,
numbers, attributes and shader text; only the ink's kind numbers (CODES) were renumbered, now built
from WIND_KINDS.

## The idea in one line

Everything that moves **says what it is** (a label, plus its own measurements and, if it wants,
its own numbers). The wind **does the moving**. A plant's own numbers win; anything it does not
set comes from the default for its type.

## What changes for you

Nothing on screen. Every plant, curtain, flag and fabric moves exactly as today. What changes:

- A new plant moves once its file adds a label: no edit to the wind.
- Moving a window or resizing a flag no longer quietly breaks its sway.
- Any plant can be tuned on its own (for example "pedada: stiffer branches") in its own file.
- The wind's numbers sit in one settings file, grouped by type.

## Today's problems (what the plan fixes)

| # | Problem | Where |
|---|---|---|
| A | The wind **guesses** what each part is by reading its shader code ("has a `corner`, so tree leaves") or its name ("nipah" + "rachis" = palm). Rename a mesh or change a shader and it silently stops moving. | `kindOf`, `roomKindOf` in `scene/wind.js` |
| B | All trees share one set of numbers; no plant can differ. | `WIND_LOOK.tree/shrub/palm` |
| C | The wind knows the **room's measurements** (curtain rod, tie-back, valance heights, side window, room walls), copied into its shader. | the curtain shader, `PLAN` imports |
| D | The wind knows the **flags' size** (width, droop) from the forecourt file. | `FORECOURT` import |
| E | The wind knows **where each fabric lies** and works out which parts rest and which hang (130 lines of fabric geometry). | `clothFreedom`, `pieceDistance`, `PLAN.fabrics` |
| F | Two lists must be kept in step by hand: the kinds, and the outline codes (`CODES`). | `CODES`, `MODE_OF` |
| G | One 1,063-line file; `applyWind` alone does five jobs in 245 lines; the shader is one 385-line block. | `scene/wind.js` |

## The labels

A label goes on a **material** (that is how the wind works today: one setting per material), as
`material.userData.wind = { kind, ...ownNumbers }`. One tiny shared helper sets it:

```js
// src/lib/three/windLabel.js (shared by vegetation/, house/, riverside/ and the wind)
export const WIND_KINDS = ['tree', 'treeLeaf', 'crown', 'shrub', 'shrubLeaf', 'palm', 'palmLeaf',
  'vine', 'vineLeaf', 'grass', 'curtain', 'valance', 'cloth', 'flag', 'banner', 'still'];
export function labelWind(material, kind, own = {}) { ... }   // checks the kind is real
```

The kind names are today's names, so the before/after check can compare them one to one.
`still` marks parts on purpose left still (the pots, the planters, the stand), so the warning
below only fires for parts someone forgot.

Room plants: the house hands its plants to the wind as "indoor" (as it does today). Their labels
still say tree/shrub/leaf; the wind turns them into the gentler `room` / `roomLeaf` numbers
because they are indoors. Same behaviour as today.

### Who labels what

| File (the maker) | Labels | Replaces today's guess |
|---|---|---|
| `vegetation/bark.js` | trunks and branches: `tree` | shader has `barkRep` |
| `vegetation/celFoliage.js` | leaf cards: `treeLeaf`; vine leaves: `vineLeaf`; grass: `grass` | shader has `corner` / `instanceAo` / `proxyNormal` |
| `vegetation/farTree.js` | far crown blobs: `crown` | shader has `ao` + `vWorld` |
| `vegetation/plants/bougainvillea.js` (+ `materials.js`, its edge pass) | stems: `shrub`; cards: `shrubLeaf` | name "bougainvillea" + "stems"; shader has `corner` + `kind` |
| garden bushes and hedge (`garden.js`, `bougainvilleaHedge.js`) | same as the bougainvillea | same |
| `vegetation/plants/nipah.js` | rachis: `palm`; fronds: `palmLeaf` | name "nipah" + "rachis"; shader has `outline` + `proxyNormal` |
| `vegetation/hangingVine.js`, `vineCurtain.js` | stems: `vine`; leaves: `vineLeaf` | names "hanging vine" / "vine curtain" |
| room plants (`stylised.js` and each potted plant) | stems `tree`/`shrub`, leaves `treeLeaf`/`shrubLeaf`; pots `still` | `roomKindOf` (anything in the room that is not a pot) |
| `scene/house/curtains.js` | sheer: `curtain` + its rod, tie-back, hem, side window; valance: `valance` + its top and hem | passed in by name, measurements from `PLAN` |
| `scene/house/fabricLoader.js` | each fabric: `cloth`, with how far each point hangs from where it rests (see below) | `clothFreedom` + `PLAN.fabrics` name lookup |
| `scene/riverside/index.js` / `forecourt.js` | flags: `flag` + width, height, droop | name "flag" + `FORECOURT` |
| `scene/riverside/bridge.js` | banners: `banner` | name "bridge-flags" |

### A plant's own numbers

Optional, in the plant's own file, next to its label. Example (not part of this change, every
plant keeps today's numbers):

```js
labelWind(barkMaterial, 'tree', { branch: 0.2 }); // pedada: stiffer branches than the default tree
```

The wind reads `{ ...defaultFor(kind), ...own }`.

## The fabrics (problem E)

Split by who knows what:

- **The fabric side** (`house/`, new `house/clothHang.js`, moved from the wind): for each point of
  a draped fabric, how far along the cloth it hangs from where it rests on its piece, and which
  side of the piece it is on. This is pure shape: the Dijkstra walk and `pieceDistance`, about 100
  lines, moved as they are.
- **The wind** keeps turning that into how far each point moves, with its cloth numbers
  (`cloth.window.move`, `reach`, `room.swing`, `most`): about 15 lines.

## The new wind folder

```
scene/wind/
  index.js     applyWind: wires the parts below together; same inputs and outputs as today
  settings.js  WIND_LOOK (all numbers, one block per type), windRise, and the kind tables,
               with the outline codes built from WIND_KINDS (fixes F)
  clock.js     the wind's strength over time: the sine, the slider's rise and fall, the springs,
               the history texture the shader reads, strengthAt() and way()
  movers.js    reads the labels, merges a plant's own numbers over the defaults, patches the
               materials, gives roots and branches, the outline codes, the untagged warning
  cloth.js     the fabric amounts (the 15 lines above) and addCloth
  shader/
    common.js  the shared GLSL: reading the wind at a place and time, springs, noise, turning
    plants.js  whole-plant bend, limbs and twigs, leaf cards, crowns, palm fronds
    vines.js   hanging vines and their leaves
    grass.js   the far bank's blades
    curtains.js the curtains and valances, from the curtain's own measurements (fixes C)
    cloth.js   the room's fabrics
    flags.js   the forecourt flags (from the flag's own size, fixes D) and the bridge's banners
    index.js   puts the pieces together into the vertex shader (today's patchVertex)
```

Who uses the wind does not change: `scene/index.js` calls `applyWind`, the Look panel uses
`windRise`, the leaf bits and sun dust read `strengthAt` / `way` / `window`. Only the import
paths change (`./wind.js` becomes `./wind/index.js`), and the comments in about 10 files that
mention `wind.js`.

## The warning

After the wind walks the scene, any mesh inside a plant, the curtains, the flags or the fabrics
whose material has **no label** stays still, and the console shows one line:
`[wind] no label, left still: <its name path>`. Parts left still on purpose say `still`.

## Order of work

1. **Census before.** Add a census to the wind's console stats: every moving part as
   `name path -> kind` and its numbers. Record it on today's code (`npm run shot` prints it).
   Take the before screenshots (seat, window, the plant previews) at a fixed clock.
2. **Labels, side by side.** Add the labels in every maker while the old guessing still runs,
   and have the wind compare the two for every part. Any mismatch is a console error. Fix until
   none.
3. **Switch.** The wind reads only the labels; remove `kindOf`, `roomKindOf` and the name checks.
4. **Hand over measurements.** Curtains, flags and fabrics pass their own measurements; remove
   the wind's `PLAN`, `FORECOURT` and `drape.js` imports. Move the fabric walk to
   `house/clothHang.js`.
5. **Split the file** into `scene/wind/` as above. Build the outline codes from `WIND_KINDS`.
6. **Census after** must equal the census before, part for part, number for number. Compare the
   generated shader text for each kind before and after (it should be the same apart from where
   numbers now come from). Tests, Svelte check, build, after screenshots (same view, same clock).
7. **Update** `scene/README.md`, the wind's notes and project memory; merge to main and push.

## How it is checked

| Check | Catches |
|---|---|
| Census before = after (every part, its kind and its numbers) | a part that stopped moving or moves as the wrong kind |
| Side-by-side compare in step 2 | a wrong label, before the guessing is removed |
| Shader text compare per kind | a curtain or flag measurement handed over wrong |
| Untagged warning | a part someone forgot to label |
| Tests, Svelte check, build | a broken import or file move |
| Before/after screenshots at a fixed clock | anything visible (motion itself differs frame to frame, so this is a sanity check, the census is the real check) |

## Not in this change

- No plant gets its own numbers yet (each keeps today's). That is the next step, plant by plant.
- No change to how the wind looks or feels, or to the Look panel.
- Item 7 (grouping the scene folder) waits.

## Time

About 60 to 75 minutes: labels in about 14 files, the fabric move, the split, and the checks.
