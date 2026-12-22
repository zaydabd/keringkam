// The room's look in one place. Change values here to restyle the room; interior.js and the
// texture painters in paint.js only read them. Colours were picked from R1 and R2 (the user's
// reference paintings, not in the repo) unless a comment says otherwise.
//
// Two layers:
//   1. Swatches: every colour once, grouped by what it is (all the wood together, all the cloth...).
//   2. The theme: what each part of the room is made of, pointing at the swatches. Parts that share
//      a swatch change together.
// The ink, watercolour and grade passes run over the whole screen, so they also apply to the view
// outside the windows (themes/outside.js has that view's own colours and light).
//
// Hex colours are sRGB. The painted textures are mostly light values: the material colour sets
// the hue. Arrays of three numbers are linear multipliers used in shaders, as noted.
//
// Each material also holds its marks: the brushwork paint.js draws on its texture (the wood's grain,
// the batik's patches, the curtains' streaks...). Sizes are in texture pixels; opacities 0-1.
// In marks a plain number is fixed and a pair [from, by] is random, from `from` up to `from + by`
// (so [60, 160] is 60 to 220). Counts are per texture tile. Planks and curtains can also take
// `dabs` (paint.js brushDabs: short brush strokes over the whole tile); the original has none.

// --- 1. Swatches and marks ----------------------------------------------------------------------

// The wood grain (paintPlanks), one tile = 2 m of board. Furniture and rails ("boards"):
const BOARD_GRAIN = {
  blots: { count: 34, length: [60, 160], width: [20, 50], opacity: [0.06, 0.08], warmShare: 0.5 }, // big soft patches of warmer or paler wood
  streaks: { count: 70, width: [3, 16], opacity: [0.045, 0.08], waves: 3, sway: [2, 6], lightShare: 0.4 }, // broad soft bands along the board
  lines: { count: 26, length: [120, 520], width: [0.8, 1.5], opacity: [0.07, 0.15], waves: 3, sway: [1, 4] }, // the fine grain strokes
  knots: { count: 3, size: [8, 10], opacity: 0.35, rings: 3, ringOpacity: 0.22, ringWidth: 1.2 }, // the grain bends round them
  sheen: { count: 30, length: [60, 200], dash: [6, 22], gap: [3, 10], thickness: 1.5, opacity: [0.18, 0.15] }, // broken dry-brush highlights
};

const WOOD = {
  walls: '#977462', // mid brown boards, a little grey, as in R2
  ceiling: '#6e5646', // grey-brown boards, as R2's ceiling (seen on tall screens)
  frames: '#6a3a24', // window frames, dado rail
  floor: '#a06e50', // warm brown floor boards (R2)
  lattice: '#8a5236', // the window lattice: W1's red-brown wood
  furniture: '#9c683e', // honey-brown furniture (R2 is browner than R1's gold)
  tableTop: '#c08a56', // table tops: brown and polished in R2 (they mirror the windows)
  pictureFrame: '#6b4a2c',
  // The painted plank texture (paintPlanks), shared by every board in the room.
  grain: {
    paper: '#eeeae4', // the light ground the grain is painted on
    paperWeathered: '#e6e4e0', // the floor's, a little greyer
    blotWarm: '#96683c', // big soft patches of warmer wood
    blotPale: '#fff8ec', // and paler wood
    streakLight: '#fffaee',
    streakDark: '#60462e',
    line: '#422816', // fine grain strokes
    knot: '#462a18',
    silver: '#cdd2d6', // sun-bleached streaks (weathered boards only)
    check: '#302016', // short cracks along the grain (weathered boards only)
    sheen: '#fffcf4', // dry-brush highlights
  },
  grainMarks: {
    boards: BOARD_GRAIN,
    // The floor: weathered, with sun-bleached silver streaks and checks (short cracks along the grain).
    floor: {
      ...BOARD_GRAIN,
      weathering: {
        silver: { count: 40, length: [80, 300], width: [2, 6], opacity: [0.12, 0.16] },
        checks: { count: 26, length: [30, 120], width: [1, 1.2], opacity: [0.35, 0.3] },
      },
    },
    // The walls (R2): long soft brush streaks and only a few faint grain lines, no knots.
    wall: {
      ...BOARD_GRAIN,
      streaks: { ...BOARD_GRAIN.streaks, count: 110, opacity: [0.07, 0.12] },
      lines: { ...BOARD_GRAIN.lines, count: 9 },
      knots: { ...BOARD_GRAIN.knots, count: 0 },
    },
  },
};

