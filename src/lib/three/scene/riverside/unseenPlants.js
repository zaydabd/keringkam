// The outside plants never seen from inside the house, always left out on every preset (the user,
// 2026-12-18: "for remove hidden trees everywhere setting make sure that is the only thing.. so get
// rid of that setting and remove hidden trees indefinitely"; was the Remove hidden trees setting).
// One list (the tidy-up, 2026-12-18: these were two lists, removedPlants.js and hiddenPlants.js,
// with 14 plants in both). Each plant is marked:
//   'view'  left out of the view; the river keeps its copy
//   'gone', 'both'  left out of the whole scene, the view and the river
//
// 'view' and 'both', measured 2026-12-14 (research/hidden-trees/hidden.mjs, map
// research/hidden-trees/topdown.png): each copy taken out of the picture in turn, from 11 spots in the
// room (the seat, the window shot, standing and sitting at each window, the side window, the middle of
// the room), 7 directions each, a 90° lens at 768 px. These show 5 px or fewer from all of them (about
// 45 px at 1080p in the window shot). The trees are the ones the user marked on the map (2026-12-14:
// "get rid of the red with the ones i marked"); the bushes are all of them ("get rid of yellow").
// Their notes give the triangles at High.
// 'gone' and 'both', measured 2026-12-16 (research/uhd620/visible.mjs, map
// research/uhd620/trees-seen.png), from the same spots with every plant drawn: 0 px. Across the river
// those within 12 m of a copy that shows are kept, so the view's edges are not cut off (not on our
// side, our verge and bank: the user, 2026-12-16, "you still didnt get rid of the trees"; and "delete
// all trees not possible in view only keeping a small amount near the extreme edge of the view").
// At High a crown behind the pink trumpet tree leaves a small gap of sky and the river loses some
// reflections (window shot, 2026-12-18); the user chose to leave them out anyway.
// 2026-12-22: the bridge moved 10 m into the river; 7 bushes at its landing that now show were taken
// off the list (measured from the same spots).
// Later that day 177 entries whose plants had since been moved or deleted were taken off (our side's
// planting, the old shore row and meadow); they matched nothing, so the picture is the same.
// [plant id, x, z, mark]: where the copy stands (m), matched within 5 cm. Moving a listed plant
// means measuring it again and changing its place here: tests/unseenPlants.test.mjs fails when an
// entry has no plant (the plant would be drawn again, unnoticed).

export const UNSEEN_PLANTS = [
  ['kuchingTree', 96.2, -72.2, 'gone'], // rain tree (far bank plan)
  ['kuchingTree', 91.3, -67.0, 'gone'], // rain tree (far bank plan)
  ['oakBush', 101.8, -75.5, 'gone'], // far bank bush
  ['kuchingTree', 125.0, -95.6, 'gone'], // rain tree (far bank plan)
  ['kuchingTree', 132.4, -93.8, 'gone'], // rain tree (far bank plan)
  ['kuchingTree', 132.2, -100.9, 'gone'], // rain tree (far bank plan)
  ['oakBush', 60.3, -171.4, 'gone'], // far bank bush
  ['oakBush', 53.3, -171.8, 'gone'], // far bank bush
  ['oakBush', 50.8, -175.6, 'gone'], // far bank bush
  ['oakBush', 48.4, -179.4, 'gone'], // far bank bush
  ['oakBush', 47.1, -188.6, 'both'], // far bank bush; 5.1k
  ['oakBush', 72.8, -203.6, 'gone'], // far bank bush
  ['oakBush', 69.3, -207.3, 'gone'], // far bank bush
  ['oakBush', 65.6, -211.0, 'gone'], // far bank bush
  ['oakBush', 64.7, -215.4, 'gone'], // far bank bush
  ['oakBush', 66.8, -220.1, 'gone'], // far bank bush
  ['oakBush', 68.8, -224.6, 'gone'], // far bank bush
  ['oakBush', 70.7, -229.0, 'gone'], // far bank bush
  ['oakBush', 72.5, -233.3, 'gone'], // far bank bush
  ['oakBush', 72.0, -238.0, 'gone'], // far bank bush
  ['oakBush', 71.6, -242.9, 'gone'], // far bank bush
  ['oakBush', 71.1, -247.9, 'gone'], // far bank bush
  ['oakBush', 70.7, -253.2, 'gone'], // far bank bush
  ['bougainvillea', 36.1, -114.8, 'view'], // 2.3k
  ['bougainvillea', 16.34, -113.82, 'view'], // 2.3k
  ['bougainvillea', 31.28, -91.21, 'view'], // 2.3k
  ['bougainvillea', 42.62, -88.19, 'view'], // 2.3k
  ['oakBush', -17.6, -195.9, 'view'], // 5.4k
  ['oakBush', -12.6, -195.9, 'view'], // 5.4k
  ['oakBush', -17.6, -190.9, 'view'], // 5.1k
  ['oakBush', -12.6, -190.9, 'view'], // 5.1k
  ['oakBush', 7.4, -185.9, 'view'], // 5.1k
  ['oakBush', 12.4, -175.9, 'view'], // 5.1k
  ['oakBush', 2.4, -170.9, 'view'], // 5.4k
  ['oakBush', 7.4, -165.9, 'view'], // 5.4k
  ['oakBush', 22.4, -165.9, 'view'], // 5.1k
  ['oakBush', 7.4, -160.9, 'view'], // 5.1k
  ['oakBush', 19.4, -155.9, 'view'], // 5.4k
  ['oakBush', 17.05, -123.14, 'view'], // 5.4k
  ['oakBush', 17.47, -111.77, 'view'], // 5.4k
  ['oakBush', 36.76, -86.09, 'view'], // 5.4k
];

const at =
  (c) =>
  ([id, x, z]) =>
    id === c.plant.id && Math.abs(c.at[0] - x) < 0.05 && Math.abs(c.at[2] - z) < 0.05;
/** Whether a plant copy (vegetation/stylised.js copiesOf) leaves the whole scene. */
export const isGone = (c) => UNSEEN_PLANTS.some((e) => e[3] !== 'view' && at(c)(e));
/** The copies left out of the view, as [plant id, x, z] (vegetation/stylised.js `hidden`). */
export const HIDDEN_FROM_VIEW = UNSEEN_PLANTS.filter((e) => e[3] !== 'gone').map(([id, x, z]) => [id, x, z]);
