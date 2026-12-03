# Far bank planting plan: detail (draft for approval)

This turns the zone plan ([FAR-BANK-PLAN.md](FAR-BANK-PLAN.md)) into a planting plan, the way a
landscape architect's drawings go: a map with every plant on it, a planting list, the rules each
spot was checked against, and the build steps. The spots were worked out with the scene's own
ground, bridge and building shapes (a probe script; the scene is not changed yet).

**Fitted to the view from the house, and refitted to the moved bridge (2026-12-03).** Only what
the house shows gets planted. Each plant was projected into the window shot (looking ahead, and
turned fully left and right with the pointer) and the seat shot, and kept only if part of it falls
where the room's windows show the outside, clear of the walls, curtains and vines, and not behind
the Assembly. The seat shows almost none of the far bank (its windows look up at the bridge), so the
window shot decides. The bridge now crosses further down the river, and its far end lands on the
lawn left of the Assembly; the plan was worked out again on that ground.

![Planting map](planting-map.png)

From the window, with the new trees numbered (red crosses: trees taken out):

![Looking ahead](window-ahead.png)
![Looking right](window-right.png)

Every tree and its spot is in [planting-list.md](planting-list.md).

## 1. Totals

| | Trees | Bushes and beds |
|---|---|---|
| Planted today | 135 (72 seen from the window) | (bank grass and the stair planting) |
| Taken out | 2 | |
| Added | 24 | 68 |
| After | 157 | 68 |

## What the window shows

- The far bank is seen as a narrow band just above the river: the bridge's far landing and ramps,
  the stairs, the ground left of them, and the Assembly's left side and front. The Assembly itself
  is mostly behind the right curtain and the wall between the windows.
- The bank right of the stairs, close to the house, is outside the window's frame. So is most of
  the ground behind and right of the Assembly.
- 63 of today's 135 trees can't be seen from the window. They stay (see section 6).

## Changes for the moved bridge

- **Zone 6 bridge landing:** the landing is now longer and closer to the view, so 43 bushes line
  its low decks and ramps (was 22).
- **Zone 4 left grove:** 2 trees and 3 bushes; the bridge's new landing takes the rest of its
  ground.
- **Zone 1 view:** only 2 trees come out of the view to the Assembly (was 5); the others are now
  outside it or hidden.
- **Full crowns only:** the pink trumpet and the tall kapok read as bare from the house (you saw
  this by the stairs), so the plan uses rain trees and old kapoks only. The trumpets became rain
  trees and the backdrop's tall kapoks became old kapoks.

Per zone: stairs 3 flower beds; left grove 2 trees, 3 bushes; right grove 5 trees, 1 bush; apron
18 bushes, 1 tree; bridge landing 43 bushes; backdrop 8 trees; parkland 8 trees.

The zone notes below are the first draft's; where they differ, the list above wins.

## 2. Each zone

**Zone 1. Riverside walk.** No new trees. The shore trees inside the window view lose every other
tree (4 trees), so the building shows between the ones left. The rest of the row stays as it is.

**Zone 2. Stairs.** The two rain trees by the stairs stay. Add 4 flower beds (bougainvillea), 2 at
the top of each stair, 2.2 m either side of it, 31 m in from the water.

**Zone 3. Window view.** The white wedge on the map: from the window, 18° either side of the line to
the Assembly (it looks about 40° wide), from 60 m out to 60 m short of the building. No trees here.
4 trees standing in it today come out.

**Zone 4. Side groves.** Clumps placed just outside the wedge's edges, 7° clear of it:
- Left: a clump of 5 at 150 m from the window and a clump of 3 at 185 m. Only 3 of the 8 trees fit,
  because the bridge's low decks and the trees by the stairs already fill that ground. Those
  existing trees act as most of the left grove.
- Right: a clump of 3 (with the one pink trumpet) at 118 m and a clump of 5 at 155 m. All 8 fit.
- Clump shape: staggered, trunks 6 to 8 m apart, never in a line. The flowering tree goes on the
  side nearest the view, so it shows from the window.