const FABRIC = {
  undyed: '#ffffff', // cloth whose colour is all in its painted texture (no tint)
  // Curtain batik (paintCurtain), in R2's colours: rust, slate blue, cream and ochre.
  valance: {
    ground: '#94412a', // rust
    dye: ['#6e2416', '#b45a32'], // uneven dye: darker, lighter
    wax: '#f0e2bc', // the lines and dots the wax kept clear of dye
    // large and small flowers
    flowers: [
      { petal: '#e6cd96', deep: '#b8642e', heart: '#7a2c1a' },
      { petal: '#d9a558', deep: '#8e3a20', heart: '#f0e2bc' },
    ],
    leaf: '#b8763a',
    leafDeep: '#7e3a20',
    border: { ground: '#5c1e12', line: '#e2c07a', shoot: '#94412a' }, // the hem's bamboo shoots
  },
  drape: {
    ground: '#9b8d7c', // cream-grey
    dye: ['#9696a0', '#e8dcc8'],
    wax: '#efe4cf',
    flowers: [
      { petal: '#a8492e', deep: '#6e2a1c', heart: '#e2b868' },
      { petal: '#7f93b8', deep: '#3f5580', heart: '#e2b868' },
    ],
    leaf: '#66789a',
    leafDeep: '#45587a',
  },
  curtainStreaks: ['#3c221a', '#fff4e2'], // brush streaks down every curtain: dark, light
  // The batik's marks (paintCurtain), one tile = 0.5 m.
  batikMarks: {
    valance: {
      dye: { count: 18, size: [20, 40], opacity: [0.12, 0.14], darkShare: 0.5 }, // uneven dye blots
      batik: {
        dots: { count: 90, size: [0.7, 0.5], opacity: 0.7 },
        // [across, down (shares of the tile), 0 large or 1 small]: above the border, below the ruffle
        flowers: [
          [0.13, 0.42, 0],
          [0.63, 0.55, 0],
          [0.38, 0.68, 1],
          [0.88, 0.7, 1],
          [0.4, 0.33, 1],
          [0.87, 0.28, 1],
        ],
        radius: [27, 14],
        leaves: [4, 3],
      },
      streaks: { count: 22, width: [2, 9], darkOpacity: [0.05, 0.08], lightOpacity: [0.04, 0.07], darkShare: 0.5 },
      border: { height: 34, shoots: 12, line: 1.8 },
    },
    drape: {
      dye: { count: 18, size: [20, 40], opacity: [0.12, 0.14], darkShare: 0.5 },
      batik: {
        dots: { count: 110, size: [0.7, 0.5], opacity: 0.65 },
        flowers: [
          [0.24, 0.24, 0],
          [0.74, 0.74, 0],
          [0.74, 0.2, 1],
          [0.22, 0.72, 1],
          [0.5, 0.48, 1],
          [0.99, 0.47, 1],
        ],
        radius: [40, 21],
        leaves: [4, 3],
      },
      streaks: { count: 22, width: [2, 9], darkOpacity: [0.05, 0.08], lightOpacity: [0.04, 0.07], darkShare: 0.5 },
    },
  },
  tie: '#8c3a24', // the curtains' tie-backs
  // Woven mats on the wall (house/hangings.js): the two colours of split pandan in each.
  mats: {
    natural: ['#d8b77a', '#a8743e'],
    green: ['#7f9c56', '#e0cb98'],
    violet: ['#84547e', '#e0c890'],
    teal: ['#cda55c', '#4f7f6c'],
    red: ['#b04a34', '#e8d4a8'],
  },
};

const PAPER = {
  // The pictures (paintDecor): flower studies in ink and wash.
  paper: '#e9dcc0',
  wash: '#d9b98a', // the paper's age
  ink: '#4a2c1c',
  leaf: '#6f8f4e',
  leafDeep: '#40633a',
  studies: {
    hibiscus: { petal: '#cf4a34', deep: '#7e1f1c', heart: '#efc25a' },
    pea: { petal: '#5a74b4', deep: '#2e3f7c', heart: '#f2e3a0' },
    orchid: { petal: '#e3a93c', deep: '#a8501e', heart: '#8a2c20' },
    pitcher: { petal: '#b4583a', deep: '#6e2020', heart: '#a9b060' },
  },
  marks: { line: 2.2, wash: { count: 5, size: [40, 50], opacity: 0.16 } },
};

