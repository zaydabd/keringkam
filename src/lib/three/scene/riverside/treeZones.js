// The outside plants' detail groups, from the user's loops on the top-down map (2026-12-16:
// "green is good detail ... light brown is worse detail, dark brown is second worse detail, blue is
// second best detail"; research/uhd620/zones.json, tree-groups.png). The Graphics panel's tree detail
// (vegetation/stylised.js setTrees `zones`) sets each group's detail; nearer groups are never coarser.
// [plant id, x, z, zone]: where the copy stands (m), matched within 5 cm. The few just outside a loop took the nearest copy's group.

export const ZONES = ['hero', 'best', 'second', 'third', 'worst'];

export const TREE_ZONES = [
  ['kuchingTree', -223.25, -346.30, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -212.44, -351.63, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -211.17, -337.96, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -189.51, -333.35, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -190.49, -321.17, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -178.26, -331.78, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -166.71, -308.78, 'third'], // rain tree (meadow line)
  ['kuchingTree', -159.45, -305.51, 'third'], // rain tree (meadow line)
  ['kuchingTree', -151.17, -305.59, 'third'], // rain tree (meadow line)
  ['kuchingTree', -143.91, -306.63, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -140.80, -299.62, 'third'], // rain tree (meadow line)
  ['kuchingTree', -126.60, -291.06, 'third'], // rain tree (meadow line)
  ['kuchingTree', -119.42, -293.35, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -113.72, -292.75, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -106.31, -290.12, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -90.59, -274.32, 'third'], // rain tree (meadow line)
  ['kuchingTree', -86.36, -267.42, 'third'], // rain tree (meadow line)
  ['kuchingTree', -75.82, -269.33, 'third'], // rain tree (meadow line)
  ['kuchingTree', -69.87, -265.36, 'third'], // rain tree (meadow line)
  ['kuchingTree', -60.58, -243.13, 'third'], // rain tree (meadow line)
  ['kuchingTree', -45.05, -248.07, 'worst'], // rain tree (meadow line)
  ['kuchingTree', -47.16, -231.05, 'second'], // rain tree (meadow line)
  ['kuchingTree', -34.35, -230.96, 'second'], // rain tree (meadow line)
  ['kuchingTree', -16.63, -209.24, 'second'], // rain tree (meadow line)
  ['kuchingTree', -4.91, -199.68, 'second'], // rain tree (meadow line)
  ['kuchingTree', 8.23, -192.11, 'best'], // rain tree (meadow line)
  ['kuchingTree', 16.20, -167.02, 'best'], // rain tree (meadow line)
  ['kuchingTree', 30.90, -155.27, 'best'], // rain tree (meadow line)
  ['kuchingTree', -189.69, -351.90, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -162.67, -339.61, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -137.56, -324.19, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -124.99, -314.32, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -98.22, -328.95, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -99.54, -304.24, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -86.03, -292.49, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -69.87, -288.78, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -59.29, -281.09, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -35.52, -260.86, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -5.02, -269.14, 'worst'], // rain tree (meadow back)
  ['kuchingTree', -5.66, -230.53, 'worst'], // rain tree (meadow back)
  ['kuchingTree', 20.37, -213.60, 'second'], // rain tree (meadow back)
  ['kuchingTree', 23.41, -184.26, 'best'], // rain tree (meadow back)
  ['pedada', -203.95, -309.52, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -197.00, -311.46, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -185.61, -307.32, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -183.35, -300.70, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -167.59, -291.15, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -160.68, -292.66, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -142.58, -279.83, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -137.52, -277.92, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -117.00, -266.10, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -112.34, -263.29, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -102.55, -250.06, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -94.93, -252.14, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -82.45, -238.19, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -77.60, -235.46, 'third'], // pedada (Sonneratia caseolaris)
  ['pedada', -53.17, -223.88, 'second'], // pedada (Sonneratia caseolaris)
  ['pedada', -48.64, -219.21, 'second'], // pedada (Sonneratia caseolaris)
  ['pedada', -31.79, -192.13, 'second'], // pedada (Sonneratia caseolaris)
  ['pedada', -21.30, -188.83, 'second'], // pedada (Sonneratia caseolaris)
  ['bougainvillea', 16.34, -113.82, 'best'], // step planting (bougainvillea)
  ['bougainvillea', 33.77, -87.55, 'best'], // step planting (bougainvillea)
  ['oakBush', 17.47, -111.77, 'best'], // step planting (oak bush)
  ['oakBush', 32.20, -89.25, 'best'], // step planting (oak bush)
  ['bougainvillea', 18.90, -110.13, 'best'], // step planting (bougainvillea)
  ['bougainvillea', 31.28, -91.21, 'best'], // step planting (bougainvillea)
  ['oakBush', 16.40, -117.25, 'best'], // step planting (oak bush)
  ['oakBush', 36.76, -86.09, 'best'], // step planting (oak bush)
  ['bougainvillea', 15.77, -119.82, 'best'], // step planting (bougainvillea)
  ['bougainvillea', 39.03, -84.44, 'best'], // step planting (bougainvillea)
  ['oakBush', 18.89, -119.40, 'best'], // step planting (oak bush)
  ['oakBush', 39.46, -87.23, 'best'], // step planting (oak bush)
  ['oakBush', 17.05, -123.14, 'best'], // step planting (oak bush)
  ['oakBush', 42.46, -83.80, 'best'], // step planting (oak bush)
  ['bougainvillea', 20.74, -121.56, 'best'], // step planting (bougainvillea)
  ['bougainvillea', 42.62, -88.19, 'best'], // step planting (bougainvillea)
  ['oakBush', 21.21, -124.76, 'best'], // step planting (oak bush)
  ['oakBush', 45.62, -86.84, 'best'], // step planting (oak bush)
  ['bougainvillea', 24.39, -122.56, 'best'], // step planting (bougainvillea)
  ['bougainvillea', 44.99, -91.11, 'best'], // step planting (bougainvillea)
  ['kuchingTree', -60.19, -216.83, 'second'], // rain tree (street)
  ['kuchingTree', -47.51, -205.68, 'second'], // rain tree (street)
  ['kuchingTree', -34.55, -190.96, 'second'], // rain tree (street)
  ['kuchingTree', -21.94, -171.45, 'best'], // rain tree (street)
  ['kuchingTree', 15.16, -127.31, 'best'], // rain tree (by the stairs)
  ['kuchingTree', 15.89, -135.71, 'hero'], // the big rain tree in front at the left stair (the user, 2026-12-16: "that one tree that is right in front keep at 70") // rain tree (by the stairs)
  ['kuchingTree', 23.39, -129.85, 'best'], // rain tree (by the stairs)
  ['kuchingTree', 11.97, -138.90, 'best'], // rain tree (by the stairs)
  ['kuchingTree', 20.99, -141.51, 'best'], // rain tree (by the stairs)
  ['kuchingTree', 25.34, -149.49, 'best'], // rain tree (by the stairs)
  ['kuchingTree', 27.06, -137.44, 'best'], // rain tree (by the stairs)
  ['kuchingTree', -226.95, -323.78, 'third'], // rain tree (shore row)
  ['kuchingTree', -220.70, -320.19, 'third'], // rain tree (shore row)
  ['kuchingTree', -215.36, -317.60, 'third'], // rain tree (shore row)
  ['kuchingTree', -208.27, -313.09, 'third'], // rain tree (shore row)
  ['kuchingTree', -199.71, -308.79, 'third'], // rain tree (shore row)
  ['kuchingTree', -196.27, -306.31, 'third'], // rain tree (shore row)
  ['kuchingTree', -189.30, -303.24, 'third'], // rain tree (shore row)
  ['kuchingTree', -177.21, -296.11, 'third'], // rain tree (shore row)
  ['kuchingTree', -171.53, -292.99, 'third'], // rain tree (shore row)
  ['kuchingTree', -164.38, -288.88, 'third'], // rain tree (shore row)
  ['pedada', -152.00, -281.54, 'third'], // pedada (shore row)
  ['kuchingTree', -146.09, -278.34, 'third'], // rain tree (shore row)
  ['kuchingTree', -139.40, -274.82, 'third'], // rain tree (shore row)
  ['kuchingTree', -133.00, -270.44, 'third'], // rain tree (shore row)
  ['kuchingTree', -127.41, -267.61, 'third'], // rain tree (shore row)
  ['kuchingTree', -121.84, -263.74, 'third'], // rain tree (shore row)
  ['kuchingTree', -115.23, -259.04, 'third'], // rain tree (shore row)
  ['kuchingTree', -108.92, -255.55, 'third'], // rain tree (shore row)
  ['kuchingTree', -105.39, -253.65, 'third'], // rain tree (shore row)
  ['kuchingTree', -96.38, -248.02, 'third'], // rain tree (shore row)
  ['kuchingTree', -89.12, -243.20, 'third'], // rain tree (shore row)
  ['kuchingTree', -86.09, -241.28, 'third'], // rain tree (shore row)
  ['kuchingTree', -70.46, -230.51, 'third'], // rain tree (shore row)
  ['kuchingTree', -64.49, -226.75, 'second'], // rain tree (shore row)
  ['pedada', -57.12, -220.42, 'second'], // pedada (shore row)
  ['kuchingTree', -50.26, -215.15, 'second'], // rain tree (shore row)
  ['kuchingTree', -45.14, -209.92, 'second'], // rain tree (shore row)
  ['kuchingTree', -38.05, -203.13, 'second'], // rain tree (shore row)
  ['kuchingTree', -27.49, -190.09, 'second'], // rain tree (shore row)
  ['kuchingTree', -23.95, -184.57, 'second'], // rain tree (shore row)
  ['kuchingTree', -7.65, -156.39, 'best'], // rain tree (shore row)
  ['kuchingTree', -7.24, -155.02, 'best'], // rain tree (shore row)
  ['kuchingTree', 10.43, -123.77, 'best'], // rain tree (by the stairs)
  ['kuchingTree', -6.50, -154.16, 'best'], // rain tree (shore row)
  ['kuchingTree', 10.31, -125.30, 'best'], // rain tree (shore row)
  ['kuchingTree', 37.71, -81.72, 'best'], // rain tree (by the stairs)
  ['kuchingTree', 41.49, -74.70, 'best'], // rain tree (shore row)
  ['kuchingTree', 46.72, -79.22, 'best'], // rain tree (shore row)
  ['kuchingTree', 10.89, -135.71, 'best'], // rain tree (by the stairs)
  ['bougainvillea', 31.90, -121.20, 'best'], // bougainvillea (far bank plan)
  ['bougainvillea', 36.10, -114.80, 'best'], // bougainvillea (far bank plan)
  ['bougainvillea', 42.30, -105.40, 'best'], // bougainvillea (far bank plan)
  ['kuchingTree', 19.00, -188.60, 'best'], // rain tree (far bank plan)
  ['kuchingTree', 13.90, -183.60, 'best'], // rain tree (far bank plan)
  ['oakBush', 22.50, -192.80, 'best'], // far bank bush
  ['oakBush', 24.90, -189.10, 'best'], // far bank bush
  ['oakBush', 25.30, -184.70, 'best'], // far bank bush
  ['oakBush', 46.30, -183.30, 'best'], // far bank bush
  ['kuchingTree', 35.00, -183.00, 'best'], // rain tree (far bank plan)
  ['oakBush', -17.60, -195.90, 'second'], // far bank bush
  ['oakBush', -17.60, -190.90, 'second'], // far bank bush
  ['oakBush', -17.60, -185.90, 'best'], // far bank bush
  ['oakBush', -17.60, -180.90, 'best'], // far bank bush
  ['oakBush', -17.60, -175.90, 'best'], // far bank bush
  ['oakBush', -12.60, -195.90, 'second'], // far bank bush
  ['oakBush', -12.60, -190.90, 'second'], // far bank bush
  ['oakBush', -12.60, -185.90, 'best'], // far bank bush
  ['oakBush', -7.60, -195.90, 'second'], // far bank bush
  ['oakBush', -7.60, -190.90, 'best'], // far bank bush
  ['oakBush', -7.60, -165.90, 'best'], // far bank bush
  ['oakBush', -7.60, -160.90, 'best'], // far bank bush
  ['oakBush', -2.60, -195.90, 'second'], // far bank bush
  ['oakBush', -2.60, -190.90, 'best'], // far bank bush
  ['oakBush', -2.60, -165.90, 'best'], // far bank bush
  ['oakBush', -2.60, -160.90, 'best'], // far bank bush
  ['oakBush', -2.60, -155.90, 'best'], // far bank bush
  ['oakBush', 2.40, -195.90, 'second'], // far bank bush
  ['oakBush', 2.40, -190.90, 'best'], // far bank bush
  ['oakBush', 2.40, -185.90, 'best'], // far bank bush
  ['oakBush', 2.40, -170.90, 'best'], // far bank bush
  ['oakBush', 2.40, -165.90, 'best'], // far bank bush
  ['oakBush', 2.40, -160.90, 'best'], // far bank bush
  ['oakBush', 2.40, -155.90, 'best'], // far bank bush
  ['oakBush', 2.40, -150.90, 'best'], // far bank bush
  ['oakBush', 2.40, -145.90, 'best'], // far bank bush
  ['oakBush', 7.40, -185.90, 'best'], // far bank bush
  ['oakBush', 7.40, -180.90, 'best'], // far bank bush
  ['oakBush', 7.40, -175.90, 'best'], // far bank bush
  ['oakBush', 7.40, -170.90, 'best'], // far bank bush
  ['oakBush', 7.40, -165.90, 'best'], // far bank bush
  ['oakBush', 7.40, -160.90, 'best'], // far bank bush
  ['oakBush', 7.40, -155.90, 'best'], // far bank bush
  ['oakBush', 7.40, -150.90, 'best'], // far bank bush
  ['oakBush', 7.40, -145.90, 'best'], // far bank bush
  ['oakBush', 7.40, -140.90, 'best'], // far bank bush
  ['oakBush', 12.40, -175.90, 'best'], // far bank bush
  ['oakBush', 12.40, -170.90, 'best'], // far bank bush
  ['oakBush', 12.40, -165.90, 'best'], // far bank bush
  ['oakBush', 12.40, -160.90, 'best'], // far bank bush
  ['oakBush', 12.40, -155.90, 'best'], // far bank bush
  ['oakBush', 22.40, -165.90, 'best'], // far bank bush
  ['oakBush', 22.40, -145.90, 'best'], // far bank bush
  ['kuchingTree', 69.90, -281.70, 'worst'], // rain tree (far bank plan)
  ['kuchingTree', 86.70, -296.10, 'worst'], // rain tree (far bank plan)
  ['kuchingTree', 93.00, -305.10, 'worst'], // rain tree (far bank plan)
  ['kuchingTree', 67.10, -290.30, 'worst'], // rain tree (far bank plan)
  ['kuchingTree', 74.90, -294.40, 'worst'], // rain tree (far bank plan)
  ['kuchingTree', 82.20, -302.80, 'worst'], // rain tree (far bank plan)
  ['kuchingTree', 85.80, -313.00, 'worst'], // rain tree (far bank plan)
  ['kuchingTree', 98.50, -318.80, 'worst'], // rain tree (far bank plan)
  ['pedada', -141.70, -334.20, 'worst'], // pedada (far bank plan)
  ['kuchingTree', -118.80, -283.10, 'third'], // rain tree (far bank plan)
  ['kuchingTree', -70.00, -282.70, 'worst'], // rain tree (far bank plan)
  ['kuchingTree', -72.90, -275.90, 'third'], // rain tree (far bank plan)
  ['kuchingTree', -78.10, -286.50, 'worst'], // rain tree (far bank plan)
  ['kuchingTree', -65.80, -293.60, 'worst'], // rain tree (far bank plan)
  ['kuchingTree', -80.50, -278.30, 'third'], // rain tree (far bank plan)
  ['kuchingTree', -38.70, -236.30, 'second'], // rain tree (far bank plan)
];

/** A plant copy's (vegetation/stylised.js copiesOf) detail group, or null. */
export const zoneOf = (c) => TREE_ZONES.find(([id, x, z]) => id === c.plant.id && Math.abs(c.at[0] - x) < 0.05 && Math.abs(c.at[2] - z) < 0.05)?.[3] ?? null;
/**
 * Every tuned tree's group (vegetation/stylised.js setTrees), so the groups are the only rule (the
 * tidy-up, 2026-12-18): its own on the map; else `kept` (the stair and verge trees) the hero's, a bush
 * the best group's, and any other the group of the nearest copy on the map.
 */
export function groupOf(c, { kept = false, bush = false } = {}) {
  const own = zoneOf(c);
  if (own) return own;
  if (kept) return 'hero';
  if (bush) return 'best';
  let best = null, d = Infinity;
  for (const [, x, z, zone] of TREE_ZONES) {
    const e = Math.hypot(c.at[0] - x, c.at[2] - z);
    if (e < d) { d = e; best = zone; }
  }
  return best;
}
