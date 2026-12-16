// The outside plants never seen from inside the house, taken out of the scene (the view and the
// river's reflection) on every setting (the user, 2026-12-16: "delete all trees not possible in view
// only keeping a small amount near the extreme edge of the view").
//
// Measured 2026-12-16 (research/uhd620/visible.mjs, map research/uhd620/trees-seen.png): each copy's
// most pixels from 11 spots in the room, 7 directions each, a 90° lens at 768 px, every plant drawn.
// These show 0 px from all of them; across the river those within 12 m of a copy that shows are
// kept, so the view's edges are not cut off (not on our side, our verge and bank: the user,
// 2026-12-16, of the bushes kept so there: "you still didnt get rid of the trees"). [plant id, x, z]: where the copy stands (m), matched within 5 cm.

export const REMOVED_PLANTS = [
  ['kuchingTree', -201.50, -362.64], // rain tree (meadow back)
  ['kuchingTree', -167.90, -360.50], // rain tree (meadow back)
  ['kuchingTree', -139.90, -350.40], // rain tree (meadow back)
  ['kuchingTree', -48.08, -269.52], // rain tree (meadow back)
  ['kuchingTree', -158.85, -285.16], // rain tree (shore row)
  ['pedada', 47.57, -61.35], // pedada (shore row)
  ['kuchingTree', 61.44, -22.59], // rain tree (shore row)
  ['kuchingTree', 66.45, -12.12], // rain tree (shore row)
  ['kuchingTree', 69.69, -4.85], // rain tree (shore row)
  ['kuchingTree', 73.30, 4.25], // rain tree (shore row)
  ['kuchingTree', 78.84, 14.41], // rain tree (shore row)
  ['kuchingTree', 82.98, 24.12], // rain tree (shore row)
  ['kuchingTree', 53.47, -66.58], // rain tree (shore row)
  ['kuchingTree', 68.09, -25.74], // rain tree (shore row)
  ['pedada', 72.28, -16.12], // pedada (shore row)
  ['kuchingTree', 77.10, -5.67], // rain tree (shore row)
  ['kuchingTree', 82.67, 5.95], // rain tree (shore row)
  ['kuchingTree', 88.11, 17.74], // rain tree (shore row)
  ['kuchingTree', 96.20, -72.20], // rain tree (far bank plan)
  ['kuchingTree', 91.30, -67.00], // rain tree (far bank plan)
  ['oakBush', 101.80, -75.50], // far bank bush
  ['kuchingTree', 125.00, -95.60], // rain tree (far bank plan)
  ['kuchingTree', 132.40, -93.80], // rain tree (far bank plan)
  ['kuchingTree', 132.20, -100.90], // rain tree (far bank plan)
  ['oakBush', 60.30, -171.40], // far bank bush
  ['oakBush', 53.30, -171.80], // far bank bush
  ['oakBush', 50.80, -175.60], // far bank bush
  ['oakBush', 48.40, -179.40], // far bank bush
  ['oakBush', 47.10, -188.60], // far bank bush
  ['oakBush', 72.80, -203.60], // far bank bush
  ['oakBush', 69.30, -207.30], // far bank bush
  ['oakBush', 65.60, -211.00], // far bank bush
  ['oakBush', 64.70, -215.40], // far bank bush
  ['oakBush', 66.80, -220.10], // far bank bush
  ['oakBush', 68.80, -224.60], // far bank bush
  ['oakBush', 70.70, -229.00], // far bank bush
  ['oakBush', 72.50, -233.30], // far bank bush
  ['oakBush', 72.00, -238.00], // far bank bush
  ['oakBush', 71.60, -242.90], // far bank bush
  ['oakBush', 71.10, -247.90], // far bank bush
  ['oakBush', 70.70, -253.20], // far bank bush
  ['kuchingTree', -152.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -140.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -128.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -116.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -104.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -92.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -80.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -68.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -44.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -20.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 40.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 52.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 64.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 76.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 88.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 100.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 112.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 124.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 136.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 148.00, -10.30], // rain tree (near verge)
  ['oakBush', -159.08, -8.14], // near bank shrub
  ['oakBush', -156.85, -7.80], // near bank shrub
  ['oakBush', -154.10, -7.83], // near bank shrub
  ['oakBush', -152.23, -7.92], // near bank shrub
  ['oakBush', -149.68, -8.59], // near bank shrub
  ['oakBush', -147.78, -8.53], // near bank shrub
  ['oakBush', -145.05, -8.53], // near bank shrub
  ['oakBush', -142.72, -8.36], // near bank shrub
  ['oakBush', -140.88, -8.37], // near bank shrub
  ['oakBush', -138.16, -8.16], // near bank shrub
  ['oakBush', -135.82, -8.04], // near bank shrub
  ['oakBush', -133.52, -8.09], // near bank shrub
  ['oakBush', -131.46, -8.46], // near bank shrub
  ['oakBush', -129.13, -8.27], // near bank shrub
  ['oakBush', -126.60, -8.20], // near bank shrub
  ['oakBush', -124.66, -8.45], // near bank shrub
  ['oakBush', -122.21, -7.95], // near bank shrub
  ['oakBush', -119.74, -7.92], // near bank shrub
  ['oakBush', -117.30, -8.03], // near bank shrub
  ['oakBush', -115.06, -8.42], // near bank shrub
  ['oakBush', -112.76, -8.32], // near bank shrub
  ['oakBush', -110.41, -8.43], // near bank shrub
  ['oakBush', -108.23, -8.57], // near bank shrub
  ['oakBush', -105.91, -7.99], // near bank shrub
  ['oakBush', -103.64, -8.52], // near bank shrub
  ['oakBush', -101.43, -8.23], // near bank shrub
  ['oakBush', -99.13, -7.81], // near bank shrub
  ['oakBush', -97.14, -7.94], // near bank shrub
  ['oakBush', -94.55, -7.79], // near bank shrub
  ['oakBush', -92.33, -8.21], // near bank shrub
  ['oakBush', -89.95, -8.27], // near bank shrub
  ['oakBush', -87.63, -8.19], // near bank shrub
  ['oakBush', -85.13, -8.36], // near bank shrub
  ['oakBush', -82.99, -8.49], // near bank shrub
  ['oakBush', -80.69, -8.60], // near bank shrub
  ['oakBush', -78.48, -8.46], // near bank shrub
  ['oakBush', -76.21, -8.07], // near bank shrub
  ['oakBush', -73.92, -8.36], // near bank shrub
  ['oakBush', -71.34, -8.26], // near bank shrub
  ['oakBush', -69.44, -7.78], // near bank shrub
  ['oakBush', -66.72, -8.11], // near bank shrub
  ['oakBush', -64.92, -8.10], // near bank shrub
  ['oakBush', -62.18, -8.54], // near bank shrub
  ['oakBush', -60.21, -7.85], // near bank shrub
  ['oakBush', -58.00, -8.09], // near bank shrub
  ['oakBush', -55.28, -7.99], // near bank shrub
  ['oakBush', -53.41, -8.22], // near bank shrub
  ['oakBush', -51.10, -8.05], // near bank shrub
  ['oakBush', -48.44, -8.30], // near bank shrub
  ['oakBush', -46.56, -8.54], // near bank shrub
  ['oakBush', -44.28, -8.29], // near bank shrub
  ['oakBush', -41.55, -8.29], // near bank shrub
  ['oakBush', -39.21, -8.31], // near bank shrub
  ['oakBush', -36.80, -8.59], // near bank shrub
  ['oakBush', -34.79, -8.61], // near bank shrub
  ['oakBush', -32.58, -7.82], // near bank shrub
  ['oakBush', -30.42, -7.87], // near bank shrub
  ['oakBush', -27.60, -8.40], // near bank shrub
  ['oakBush', -25.75, -8.32], // near bank shrub
  ['oakBush', -23.45, -8.31], // near bank shrub
  ['oakBush', -20.88, -8.43], // near bank shrub
  ['oakBush', -18.46, -8.05], // near bank shrub
  ['oakBush', -16.59, -8.50], // near bank shrub
  ['oakBush', -14.27, -7.93], // near bank shrub
  ['oakBush', -11.81, -8.49], // near bank shrub
  ['oakBush', -2.84, -8.23], // near bank shrub
  ['oakBush', -0.37, -8.47], // near bank shrub
  ['oakBush', 6.47, -8.32], // near bank shrub
  ['oakBush', 11.42, -8.14], // near bank shrub
  ['oakBush', 13.75, -8.10], // near bank shrub
  ['oakBush', 15.72, -8.44], // near bank shrub
  ['oakBush', 20.20, -8.16], // near bank shrub
  ['oakBush', 22.84, -7.94], // near bank shrub
  ['oakBush', 25.21, -8.24], // near bank shrub
  ['oakBush', 29.66, -7.89], // near bank shrub
  ['oakBush', 32.11, -7.85], // near bank shrub
  ['oakBush', 34.34, -8.27], // near bank shrub
  ['oakBush', 38.75, -8.06], // near bank shrub
  ['oakBush', 41.11, -7.89], // near bank shrub
  ['oakBush', 43.15, -8.12], // near bank shrub
  ['oakBush', 48.25, -7.97], // near bank shrub
  ['oakBush', 50.31, -7.85], // near bank shrub
  ['oakBush', 52.87, -8.16], // near bank shrub
  ['oakBush', 57.44, -8.00], // near bank shrub
  ['oakBush', 59.36, -8.18], // near bank shrub
  ['oakBush', 61.85, -8.57], // near bank shrub
  ['oakBush', 66.10, -7.78], // near bank shrub
  ['oakBush', 68.56, -8.35], // near bank shrub
  ['oakBush', 70.98, -8.58], // near bank shrub
  ['oakBush', 75.46, -7.95], // near bank shrub
  ['oakBush', 78.01, -8.10], // near bank shrub
  ['oakBush', 80.25, -8.35], // near bank shrub
  ['oakBush', 85.02, -7.94], // near bank shrub
  ['oakBush', 86.82, -8.20], // near bank shrub
  ['oakBush', 89.48, -8.08], // near bank shrub
  ['oakBush', 93.75, -7.81], // near bank shrub
  ['oakBush', 96.10, -8.02], // near bank shrub
  ['oakBush', 98.85, -8.24], // near bank shrub
  ['oakBush', 103.11, -8.16], // near bank shrub
  ['oakBush', 105.51, -8.09], // near bank shrub
  ['oakBush', 108.00, -7.83], // near bank shrub
  ['oakBush', 112.35, -8.44], // near bank shrub
  ['oakBush', 114.92, -8.45], // near bank shrub
  ['oakBush', 116.75, -8.33], // near bank shrub
  ['oakBush', 121.67, -8.45], // near bank shrub
  ['oakBush', 123.76, -8.14], // near bank shrub
  ['oakBush', 125.94, -8.44], // near bank shrub
  ['oakBush', 130.65, -8.15], // near bank shrub
  ['oakBush', 133.02, -8.40], // near bank shrub
  ['oakBush', 135.45, -8.11], // near bank shrub
  ['oakBush', 140.16, -8.01], // near bank shrub
  ['oakBush', 142.44, -8.10], // near bank shrub
  ['oakBush', 144.62, -8.07], // near bank shrub
  ['oakBush', 149.37, -8.03], // near bank shrub
  ['oakBush', 151.44, -8.06], // near bank shrub
  ['oakBush', 153.60, -7.94], // near bank shrub
  ['oakBush', 158.48, -8.41], // near bank shrub
  // The user's red loops on the groups map (2026-12-16, research/uhd620/zones.json): deleted too.
  ['kuchingTree', 51.85, -49.86], // rain tree (shore row)
  ['kuchingTree', 54.75, -42.13], // rain tree (shore row)
  ['kuchingTree', 58.90, -29.67], // rain tree (shore row)
  ['kuchingTree', 57.69, -52.05], // rain tree (shore row)
  ['kuchingTree', 61.72, -41.16], // rain tree (shore row)
  ['kuchingTree', -56.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -32.00, -10.30], // rain tree (near verge)
  ['kuchingTree', -8.00, -10.30], // rain tree (near verge)
  ['kuchingTree', 28.00, -10.30], // rain tree (near verge)
  ['oakBush', -9.55, -7.98], // near bank shrub
  ['oakBush', -7.35, -8.17], // near bank shrub
  ['oakBush', -4.90, -8.48], // near bank shrub
];

/** Whether a plant copy (vegetation/stylised.js copiesOf) is one of the removed. */
export const isRemoved = (c) => REMOVED_PLANTS.some(([id, x, z]) => id === c.plant.id && Math.abs(c.at[0] - x) < 0.05 && Math.abs(c.at[2] - z) < 0.05);
