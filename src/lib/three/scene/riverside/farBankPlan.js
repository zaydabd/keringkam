// The far bank planting plan (research/far-bank-plan/FAR-BANK-PLAN-DETAIL.md), as spots, for the
// planted scene (the user's OKs, 2026-12-03). Only what the house window shows: each plant
// was checked against the window shot (see the plan). Worked out on the scene's ground, bridge and
// building as they stand after the bridge moved (2026-12-03), with rain trees and old kapoks only
// (the user found the trumpet and the tall kapok bare). A snapshot: if the bridge or the bank moves,
// the plan is worked out again and this list replaced. 2026-12-22: the bridge moved 10 m into the
// river; the 9 bushes at its landing that its ramps then reached stepped to the nearest clear ground.
//
// [role, x, z, height m, crown m, zone]. Roles: rain (rain tree), kapok (old kapok), pedada, bush
// (oak bush), bed (bougainvillea). Zones as the plan numbers them: 2 stairs, 4 groves, 5 apron,
// 6 bridge landing, 7 backdrop, 8 parkland. Numbers in the comments match the planting map.
export const FAR_BANK_PLAN = [
  ['bed', 31.9, -121.2, 1.0, 1.8, '2'], // 1 stairs
  ['bed', 36.1, -114.8, 0.9, 1.8, '2'], // 2 stairs
  ['bed', 42.3, -105.4, 1.2, 1.8, '2'], // 3 stairs
  ['kapok', 19.0, -188.6, 12.4, 8.0, '4'], // 8 left grove
  ['rain', 13.9, -183.6, 12.9, 9.0, '4'], // 9 left grove
  ['bush', 22.5, -192.8, 1.9, 2.4, '4'], // 10 left grove
  ['bush', 24.9, -189.1, 1.8, 2.4, '4'], // 11 left grove
  ['bush', 25.3, -184.7, 2.0, 2.4, '4'], // 12 left grove
  ['rain', 96.2, -72.2, 11.1, 8.4, '4'], // 13 right grove
  ['rain', 91.3, -67.0, 13.4, 9.0, '4'], // 14 right grove
  ['bush', 101.8, -75.5, 1.5, 2.4, '4'], // 18 right grove
  ['rain', 125.0, -95.6, 10.5, 9.0, '4'], // 19 right grove
  ['rain', 132.4, -93.8, 10.8, 9.0, '4'], // 22 right grove
  ['kapok', 132.2, -100.9, 11.8, 8.0, '4'], // 23 right grove
  ['bush', 60.3, -171.4, 1.9, 2.4, '5'], // 51 apron
  ['bush', 53.3, -171.8, 1.5, 2.4, '5'], // 52 apron
  ['bush', 50.8, -175.6, 2.0, 2.4, '5'], // 53 apron
  ['bush', 48.4, -179.4, 1.8, 2.4, '5'], // 54 apron
  ['bush', 46.3, -183.3, 1.8, 2.4, '5'], // 55 apron
  ['bush', 47.1, -188.6, 1.5, 2.4, '5'], // 56 apron
  ['bush', 72.8, -203.6, 1.9, 2.4, '5'], // 57 apron
  ['bush', 69.3, -207.3, 1.9, 2.4, '5'], // 58 apron
  ['bush', 65.6, -211.0, 1.9, 2.4, '5'], // 59 apron
  ['bush', 64.7, -215.4, 1.8, 2.4, '5'], // 60 apron
  ['bush', 66.8, -220.1, 1.5, 2.4, '5'], // 61 apron
  ['bush', 68.8, -224.6, 1.9, 2.4, '5'], // 62 apron
  ['bush', 70.7, -229.0, 1.9, 2.4, '5'], // 63 apron
  ['bush', 72.5, -233.3, 1.7, 2.4, '5'], // 64 apron
  ['bush', 72.0, -238.0, 1.9, 2.4, '5'], // 65 apron
  ['bush', 71.6, -242.9, 2.0, 2.4, '5'], // 66 apron
  ['bush', 71.1, -247.9, 1.5, 2.4, '5'], // 67 apron
  ['bush', 70.7, -253.2, 1.9, 2.4, '5'], // 68 apron
  ['rain', 35.0, -183.0, 11.6, 8.4, '5'], // 69 apron
  ['bush', -17.6, -195.9, 1.9, 2.4, '6'], // 71 bridge landing
  ['bush', -17.6, -190.9, 1.8, 2.4, '6'], // 72 bridge landing
  ['bush', -17.6, -185.9, 1.6, 2.4, '6'], // 73 bridge landing
  ['bush', -21.5, -181.7, 1.9, 2.4, '6'], // 74 bridge landing
  ['bush', -23.5, -177.1, 1.4, 2.4, '6'], // 75 bridge landing
  ['bush', -12.6, -195.9, 1.6, 2.4, '6'], // 76 bridge landing
  ['bush', -12.6, -190.9, 1.8, 2.4, '6'], // 77 bridge landing
  ['bush', -12.6, -185.9, 1.9, 2.4, '6'], // 78 bridge landing
  ['bush', -7.6, -195.9, 1.5, 2.4, '6'], // 79 bridge landing
  ['bush', -7.6, -190.9, 1.7, 2.4, '6'], // 80 bridge landing
  ['bush', -12.2, -161.3, 1.8, 2.4, '6'], // 81 bridge landing
  ['bush', -7.6, -160.9, 1.7, 2.4, '6'], // 82 bridge landing
  ['bush', -2.6, -195.9, 1.5, 2.4, '6'], // 83 bridge landing
  ['bush', -2.6, -190.9, 1.8, 2.4, '6'], // 84 bridge landing
  ['bush', -2.6, -165.9, 1.7, 2.4, '6'], // 85 bridge landing
  ['bush', -2.6, -160.9, 1.4, 2.4, '6'], // 86 bridge landing
  ['bush', -2.6, -155.9, 1.8, 2.4, '6'], // 87 bridge landing
  ['bush', 2.4, -195.9, 2.0, 2.4, '6'], // 88 bridge landing
  ['bush', 2.4, -190.9, 1.6, 2.4, '6'], // 89 bridge landing
  ['bush', 2.4, -185.9, 1.7, 2.4, '6'], // 90 bridge landing
  ['bush', 2.4, -170.9, 1.9, 2.4, '6'], // 91 bridge landing
  ['bush', 2.4, -165.9, 1.8, 2.4, '6'], // 92 bridge landing
  ['bush', 2.4, -160.9, 1.4, 2.4, '6'], // 93 bridge landing
  ['bush', 2.4, -155.9, 1.8, 2.4, '6'], // 94 bridge landing
  ['bush', 2.4, -150.9, 1.6, 2.4, '6'], // 95 bridge landing
  ['bush', 1.4, -146.1, 1.8, 2.4, '6'], // 96 bridge landing
  ['bush', 7.4, -185.9, 1.4, 2.4, '6'], // 97 bridge landing
  ['bush', 7.4, -180.9, 1.8, 2.4, '6'], // 98 bridge landing
  ['bush', 7.4, -175.9, 1.9, 2.4, '6'], // 99 bridge landing
  ['bush', 7.4, -170.9, 1.9, 2.4, '6'], // 100 bridge landing
  ['bush', 7.4, -165.9, 1.8, 2.4, '6'], // 101 bridge landing
  ['bush', 7.4, -160.9, 1.7, 2.4, '6'], // 102 bridge landing
  ['bush', 17.1, -159.9, 1.4, 2.4, '6'], // 103 bridge landing
  ['bush', 16.2, -147.3, 1.9, 2.4, '6'], // 104 bridge landing
  ['bush', 12.3, -141.0, 1.7, 2.4, '6'], // 105 bridge landing
  ['bush', 10.7, -135.9, 1.9, 2.4, '6'], // 106 bridge landing
  ['bush', 12.4, -175.9, 1.9, 2.4, '6'], // 107 bridge landing
  ['bush', 12.4, -170.9, 1.9, 2.4, '6'], // 108 bridge landing
  ['bush', 12.4, -165.9, 2.0, 2.4, '6'], // 109 bridge landing
  ['bush', 12.4, -160.9, 1.5, 2.4, '6'], // 110 bridge landing
  ['bush', 19.4, -155.9, 1.4, 2.4, '6'], // 111 bridge landing
  ['bush', 22.4, -165.9, 1.7, 2.4, '6'], // 112 bridge landing
  ['bush', 22.4, -145.9, 1.7, 2.4, '6'], // 113 bridge landing
  ['kapok', 69.9, -281.7, 12.5, 8.0, '7'], // 114 backdrop
  ['rain', 86.7, -296.1, 10.7, 9.0, '7'], // 115 backdrop
  ['kapok', 93.0, -305.1, 13.8, 8.0, '7'], // 116 backdrop
  ['kapok', 67.1, -290.3, 12.3, 8.0, '7'], // 129 backdrop
  ['rain', 74.9, -294.4, 10.6, 9.0, '7'], // 130 backdrop
  ['rain', 82.2, -302.8, 11.9, 9.0, '7'], // 131 backdrop
  ['kapok', 85.8, -313.0, 14.2, 8.0, '7'], // 132 backdrop
  ['kapok', 98.5, -318.8, 12.9, 8.0, '7'], // 133 backdrop
  ['pedada', -141.7, -334.2, 7.1, 5.0, '8'], // 154 parkland
  ['kapok', -118.8, -283.1, 12.9, 8.0, '8'], // 156 parkland
  ['rain', -70.0, -282.7, 10.2, 9.0, '8'], // 157 parkland
  ['rain', -72.9, -275.9, 10.9, 9.0, '8'], // 158 parkland
  ['rain', -78.1, -286.5, 13.8, 9.0, '8'], // 159 parkland
  ['rain', -65.8, -293.6, 11.5, 9.0, '8'], // 160 parkland
  ['rain', -80.5, -278.3, 10.5, 9.0, '8'], // 161 parkland
  ['rain', -38.7, -236.3, 10.3, 9.0, '8'], // 162 parkland
];