const CERAMIC = {
  // The plate on the wall (paintDecor)
  plate: {
    glaze: '#f0e6cd',
    band: '#5f7898',
    leaf: '#8fa3b4',
    flower: '#c65a3c',
    flowerDeep: '#7e2a1c',
    gold: '#c9973f',
  },
  // The plant pots (house/pots.js): a glazed jar (tempayan) and a pale bowl
  jar: '#7a4a28',
  jarGlaze: '#4e2c1a', // the darker glaze run down from its shoulder
  jarFoot: '#a8815a', // bare clay
  bowl: '#7f9a92', // celadon
  bowlRim: '#d9d2ba',
  soil: '#3b2a1e',
};

const BRASS = '#c4943e';

// The house seen from outside (house/exterior.js). Picked by eye from the user's reference E1
// (ochre walls, white trim, red zinc roof) and E4 (weathered timber): ESTIMATES, not measured.
const HOUSE_OUTSIDE = {
  clad: '#c8923c', // ochre-painted weatherboards (E1)
  zinc: '#a4442c', // red-painted corrugated zinc (E1)
  trim: '#eee8da', // white window surrounds, fascia, rails (E1)
  post: '#6a5848', // dark timber at the plinth vents (E4)
  concrete: '#a29d93', // stumps and pads
  ground: '#74903a', // grass round the house: the waterfront's grass (themes/outside.js rough)
  earth: '#7c6a52', // bare earth along the plinth's foot
};

// --- 2. The theme -----------------------------------------------------------------------------------

