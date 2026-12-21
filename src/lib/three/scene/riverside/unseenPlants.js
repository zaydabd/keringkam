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
// [plant id, x, z, mark]: where the copy stands (m), matched within 5 cm.

export const UNSEEN_PLANTS = [
  ['kuchingTree', -201.5, -362.64, 'gone'], // rain tree (meadow back)
  ['kuchingTree', -167.9, -360.5, 'gone'], // rain tree (meadow back)
  ['kuchingTree', -139.9, -350.4, 'gone'], // rain tree (meadow back)
  ['kuchingTree', -48.08, -269.52, 'gone'], // rain tree (meadow back)
  ['kuchingTree', -158.85, -285.16, 'gone'], // rain tree (shore row)
  ['pedada', 47.57, -61.35, 'gone'], // pedada (shore row)
  ['kuchingTree', 61.44, -22.59, 'gone'], // rain tree (shore row)
  ['kuchingTree', 66.45, -12.12, 'gone'], // rain tree (shore row)
  ['kuchingTree', 69.69, -4.85, 'gone'], // rain tree (shore row)
  ['kuchingTree', 73.3, 4.25, 'gone'], // rain tree (shore row)
  ['kuchingTree', 78.84, 14.41, 'gone'], // rain tree (shore row)
  ['kuchingTree', 82.98, 24.12, 'gone'], // rain tree (shore row)
  ['kuchingTree', 53.47, -66.58, 'gone'], // rain tree (shore row)
  ['kuchingTree', 68.09, -25.74, 'gone'], // rain tree (shore row)
  ['pedada', 72.28, -16.12, 'gone'], // pedada (shore row)
  ['kuchingTree', 77.1, -5.67, 'gone'], // rain tree (shore row)
  ['kuchingTree', 82.67, 5.95, 'gone'], // rain tree (shore row)
  ['kuchingTree', 88.11, 17.74, 'gone'], // rain tree (shore row)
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
  ['kuchingTree', -152.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -140.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -128.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -116.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -104.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -92.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -80.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -68.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -44.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -20.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 40.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 52.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 64.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 76.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 88.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 100.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 112.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 124.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 136.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 148.0, -10.3, 'gone'], // rain tree (near verge)
  ['oakBush', -159.08, -8.14, 'gone'], // near bank shrub
  ['oakBush', -156.85, -7.8, 'gone'], // near bank shrub
  ['oakBush', -154.1, -7.83, 'gone'], // near bank shrub
  ['oakBush', -152.23, -7.92, 'gone'], // near bank shrub
  ['oakBush', -149.68, -8.59, 'gone'], // near bank shrub
  ['oakBush', -147.78, -8.53, 'gone'], // near bank shrub
  ['oakBush', -145.05, -8.53, 'gone'], // near bank shrub
  ['oakBush', -142.72, -8.36, 'gone'], // near bank shrub
  ['oakBush', -140.88, -8.37, 'gone'], // near bank shrub
  ['oakBush', -138.16, -8.16, 'gone'], // near bank shrub
  ['oakBush', -135.82, -8.04, 'gone'], // near bank shrub
  ['oakBush', -133.52, -8.09, 'gone'], // near bank shrub
  ['oakBush', -131.46, -8.46, 'gone'], // near bank shrub
  ['oakBush', -129.13, -8.27, 'gone'], // near bank shrub
  ['oakBush', -126.6, -8.2, 'gone'], // near bank shrub
  ['oakBush', -124.66, -8.45, 'gone'], // near bank shrub
  ['oakBush', -122.21, -7.95, 'gone'], // near bank shrub
  ['oakBush', -119.74, -7.92, 'gone'], // near bank shrub
  ['oakBush', -117.3, -8.03, 'gone'], // near bank shrub
  ['oakBush', -115.06, -8.42, 'gone'], // near bank shrub
  ['oakBush', -112.76, -8.32, 'gone'], // near bank shrub
  ['oakBush', -110.41, -8.43, 'gone'], // near bank shrub
  ['oakBush', -108.23, -8.57, 'gone'], // near bank shrub
  ['oakBush', -105.91, -7.99, 'gone'], // near bank shrub
  ['oakBush', -103.64, -8.52, 'gone'], // near bank shrub
  ['oakBush', -101.43, -8.23, 'gone'], // near bank shrub
  ['oakBush', -99.13, -7.81, 'gone'], // near bank shrub
  ['oakBush', -97.14, -7.94, 'gone'], // near bank shrub
  ['oakBush', -94.55, -7.79, 'gone'], // near bank shrub
  ['oakBush', -92.33, -8.21, 'gone'], // near bank shrub
  ['oakBush', -89.95, -8.27, 'gone'], // near bank shrub
  ['oakBush', -87.63, -8.19, 'gone'], // near bank shrub
  ['oakBush', -85.13, -8.36, 'gone'], // near bank shrub
  ['oakBush', -82.99, -8.49, 'gone'], // near bank shrub
  ['oakBush', -80.69, -8.6, 'gone'], // near bank shrub
  ['oakBush', -78.48, -8.46, 'gone'], // near bank shrub
  ['oakBush', -76.21, -8.07, 'gone'], // near bank shrub
  ['oakBush', -73.92, -8.36, 'gone'], // near bank shrub
  ['oakBush', -71.34, -8.26, 'gone'], // near bank shrub
  ['oakBush', -69.44, -7.78, 'gone'], // near bank shrub
  ['oakBush', -66.72, -8.11, 'gone'], // near bank shrub
  ['oakBush', -64.92, -8.1, 'gone'], // near bank shrub
  ['oakBush', -62.18, -8.54, 'gone'], // near bank shrub
  ['oakBush', -60.21, -7.85, 'gone'], // near bank shrub
  ['oakBush', -58.0, -8.09, 'both'], // near bank shrub; 3.6k
  ['oakBush', -55.28, -7.99, 'gone'], // near bank shrub
  ['oakBush', -53.41, -8.22, 'both'], // near bank shrub; 3.8k
  ['oakBush', -51.1, -8.05, 'both'], // near bank shrub; 5.4k
  ['oakBush', -48.44, -8.3, 'both'], // near bank shrub; 5.1k
  ['oakBush', -46.56, -8.54, 'both'], // near bank shrub; 3.6k
  ['oakBush', -44.28, -8.29, 'gone'], // near bank shrub
  ['oakBush', -41.55, -8.29, 'both'], // near bank shrub; 3.8k
  ['oakBush', -39.21, -8.31, 'both'], // near bank shrub; 5.4k
  ['oakBush', -36.8, -8.59, 'both'], // near bank shrub; 5.1k
  ['oakBush', -34.79, -8.61, 'gone'], // near bank shrub
  ['oakBush', -32.58, -7.82, 'gone'], // near bank shrub
  ['oakBush', -30.42, -7.87, 'both'], // near bank shrub; 3.8k
  ['oakBush', -27.6, -8.4, 'both'], // near bank shrub; 5.4k
  ['oakBush', -25.75, -8.32, 'both'], // near bank shrub; 5.1k
  ['oakBush', -23.45, -8.31, 'gone'], // near bank shrub
  ['oakBush', -20.88, -8.43, 'gone'], // near bank shrub
  ['oakBush', -18.46, -8.05, 'gone'], // near bank shrub
  ['oakBush', -16.59, -8.5, 'both'], // near bank shrub; 5.4k
  ['oakBush', -14.27, -7.93, 'both'], // near bank shrub; 5.1k
  ['oakBush', -11.81, -8.49, 'gone'], // near bank shrub
  ['oakBush', -2.84, -8.23, 'gone'], // near bank shrub
  ['oakBush', -0.37, -8.47, 'gone'], // near bank shrub
  ['oakBush', 6.47, -8.32, 'gone'], // near bank shrub
  ['oakBush', 11.42, -8.14, 'gone'], // near bank shrub
  ['oakBush', 13.75, -8.1, 'gone'], // near bank shrub
  ['oakBush', 15.72, -8.44, 'gone'], // near bank shrub
  ['oakBush', 20.2, -8.16, 'gone'], // near bank shrub
  ['oakBush', 22.84, -7.94, 'gone'], // near bank shrub
  ['oakBush', 25.21, -8.24, 'gone'], // near bank shrub
  ['oakBush', 29.66, -7.89, 'gone'], // near bank shrub
  ['oakBush', 32.11, -7.85, 'gone'], // near bank shrub
  ['oakBush', 34.34, -8.27, 'gone'], // near bank shrub
  ['oakBush', 38.75, -8.06, 'gone'], // near bank shrub
  ['oakBush', 41.11, -7.89, 'gone'], // near bank shrub
  ['oakBush', 43.15, -8.12, 'gone'], // near bank shrub
  ['oakBush', 48.25, -7.97, 'gone'], // near bank shrub
  ['oakBush', 50.31, -7.85, 'gone'], // near bank shrub
  ['oakBush', 52.87, -8.16, 'gone'], // near bank shrub
  ['oakBush', 57.44, -8.0, 'gone'], // near bank shrub
  ['oakBush', 59.36, -8.18, 'gone'], // near bank shrub
  ['oakBush', 61.85, -8.57, 'gone'], // near bank shrub
  ['oakBush', 66.1, -7.78, 'gone'], // near bank shrub
  ['oakBush', 68.56, -8.35, 'gone'], // near bank shrub
  ['oakBush', 70.98, -8.58, 'gone'], // near bank shrub
  ['oakBush', 75.46, -7.95, 'gone'], // near bank shrub
  ['oakBush', 78.01, -8.1, 'gone'], // near bank shrub
  ['oakBush', 80.25, -8.35, 'gone'], // near bank shrub
  ['oakBush', 85.02, -7.94, 'gone'], // near bank shrub
  ['oakBush', 86.82, -8.2, 'gone'], // near bank shrub
  ['oakBush', 89.48, -8.08, 'gone'], // near bank shrub
  ['oakBush', 93.75, -7.81, 'gone'], // near bank shrub
  ['oakBush', 96.1, -8.02, 'gone'], // near bank shrub
  ['oakBush', 98.85, -8.24, 'gone'], // near bank shrub
  ['oakBush', 103.11, -8.16, 'gone'], // near bank shrub
  ['oakBush', 105.51, -8.09, 'gone'], // near bank shrub
  ['oakBush', 108.0, -7.83, 'gone'], // near bank shrub
  ['oakBush', 112.35, -8.44, 'gone'], // near bank shrub
  ['oakBush', 114.92, -8.45, 'gone'], // near bank shrub
  ['oakBush', 116.75, -8.33, 'gone'], // near bank shrub
  ['oakBush', 121.67, -8.45, 'gone'], // near bank shrub
  ['oakBush', 123.76, -8.14, 'gone'], // near bank shrub
  ['oakBush', 125.94, -8.44, 'gone'], // near bank shrub
  ['oakBush', 130.65, -8.15, 'gone'], // near bank shrub
  ['oakBush', 133.02, -8.4, 'gone'], // near bank shrub
  ['oakBush', 135.45, -8.11, 'gone'], // near bank shrub
  ['oakBush', 140.16, -8.01, 'gone'], // near bank shrub
  ['oakBush', 142.44, -8.1, 'gone'], // near bank shrub
  ['oakBush', 144.62, -8.07, 'gone'], // near bank shrub
  ['oakBush', 149.37, -8.03, 'gone'], // near bank shrub
  ['oakBush', 151.44, -8.06, 'gone'], // near bank shrub
  ['oakBush', 153.6, -7.94, 'gone'], // near bank shrub
  ['oakBush', 158.48, -8.41, 'gone'], // near bank shrub
  ['kuchingTree', 51.85, -49.86, 'gone'], // rain tree (shore row)
  ['kuchingTree', 54.75, -42.13, 'gone'], // rain tree (shore row)
  ['kuchingTree', 58.9, -29.67, 'gone'], // rain tree (shore row)
  ['kuchingTree', 57.69, -52.05, 'gone'], // rain tree (shore row)
  ['kuchingTree', 61.72, -41.16, 'gone'], // rain tree (shore row)
  ['kuchingTree', -56.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -32.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', -8.0, -10.3, 'gone'], // rain tree (near verge)
  ['kuchingTree', 28.0, -10.3, 'gone'], // rain tree (near verge)
  ['oakBush', -9.55, -7.98, 'gone'], // near bank shrub
  ['oakBush', -7.35, -8.17, 'gone'], // near bank shrub
  ['oakBush', -4.9, -8.48, 'gone'], // near bank shrub
  ['kuchingTree', -212.44, -351.63, 'view'], // 3.8k
  ['kuchingTree', -178.26, -331.78, 'view'], // 4.1k
  ['kuchingTree', -166.71, -308.78, 'view'], // 3.8k
  ['kuchingTree', -159.45, -305.51, 'view'], // 35.4k
  ['kuchingTree', -151.17, -305.59, 'view'], // 3.8k
  ['kuchingTree', -143.91, -306.63, 'view'], // 3.6k
  ['kuchingTree', -106.31, -290.12, 'view'], // 3.6k
  ['kuchingTree', -34.35, -230.96, 'view'], // 38k
  ['pedada', -167.59, -291.15, 'view'], // 3.8k
  ['pedada', -160.68, -292.66, 'view'], // 4k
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
  ['oakBush', -7.6, -165.9, 'view'], // 5.4k
  ['oakBush', 2.4, -165.9, 'view'], // 5.1k
  ['oakBush', 7.4, -165.9, 'view'], // 5.4k
  ['oakBush', 22.4, -165.9, 'view'], // 5.1k
  ['oakBush', -7.6, -160.9, 'view'], // 5.1k
  ['oakBush', -2.6, -160.9, 'view'], // 5.4k
  ['oakBush', 7.4, -160.9, 'view'], // 5.1k
  ['oakBush', -2.6, -155.9, 'view'], // 5.1k
  ['oakBush', 12.4, -155.9, 'view'], // 5.4k
  ['oakBush', 2.4, -145.9, 'view'], // 5.4k
  ['oakBush', 7.4, -140.9, 'view'], // 5.4k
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