// How each role is planted: [group (vegetation/stylised.js PLANT_OF), kind, Kuching tree seeds
// (kuchingTree.js DESIGN_BY_SEED: 1 and 4 rain tree, 2 old kapok)]. The trees use the detailed
// model with the shore row's bigger leaf clumps (LEAVES), as the row does.
// At 100-300 m the detailed crowns read thin and bare without it (judged in the street view).
const LEAVES = 1.6;
const PLANT_AS = {
  rain: ['proposed: rain tree (far bank plan)', 'tree', [1, 4]],
  kapok: ['proposed: rain tree (far bank plan)', 'tree', [2]],
  pedada: ['proposed: pedada (far bank plan)', 'tree', null],
  bush: ['proposed: far bank bush', 'bush', null],
  bed: ['proposed: bougainvillea (far bank plan)', 'bush', null],
};

/** The plan as plant entries (riverside/index.js floraEntries), on the ground at `groundAt(x, z)`. */
export function farBankPlanFlora(groundAt) {
  return FAR_BANK_PLAN.map(([role, x, z, height, width], i) => {
    const [group, kind, seeds] = PLANT_AS[role];
    const e = { group, kind, at: [x, groundAt(x, z) - 0.05, z], height, width, yaw: i * 2.1 };
    if (seeds) Object.assign(e, { seed: seeds[i % seeds.length], lod: 'near', leaves: LEAVES });
    return e;
  });
}