export const INTERIOR_THEME = {
  // Base colour of each material in interior.js (it multiplies the material's texture).
  materials: {
    floor: WOOD.floor,
    wall: WOOD.walls,
    ceiling: WOOD.ceiling,
    frame: WOOD.frames,
    wood: WOOD.furniture,
    top: WOOD.tableTop,
    lattice: WOOD.lattice,
    valance: FABRIC.undyed,
    sheer: FABRIC.undyed,
    decor: FABRIC.undyed, // pictures and plate: all colour is in the texture
    plain: FABRIC.undyed, // small painted or glazed things: each part brings its own colour
    weave: FABRIC.undyed, // the mats: each strip brings its own colour
    // Those parts' own colours (Builder.add)
    trimmings: { tie: FABRIC.tie, brass: BRASS },
    mats: FABRIC.mats,
    pots: CERAMIC,
    ...HOUSE_OUTSIDE,
  },
  // The colour of the light through the curtains (emissive; strengths are in light.glow).
  glow: { valance: FABRIC.undyed, sheer: FABRIC.undyed },
  wallTint: 0.45, // R2: neighbouring wall boards differ clearly in value
  partWarmth: 0.5, // each plank and part is also a little warmer or cooler: this share of its value variation

  // The painted textures (paint.js): which colours and which marks each uses.
  textures: {
    planks: {
      boards: { colours: WOOD.grain, pattern: WOOD.grainMarks.boards },
      floor: { colours: WOOD.grain, pattern: WOOD.grainMarks.floor },
      wall: { colours: WOOD.grain, pattern: WOOD.grainMarks.wall },
    },
    curtains: {
      valance: { colours: { ...FABRIC.valance, streaks: FABRIC.curtainStreaks }, pattern: FABRIC.batikMarks.valance },
      drape: { colours: { ...FABRIC.drape, streaks: FABRIC.curtainStreaks }, pattern: FABRIC.batikMarks.drape },
    },
    decor: { colours: { ...PAPER, plate: CERAMIC.plate }, pattern: PAPER.marks },
  },

  light: {
    // One level for everything that gives off light (lamps, daylight, glowing curtains, painted
    // reflections). The camera's exposure is set apart from it, in settings/exposure.js.
    level: 1.75,
    // The room's only openings are the back windows and the side window: each light stands for
    // one of them, or for what bounces round the room (interior.js). Shadow softness is the blur
    // of a shadow's edge, in shadow-map texels.
    // Sun behind the window wall, high enough that the patches fall just inside the windows.
    sun: { color: '#ffe6c4', intensity: 3.2, shadowSoftness: 3 },
    // The sky through the back windows. `from` points at it from the room: low, a little to the left.
    sky: { color: '#f6f0e4', intensity: 1.9, from: [-0.25, 0.62, -1], shadowSoftness: 3 },
    // The sky through the side window: a lamp `outside` metres beyond the wall, reaching `reach` metres.
    side: { color: '#fff4e4', intensity: 12, outside: 1.5, reach: 7, shadowSoftness: 6 },
    bounce: { sky: '#fff2e4', ground: '#5a443a', intensity: 0.9 }, // warm bounce off the floor and walls, from all round
    // Ambient occlusion (ao.js, three.js GTAOPass): radius in metres; the rest are GTAOPass's own settings.
    // intensity is a blend from none (0) to full (1): above 1 the result turns negative (a teal stain).
    ao: { intensity: 1, radius: 0.6, distanceExponent: 1, thickness: 1, scale: 1.3 },
    // Curtains lit from behind (emissive strength, times the level above).
    glow: { valance: 0.25, sheer: 0.12 },
    // Polished boards mirror the bright windows (glossBoards in house/surfaces.js).
    gloss: {
      window: [1.0, 0.74, 0.46], // the windows' colour in the boards (linear)
      floor: { strength: 1.45, falloff: 0.62, plankVariation: 3 }, // plankVariation: how much one board's polish differs from the next
      top: { strength: 1.5 },
    },
    // The soft shadows painted under the furniture: the patch, and a darker one right under each piece.
    // foot: the small patch right round each leg's foot, footSize across (metres).
    contactShadow: { color: '#24140e', opacity: 0.9, core: 0.85, foot: 1, footSize: 0.18 },
    // The window wall is the one wall the windows cannot light: it keeps this much of its colour.
    windowWallShade: 0.64,
    pleatShade: [0.5, 0.4, 0.42], // the hollows of the curtains' folds, as a share of the cloth's light
  },

  // Soft painted ramp (R2): lavender-grey shade, warm half-tones, cream light, blended not stepped.
  shading: {
    bands: [
      [0.44, 0.4, 0.4],
      [0.6, 0.55, 0.53],
      [0.76, 0.71, 0.68],
      [0.93, 0.88, 0.82],
      [1.0, 0.97, 0.9],
    ],
    smooth: true,
  },

  // Ink outlines (toon.js).
  ink: {
    color: '#38200f', // dark brown ink, not black (R2)
    lineWidth: 1,
    split: 0.18, // how far dark tones lean blue: little, to keep the dark wood warm
    splitTint: [0.7, 0.86, 1.5], // the blue-grey they lean towards (linear multiplier of their value)
    strength: 0.85, // dark but thin lines, as in R2
    seams: 0.75, // R2 draws every plank seam clearly
  },

  // Watercolour pigment pass (watercolour.js PIGMENT_SHADER). 0 switches an effect off.
  paint: {
    detail: 1, // how fine the wash blotches are: 1 about 180 px blotches and 45 px mottle, 2 half that
    washVariation: 0.22, // large soft blotches of lighter and darker pigment
    granulation: 0.1, // pigment settling in the paper's tooth, more in dark washes
    edgeDarkening: 0.35, // pigment pooling where a wash meets a different value
    bleed: 0.45, // wet-in-wet: edges softened where the pigment is wet
    // The bleed's ring and the wet edge's reach, CSS px. At 3 and 2.5 they drew ghost copies of
    // every thin line 5-6 device px to each side on a 2x screen (measured, INTERIOR-NOTES "Sharpness").
    bleedRadius: 1.5,
    edgeRadius: 1,
    shadowTint: '#8c88a4', // R2's shadows lean lavender-grey
    shadowTintAmount: 0.1,
  },

  // The fabric photos (house/fabrics.js): kept close to the photo. keep = the share of the ink
  // pass's paper and split tone, the pigment pass and the grade they are spared; ink = how much
  // ink they still get on their own pixels (their outline is drawn on what is beside them).
  // balance: a white balance for the warm room light (the sun is #ffe6c4), a linear multiplier on
  // the photo. Measured: photo / render per channel on the settee, window and right-chair cloths
  // came to about 1 : 1.1 : 1.33 in sRGB. [1.07, 1.3, 2.0] (also brighter) overshot the sunlit
  // table cloth into sky blue; this milder one matches every photo's hue better (INTERIOR-NOTES f3).
  fabric: { keep: 0.85, ink: 0, balance: [1.0, 1.15, 1.6] },

  // Final grade, after tone mapping (watercolour.js FINISH_SHADER).
  grade: {
    blackLift: '#2e2420', // R2's darkest darks are warm brown, not black
    paper: '#faf5e6', // and its lights are cream paper
    saturation: 0.62,
    contrast: 1.08,
    midLift: 0.86, // gamma under 1 lifts the mid tones: R2 keeps dark wood readable
    clarity: 0, // local contrast (the HDR-photo look); 0 is off
    clarityRadius: 14, // px: the neighbourhood clarity compares against
    // Clearly blue pixels (the sky, its reflection, a blue boat roof) keep this much of their
    // ungraded colour. Measured in the window shot: the sky left the tone map as #90c3f2 (hue
    // 209) and the grade made it #a9bcb8 (hue 170, saturation 0.10), greyer and greener than
    // R4's #abc9d6 (hue 198, saturation 0.20). Pass e10, INTERIOR-NOTES.
    blueKeep: 0.7,
  },
};
