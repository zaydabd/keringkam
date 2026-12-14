// The plants that never show from inside the house, left out of the view when the Graphics
// panel's Hidden trees is on (quality.js hiddenTrees; vegetation/stylised.js setHidden). Their
// copies in the river's reflection stay.
//
// Measured 2026-12-14 (research/hidden-trees/hidden.mjs, map research/hidden-trees/topdown.png):
// each copy taken out of the picture in turn, from 11 spots in the room (the seat, the window
// shot, standing and sitting at each window, the side window, the middle of the room), 7
// directions each, a 90° lens at 768 px. These show 5 px or fewer from all of them (about 45 px
// at 1080p in the window shot). The trees are the ones the user marked on the map (2026-12-14:
// "get rid of the red with the ones i marked"); the bushes are all of them ("get rid of yellow").
// [plant id, x, z]: where the copy stands (m), matched within 5 cm. Triangle counts at High.

export const HIDDEN_PLANTS = [
  // Trees on the far bank, behind the front row (0.10 M at High).
  ['kuchingTree', -212.44, -351.63], // 3.8k
  ['kuchingTree', -178.26, -331.78], // 4.1k
  ['kuchingTree', -166.71, -308.78], // 3.8k
  ['kuchingTree', -159.45, -305.51], // 35.4k
  ['kuchingTree', -151.17, -305.59], // 3.8k
  ['kuchingTree', -143.91, -306.63], // 3.6k
  ['kuchingTree', -106.31, -290.12], // 3.6k
  ['kuchingTree', -34.35, -230.96], // 38k
  ['pedada', -167.59, -291.15], // 3.8k
  ['pedada', -160.68, -292.66], // 4k
  // Bushes: round the far end of the bridge, and our bank left of the house behind the garden wall (0.19 M at High).
  ['bougainvillea', 36.10, -114.80], // 2.3k
  ['bougainvillea', 16.34, -113.82], // 2.3k
  ['bougainvillea', 31.28, -91.21], // 2.3k
  ['bougainvillea', 42.62, -88.19], // 2.3k
  ['oakBush', -17.60, -195.90], // 5.4k
  ['oakBush', -12.60, -195.90], // 5.4k
  ['oakBush', -17.60, -190.90], // 5.1k
  ['oakBush', -12.60, -190.90], // 5.1k
  ['oakBush', 47.10, -188.60], // 5.1k
  ['oakBush', 7.40, -185.90], // 5.1k
  ['oakBush', 12.40, -175.90], // 5.1k
  ['oakBush', 2.40, -170.90], // 5.4k
  ['oakBush', -7.60, -165.90], // 5.4k
  ['oakBush', 2.40, -165.90], // 5.1k
  ['oakBush', 7.40, -165.90], // 5.4k
  ['oakBush', 22.40, -165.90], // 5.1k
  ['oakBush', -7.60, -160.90], // 5.1k
  ['oakBush', -2.60, -160.90], // 5.4k
  ['oakBush', 7.40, -160.90], // 5.1k
  ['oakBush', -2.60, -155.90], // 5.1k
  ['oakBush', 12.40, -155.90], // 5.4k
  ['oakBush', 2.40, -145.90], // 5.4k
  ['oakBush', 7.40, -140.90], // 5.4k
  ['oakBush', 17.05, -123.14], // 5.4k
  ['oakBush', 17.47, -111.77], // 5.4k
  ['oakBush', 36.76, -86.09], // 5.4k
  ['oakBush', -36.80, -8.59], // 5.1k
  ['oakBush', -46.56, -8.54], // 3.6k
  ['oakBush', -16.59, -8.50], // 5.4k
  ['oakBush', -27.60, -8.40], // 5.4k
  ['oakBush', -25.75, -8.32], // 5.1k
  ['oakBush', -39.21, -8.31], // 5.4k
  ['oakBush', -48.44, -8.30], // 5.1k
  ['oakBush', -41.55, -8.29], // 3.8k
  ['oakBush', -53.41, -8.22], // 3.8k
  ['oakBush', -58.00, -8.09], // 3.6k
  ['oakBush', -51.10, -8.05], // 5.4k
  ['oakBush', -14.27, -7.93], // 5.1k
  ['oakBush', -30.42, -7.87], // 3.8k
];