- 3 bushes under each clump on its lawn side, 9 m from its middle.

**Zone 5. Building apron.** 42 bushes along the Assembly's base, 3 m out from it and 4.5 m apart,
over the half that faces the window, with a gap 22 m either side of the porch's middle. A pink
trumpet tree 20 m beyond each of the two side kiosks (2 trees).

**Zone 6. Bridge landing.** 22 bushes, 5 m apart, within 3.5 m of the ramps' low decks but not
under them, at least 17 m in from the water so they stay off the riverside walk.

**Zone 7. Backdrop.** 40 trees in a loose belt behind the Assembly as seen from the window, 75°
either side: an inner row 24 m out from the base and an outer row 35 m out, staggered, about 11 m
apart along the belt, with some gaps and uneven depth so it doesn't read as a ring. 27 tall
kapok (17 to 22 m) and 13 rain trees (10 to 14 m).

**Zone 8. Long left bank.** The trees planted earlier already make loose park clumps. Add clumps of
3, 5 and 7 every 38 m along the bank, alternating 38 m and 58 m in from the water: 17 trees fit
between the existing ones: 12 rain trees, 3 old kapok and 2 pedada.

## 3. Sizes used

| Plant | Height (m) | Crown (m) | Scene model |
|---|---|---|---|
| Rain tree | 10 to 14 | 9 | Kuching tree, rain-tree design |
| Old kapok | 10 to 14 | 8 | Kuching tree, old-kapok design |
| Tall kapok | 17 to 22 | 8 | Kuching tree, tall-kapok design |
| Pink trumpet | 7 to 9 | 6 | Kuching tree, trumpet design |
| Pedada | 7 to 10 | 5 | Pedada |
| Bush | 1.4 to 2 | 2.4 | Oak bush |
| Flower bed | 0.8 to 1.2 | 1.8 | Bougainvillea |

## 4. Rules every spot was checked against

A new tree is left out if it breaks any of these. The probe skipped 9 spots this way.
1. Not in the window view (zone 3).
2. Its crown doesn't reach the bridge's low decks.
3. At least half its crown plus 8 m from the Assembly's base.
4. At least 20 m in from the water, so off the riverside walk.
5. At least 6 m from any other tree's trunk.

## 5. Build steps

1. **Code the zones.** Replace the test layout (`riverside/landscapePlan.js`) with a far bank plan
   module: one config block with every number above, and one small function per zone that returns
   plant entries. The probe script becomes that module.
2. **Thin the view.** In `riverside/index.js`, after today's trees are placed, drop the 2 trees the
   plan takes out, then add the plan's plants.
3. **Name the plants.** New entries use the existing group names, so the scene draws the right
   models: `proposed: rain tree (...)` with the design's seed for the Kuching trees, `proposed:
   pedada (...)`, `proposed: bougainvillea (...)`. Add one line to `vegetation/stylised.js` so
   `proposed: bush (...)` draws the oak bush.
4. **Placeholders first.** `?layout=plan` shows the same entries as simple shapes. Send you a top
   view and the window view to approve. This also checks what this probe could not: a plant hidden
   behind another tree, the bridge or the top of the bank.
5. **Checks in the tests.** Add a test that fails if any tree breaks the 5 rules above.
6. **Speed.** 24 more detailed trees and 68 bushes. Measure the frame time and the draw calls
   before and after.
7. **Real trees.** Switch the placeholders to the detailed models. Check from the window, the
   street and above, then send before and after pictures.
8. **Merge** into main when you say "merge".

## 6. Choices for you

- The 63 trees planted today that the window can't see: keep them (default), or take them out to
  save drawing time.
- The 2 trees taken out of the view to the Assembly: the Assembly hardly shows from the window, so
  they could also stay.
- The window pictures are 1400 x 1000. A wider screen shows a little more at the sides.