// Oak bushes and bougainvillea round each side stair of the forecourt (the user's choice; places and sizes are design
// guesses): a low row along the foot of the planter beside the stair, and a loose drift up the slope outside it, taller
// at the back. A snapshot, like the plan above. [plant, x, y, z, height m, width m, squash (width over a uniform scale), yaw]
const STEP_PLANTING = [
  ['bougainvillea', 16.337, -1.657, -113.818, 1.545, 2.106, 1.012, 0.848],
  ['bougainvillea', 33.774, -1.667, -87.554, 1.76, 1.988, 0.956, 1.053],
  ['oak bush', 17.473, -1.653, -111.774, 1.011, 1.504, 1.052, 4.029],
  ['oak bush', 32.202, -1.672, -89.248, 1.14, 1.39, 0.972, 2.162],
  ['bougainvillea', 18.896, -1.654, -110.135, 1.274, 1.469, 0.807, 3.312],
  ['bougainvillea', 31.28, -1.671, -91.207, 1.171, 2.164, 1.189, 3.11],
  ['oak bush', 16.405, -1.471, -117.249, 1.295, 2.204, 1.211, 3.088],
  ['oak bush', 36.758, -1.461, -86.087, 1.625, 2.068, 1.136, 6.022],
  ['bougainvillea', 15.768, -1.321, -119.82, 1.978, 2.942, 1.132, 3.645],
  ['bougainvillea', 39.028, -1.214, -84.437, 1.977, 2.764, 1.063, 5.658],
  ['oak bush', 18.891, -0.713, -119.401, 1.571, 2.115, 1.017, 0.555],
  ['oak bush', 39.464, -0.74, -87.226, 1.63, 1.664, 0.8, 2.55],
  ['oak bush', 17.051, -0.927, -123.141, 1.493, 2.04, 1.207, 0.529],
  ['oak bush', 42.458, -0.582, -83.801, 1.518, 1.321, 0.782, 0.123],
  ['bougainvillea', 20.738, -0.176, -121.558, 2.091, 2.479, 0.795, 1.959],
  ['bougainvillea', 42.621, 0.051, -88.185, 2.451, 3.686, 1.181, 4.645],
  ['oak bush', 21.214, -0.154, -124.764, 1.569, 1.915, 0.818, 1.239],
  ['oak bush', 45.624, 0.495, -86.836, 1.906, 2.309, 0.987, 4.337],
  ['bougainvillea', 24.389, 0.777, -122.561, 2.032, 3.111, 1.088, 6.059],
  ['bougainvillea', 44.987, 0.948, -91.109, 2.445, 2.982, 1.043, 0.093],
];

/** The stairs' planting as plant entries. */
export const stepPlanting = () =>
  STEP_PLANTING.map(([plant, x, y, z, height, width, squash, yaw]) => ({
    group: `proposed: step planting (${plant})`,
    kind: 'bush',
    at: [x, y, z],
    height,
    width,
    squash,
    yaw,
  }));
