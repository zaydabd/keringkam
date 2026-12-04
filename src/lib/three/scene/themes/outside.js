// The view outside the windows in one place: the air, the sky and the paint of everything out
// there. Change values here to restyle the view; the modules in outside/ and the texture painters
// in paint.js only read them. Colours were tuned in the window shot against colours sampled from R3
// (the user's reference painting, not in the repo) and from the reference photos in
// research/CREDITS.md, unless a comment says otherwise. The room's grade (themes/interior.js) runs
// over the whole screen and takes about a third of the colour out again, so these are stronger
// than the painting's.
//
// Two layers, as in themes/interior.js:
//   1. Swatches: every colour once, grouped by what it is (earth, plants, wood, paint...).
//   2. The theme: what each object is made of, pointing at the swatches.
// Hex colours are sRGB vertex or texture colours; arrays of three numbers are linear (0-1).
//
// The painted textures' marks (clouds, mud, turf) sit with their material, as in
// themes/interior.js: sizes in texture pixels, opacities 0-1, a plain number is fixed and a pair
// [from, by] is random, from `from` up to `from + by`.

import { LUMA } from '../../../utils/three.js';
import { sceneOptions } from '../../../utils/urlOptions.js';

// --- 1. Swatches and marks ----------------------------------------------------------------------

const AIR = {
  // Daylight: the colour in the windows, the haze, the sky's horizon and the river's reflection
  // of the sky. Pale, a little green from the garden (R2).
  daylight: '#f4faea',
};

const SKY = {
  // watercolour (R4, pass e6): a cerulean wash, paler low down, with layered cumulus. R4's own
  // samples (pixels off the painting, not real data): blue high #7ab3d8, low #a8d6e5; cloud
  // tops #f9f4e8, body #dfddd3, shade #d0cec5, pools #c4c3ba, darkest #aea89b. The values below
  // are those pushed through the room's grade backwards (it warms, flattens and greys), then
  // tuned in the window shot until the capture matches the samples.
  watercolour: {
    gradient: [[0, '#2a86e8'], [0.55, '#3c9eee'], [0.9, '#7cc8f0']], // [height, colour] from the top; the haze below
    washLight: '#8ccaf4', // the wash's paler strokes and the blooms' middles
    washDeep: '#1e74d8', // and its deeper strokes
    lit: '#fffefb', // bare paper: the clouds' lit tops (a little cool, against the grade's warmth)
    body: '#ecf3ff', // the warm light grey of a cloud's body
    shade: '#b8c4f2', // the cool grey-blue underside
    pool: '#9098d0', // where the grey wash pooled, and its dried edge
  },
  // soft (R2): pale blue with single puffs (the painter's other option; not used in the current shot).
  soft: {
    gradient: [[0, '#a9c8e4'], [0.5, '#d6e6ee'], [0.8, '#eaf2ee']],
    cloudBase: '#bec0d6', // faint lilac bases
    cloudLit: '#fffdf4', // white tops
  },
  // The clouds' marks (paintSoftSky), on a 2048 x 1024 sky; heights are px above the horizon.
  cloudMarks: {
    // watercolour (R4, pass e6). Heights are px above the horizon (the sky is 2048 px round, so
    // 5.7 px a degree); sizes of a mass are scaled by its perspective (tan of its height, of
    // that at `rows.ref`), so masses shrink and crowd towards the horizon. Design choices, tuned
    // in the window shot against R4's cloud cover (pass e6 in research/INTERIOR-NOTES.md).
    watercolour: {
      wash: { strokes: 70, length: [120, 260], thick: [10, 26], opacity: [0.08, 0.12], blooms: 7, bloom: [26, 40] }, // the uneven blue
      // keep: the share of masses painted, [base, + per unit of scale]; widthMax: the largest scale a mass's width and gaps take; jitter: px up or down, at scale 1; a gap below 0 overlaps
      rows: { count: 9, from: 12, to: 270, bias: 1.15, ref: 80, width: [280, 240], gap: [-130, 90], widthMax: 1.5, scaleMin: 0.35, keep: [0.35, 0.7], jitter: 30 },
      // lobes along the top: px of mass per lobe (at scale 1); small: share of small scraps; aspect: a lobe's width and height (of its size); rough: how far its outline wanders
      mass: { tall: [0.14, 0.1], spacing: 18, size: [9, 16], lift: [0.4, 0.6], small: 0.3, aspect: [1.35, 0.85], rough: 0.16 },
      // body: the warm grey's strength; opacity: each lobe's grey-blue shade; crisp: share of washes left with a dried edge; under: the broad wash low on the mass; fade: px (at scale 1) the base fades over
      shade: { body: 0.7, opacity: 0.55, crisp: 0.35, under: 0.35, fade: 7 },
      lit: { opacity: 1, cap: 0.65 }, // the paper-white silhouette; cap: how far down a lobe (of its size) its grey starts
      pool: { perMass: [1, 2], size: [0.05, 0.05], opacity: 0.35 }, // pooled grey: small crisp shapes with a dried rim
      dry: { chance: 0.3, strokes: [3, 4], opacity: 0.35 }, // broken dry-brush strokes off a mass's end
      streaks: { count: 22, height: [4, 26], length: [40, 120], thick: [2, 4], opacity: [0.5, 0.35] }, // thin flat clouds low down
      grain: { count: 9000, opacity: 0.05, granules: 0.35 }, // paper grain over the sky; granules: density in the greys, per 100 px²
    },
    soft: {
      clouds: { count: 26, height: [36, 190], width: [70, 150], puffs: 9, size: [0.16, 0.1] }, // single puffs
      base: { opacity: 0.07 },
      lit: { opacity: 0.6 },
    },
  },
};

const WATER = {
  river: '#cf9a5c', // the body colour seen into the water
  film: '#f4d8a2', // the thin silt film on top
  foam: '#f6f2e6', // the white shapes, the foam at the banks and piers and the splashes (Wind Waker's white, a touch warm)
  // the floating water hyacinth (hyacinth.js): glossy leaves in two greens and the pale lilac flower
  hyacinth: { leaf: ['#3f7a34', '#5f9a3e'], flower: '#b9a6e6', heart: '#e8d25a' },
};

const EARTH = {
  // far bank
  path: '#a8905a',
};

const PLANT = {
  // far bank grass, from the street up (rough: also our side's grass, waterfront.js)
  rough: '#74903a',
  verge: '#7c9434',
  lawnFoot: '#839a36',
  lawn: '#9aa62f',
  terrace: '#93a03a',
  meadow: '#6b822d',
  meadowFar: '#74883a',
  tick: '#7c9030',
  // the bush at the water: grass blades and fern
  blades: ['#7aa63e', '#94b84e', '#5e8a36', '#a8c060'],
  straw: '#c2b06a',
  seedHead: '#a89058', // the grasses' seed heads (design choice; R3 shows none this small)
  fern: '#5c9638',
  fernLight: '#84b44a',
  // the far bank as grass fur (?flora=stylised, grass.js and fur.js): dark greens like the trees' leaves
  furGround: { path: '#3b5a2a', verge: '#3a5929', lawnFoot: '#3d5e2b', lawn: '#3f612c', terrace: '#3a5a2a', meadow: '#365427', meadowFar: '#334f26' },
  furShort: ['#2c4a24', '#355a28', '#3b6229', '#2a4621'],
  furTall: ['#4c7a33', '#5d8a3a', '#46702f'],
};

const WOOD = {
  deck: '#6b5440', // boat decks
};

// Boat paint, chosen from the photos: each river taxi is painted its own bright colours.
const PAINT = {
  red: { // B1 ("Kuching river taxi 03"): red hull and cabin, black bottom, dark rub rail, white roof,
    // pale green ceiling, orange roof edges
    bottom: '#1c1a1a', stripe: '#3a2a26', hull: '#c42a1e', cabin: '#c42a1e', frame: '#e07a1f',
    roof: '#f2efe8', roofUnder: '#a9c9b4', fascia: '#e07a1f', hatch: '#f6f4ee', hatchEdge: '#e07a1f',
  },
  orange: { // B3 ("Kuching river taxi 02"): teal bottom, yellow stripe, orange cabin, blue roof, yellow edge
    bottom: '#1e9a95', stripe: '#f0c419', hull: '#e5671c', cabin: '#e5671c', frame: '#d4561a',
    roof: '#2f5fa8', roofUnder: '#8a7a66', fascia: '#f0c419', hatch: '#e9eef0', hatchEdge: '#2f9a4a',
  },
  green: { // B2, B4 ("Kuching river taxi 01", "boatman"): green hull, white roof, red roof patch
    bottom: '#1d3b2c', stripe: '#e8e4da', hull: '#2e8a4e', cabin: '#2e8a4e', frame: '#f1ede4',
    roof: '#efece4', roofUnder: '#9a958a', fascia: '#d23b2a', hatch: '#d23b2a', hatchEdge: '#efece4',
  },
};

// The Kuching Waterfront's street and railing (pass e11): pixel samples from the user's photos U1
// and U3 in sun (not data), then tuned in the window shot.
const STREET = {
  brick: '#86705c', // the small dark bricks (warmer since the e11 gate: they read grey in the window)
  brickDark: '#685444',
  joint: '#463e36',
  swirl: '#a6906f', // the paler bricks of the swirls
  swirlLight: '#b49e7c',
  kerb: '#b49e78', // the concrete strip at the edge
  edge: '#9a8f7a', // the concrete edge face down to the water
  iron: '#1c1a1a', // the cast-iron railing
  wood: '#8a5c38', // the benches' slats (waterfront plan, 2026-12-03: a design choice; the real ones are wooden)
  steps: '#c2b494', // the concrete steps down the bank (design choice, a little paler than the kerb)
  stepCheek: '#e6ddc9', // the steps' plastered side walls, pale like the house's trim (design choice)
};

const GLASS = { cabin: '#1f2326' };
const SHADE = { cabin: '#2a2220' }; // the dark inside of a boat's cabin

// Pass e16: three stylized looks for the Assembly, picked with ?asm=c|d|cd for a side-by-side
// comparison. C after Annie Xiao's Ghibli-style house (80.lv): a
// watercolour wash, light and shadow painted in, saturation pushed. D after Abhishek Maity's
// hand-painted warm environment (80.lv): brush dabs, lighter soft edges, warm light. CD: both at
// about half. Technique only; nothing copied (research/CREDITS.md).
export const ASSEMBLY_STYLES = ['c', 'd', 'cd'];
// D is the default since pass e16b (the user picked it); ?asm=none gives the plain e15c paint.
export const ASSEMBLY_STYLE = (() => {
  const asked = sceneOptions().get('asm');
  if (asked === 'none') return null;
  return ASSEMBLY_STYLES.includes(asked) ? asked : 'd';
})();
/** A linear colour with its saturation scaled by k round its own luminance, kept in 0..1. */
const saturate = (rgb, k) => {
  const l = rgb.reduce((a, v, i) => a + v * LUMA[i], 0);
  return rgb.map((v) => Math.min(1, Math.max(0, l + (v - l) * k)));
};
const tint = (rgb, t) => rgb.map((v, i) => Math.min(1, v * t[i]));
/** The Assembly's colours in a style: C saturates, D warms the shade colours (estimated, tuned by eye). */
function styled(base, style) {
  if (!style) return base;
  const sat = { c: 1.2, d: 1, cd: 1.1 }[style];
  const warm = { c: [1, 1, 1], d: [1.08, 1, 0.84], cd: [1.04, 1, 0.92] }[style];
  const out = {};
  for (const [k, v] of Object.entries(base)) {
    let c = k === 'glassTint' ? v : saturate(v, sat);
    if (/Shade$|Edge$|soffit/.test(k)) c = tint(c, warm);
    out[k] = c;
  }
  return out;
}

const BUILT = {
  riverWall: '#efe7d1', // the far bank's wall
  // The State Legislative Assembly building (linear).
  assembly: {
    gold: [1.0, 0.72, 0.05], // brighter, more yellow (pass e15b, the user: the roof grey, more yellow-gold; was 0.92, 0.63, 0.08)
    goldShade: [0.8, 0.53, 0.02], // every other roof facet: the ink pass draws the folds (pass e15b; was 0.66, 0.41, 0.04)
    band: [0.95, 0.8, 0.4], // the neck's light bands, pale gold (pass e15b; was 0.86, 0.8, 0.62)
    rim: [0.78, 0.5, 0.04], // the zigzag rim at the eave: gold, not grey (pass e15b; e15 0.62, 0.49, 0.29; was 0.74, 0.74, 0.75)
    rimShade: [0.58, 0.35, 0.03], // (pass e15b; e15 0.46, 0.35, 0.19; was 0.6, 0.6, 0.62)
    bowl: [0.12, 0.08, 0.03], // the roof's underside: dark, so the gold struts over it read as in the photos (pass e15c; e15b was gold 0.6, 0.38, 0.02; before that 0.17, 0.11, 0.07)
    bowlShade: [0.17, 0.11, 0.04], // (pass e15c; e15b 0.76, 0.5, 0.03; before that 0.25, 0.17, 0.1)
    cone: [0.62, 0.43, 0.08], // the ribbed cone: gold like the roof, as in the photo (pass e15b; e15 dark bronze; was grey 0.3, 0.29, 0.3)
    coneShade: [0.78, 0.55, 0.1], // (pass e15b; was 0.42, 0.4, 0.4)
    bronze: [0.78, 0.56, 0.28], // the side kiosks' spires
    // Pass e15 (the user: too grey, more contrast). The creams are authored lower so the sunlit
    // faces stop running up to near white in the tone map, and the shaded parts darker so they
    // stay dark through the haze. Tuned in the window shot against the photo (Fabio Achilli,
    // Flickr, CC BY 2.0; research/CREDITS.md).
    white: [0.7, 0.54, 0.28], // warm cream, after the photo's columns (pass e15; the user wanted only the roof gold in e15b; was 0.93, 0.94, 0.96)
    brim: [0.68, 0.53, 0.29], // the same cream as the columns (pass e15; was 0.85, 0.86, 0.88)
    brimEdge: [0.42, 0.31, 0.18], // darker than the columns, so they read against it (pass e15; was 0.72, 0.73, 0.76)
    soffit: [0.13, 0.085, 0.045], // the brim's shaded underside (pass e15; was 0.52, 0.48, 0.43)
    glassTint: [1, 1, 1], // the glazing's colour is its painted map (textures.assembly); white here
    floor: [0.62, 0.27, 0.13], // the salmon floor bands across the façade behind the arcade (photo; was 0.24, 0.17, 0.13)
    stone: [0.68, 0.54, 0.31], // the podium, cream like the columns (pass e15; was 0.86, 0.87, 0.89)
  },
  kioskGold: [1.0, 0.72, 0.05], // the small kiosks' roofs: the main roof's gold (pass e15c, the user; was a paler 1.0, 0.8, 0.42) (linear)
  kioskGoldShade: [0.8, 0.53, 0.02], // (pass e15c; was 0.88, 0.66, 0.3)
  // The Darul Hana Bridge (linear): white, as the user asked (2026-11-26, from test renders); the
  // platforms' roofs take the Assembly's gold (riverside/bridge.js).
  bridge: { body: [0.93, 0.91, 0.86], walk: [0.79, 0.74, 0.64], tower: [0.97, 0.96, 0.93], pier: [0.69, 0.65, 0.58], cable: [0.62, 0.61, 0.58] }, // cable: lighter, no ink of its own (look pass)
};

// --- 2. The theme -----------------------------------------------------------------------------------

export const OUTSIDE_THEME = {
  air: {
    daylight: AIR.daylight,
    haze: { near: -100, far: 2600 }, // metres: clear air (R3; pass e8: 1500 lifted the buildings' darks, see notes)
    // The room is exposed for shade, so sunlit paint outside would burn out to white. The outdoor
    // paint is keyed down by this much instead, as a painter would, so it keeps its colour.
    key: 0.3,
    skyKey: 0.3, // the sky likewise, so its blue survives an exposure set for the shaded room
  },

  // paintSoftSky; its horizon is air.daylight. style picks one of the two looks below.
  sky: {
    style: 'watercolour',
    // The sky's own seed, added to ?seed (a per-job seed, like Blender's Random Seed field), so the
    // sky can be picked without moving the banks, trees or room. 1 = the take picked from the e6 gate.
    seed: 1,
    gain: 1.3, // the dome's brightness on top of air.skyKey: R4's blue and paper white come through the room's grade (pass e6)
    watercolour: { colours: SKY.watercolour, pattern: SKY.cloudMarks.watercolour },
    soft: { colours: SKY.soft, pattern: SKY.cloudMarks.soft },
  },

  // water.js. silt: how much of its hue the reflection loses; filmAmount: how much the silt film
  // tints it. Both were 0.7 and 1 (R3's khaki river) until pass e10, when the user asked for the
  // sky to show in the river.
  // gain scales the Fresnel term (1 = physical; was 1.2) and bodyLight the lit body (was 1): the
  // silty body had been brighter than the sky it reflects, so the sky never showed (pass e10).
  // 2026-12-03 (the user: the river needs more aesthetic): less glassy and more Sarawak River: the body
  // shows more (gain 2.2 -> 1.6), the reflections take more of the silt's tea colour (silt 0.1 -> 0.3,
  // filmAmount 0.25 -> 0.5) and wobble more (chop); painted streaks along the current and sun glints
  // (water.js `streak`, `glint`). Paint controls judged in the window shot, not measurements.
  // 2026-12-03, later (the user: Suzume and Ghibli water, "some of Wind Waker's shapes, but not so
  // much, we still want reflections from the sky", splashes at the bridge's piers): sharper mirror
  // (chop 0.7 -> 0.45); lighter shallows in soft painted bands with a faint net of light (`shallow`,
  // `caustic`); sparse white outline shapes drifting with the current (`shapes`); foam along both
  // banks (`bankFoam`) and round the piers, with rings and a wake (`pierFoam`). Paint controls.
  hyacinth: WATER.hyacinth,
  water: { body: WATER.river, film: WATER.film, foam: WATER.foam, silt: 0.3, filmAmount: 0.5, gain: 1.6, bodyLight: 0.45, chop: 0.45, streak: 0.14, glint: 0.9, shallow: 0.35, caustic: 0.12, shapes: 0.5, bankFoam: 0.7, pierFoam: 0.9, paint: 1 }, // paint: painted reflections (water.js; later the same day)

  // The far bank (banks.js), as vertex colours.
  farBank: {
    path: EARTH.path,
    verge: PLANT.verge,
    lawnFoot: PLANT.lawnFoot,
    lawn: PLANT.lawn,
    terrace: PLANT.terrace,
    meadow: PLANT.meadow,
    meadowFar: PLANT.meadowFar,
    wall: BUILT.riverWall,
    tick: PLANT.tick,
  },

  // The Assembly's river front (forecourt.js), as vertex colours. Read off the photo (Horatio Wong,
  // CC BY-SA 4.0; backlit, so tuned by eye in the window shot): a dark slate cascade with pale arch
  // lines, white planters and plinth, pink flowers, the name in dark red. Flags: a design choice.
  forecourt: {
    cascade: '#5c6474',
    cascadeRiser: '#4a5262',
    pattern: '#d9dde0',
    patternShade: '#b4bac0',
    white: '#f2eee4',
    whiteShade: '#d6d0c2',
    whiteStep: '#e2ddd0',
    flowers: '#e0788c',
    flowersDeep: '#c85a6e',
    leaves: '#5a7a48',
    lattice: '#a8aaa6',
    sign: '#8a3030',
    pole: '#8a8c8a',
    flagRed: '#c83a30',
    flagWhite: '#f4f0e8',
    flagYellow: '#f0c83a',
  },

  // The Kuching Waterfront below the window (waterfront.js; pass e11): vertex colours; the street's
  // tint is white, its colour is the texture's (textures.paving).
  waterfront: {
    paint: { kerb: STREET.kerb, edge: STREET.edge, iron: STREET.iron, wood: STREET.wood, steps: STREET.steps, stepCheek: STREET.stepCheek, grass: PLANT.rough, pavingTint: '#ffffff' },
  },

  // Painted textures (paint.js).
  textures: {
    // The street (paint.js paintPaving): one tile of `tile` metres at `perMetre` px. Sizes are
    // estimates from the user's photos (bricks about 0.1 x 0.2 m; swirl bands about 0.3 m wide).
    paving: {
      colours: { brick: STREET.brick, brickDark: STREET.brickDark, joint: STREET.joint, swirl: STREET.swirl, swirlLight: STREET.swirlLight },
      pattern: {
        tile: 4,
        perMetre: 192,
        brick: { unit: 0.2, joint: 0.012 }, // a unit is two bricks side by side
        swirl: {
          band: 0.2, // m: about two rows of the small bricks (U3)
          // at: the centre, of the tile; inner, outer: radii (m); turns; dir: 1 or -1; phase (rad); tail (m)
          curls: [
            { at: [0.28, 0.3], inner: 0.15, outer: 0.85, turns: 1.6, dir: 1, phase: 0.4, tail: 0.9 },
            { at: [0.74, 0.76], inner: 0.12, outer: 0.7, turns: 1.4, dir: -1, phase: 2.2, tail: 0.8 },
          ],
        },
      },
    },
    // The Assembly building (paint.js paintAssembly; pass e15): one canvas, two halves. Left: one
    // bay of the glazing behind the arcade (a 90th of the ring, about 3.7 m wide, one floor about
    // 7.8 m high), in its own colours, after the photo's dark brown glass. Right: weathering for the
    // cream concrete, near white so the vertex colour keeps the hue. Sizes are estimates; at 254 m
    // a bay is about 13 px wide in the window shot, so only the mullions and transoms are drawn.
    assembly: {
      colours: { glassTop: '#3c3329', glassBottom: '#1f1810', pane: '#2e261d', frame: '#8c7a5c', stain: '#7a5a28', grime: '#5a4020' },
      pattern: {
        size: 256, // px, each half 256 x 256
        mullions: 3, // per bay (the bay's edges and two between)
        transoms: [0.34, 0.68], // heights, of the floor
        frame: 0.035, // line width, of the bay
        streaks: 26, // vertical rain streaks per tile
        streakAlpha: [0.03, 0.08], // pass e15b: lighter and warm, so the gold is not greyed (was 0.05 + up to 0.12)
        grime: 0.12, // the dirty band at the foot of a face, of its height
        joints: 4, // faint horizontal formwork joints
      },
    },
    // Pass e16 (?asm=c|d|cd): the stylized brushwork (paint.js paintStylized), laid on the gold's
    // own map and over both halves of the Assembly's map. Near white with room above it: `base` is
    // the paper (sRGB 0-255) and the material is brightened by its inverse, so light strokes show.
    // Sizes in px of a 256 px tile (one roof facet or one quad). All values estimated.
    assemblyStyle: {
      size: 256,
      base: 214,
      colours: { light: '#fff6dc', dark: '#6b4a24', wash: '#8a6232' },
      c: { blots: 18, blotAlpha: [0.1, 0.12], strokes: { count: 8, length: [90, 80], width: [8, 8], opacity: [0.06, 0.08], angle: 0, turn: 0.15, darkShare: 0.4 } },
      d: { dabs: { count: 220, length: [14, 18], width: [4, 5], opacity: [0.1, 0.12], angle: 0.35, turn: 0.45, darkShare: 0.45 }, warm: 0.1 },
      // C's light painted in: vertex colours scaled from the building's foot to its top (riverside/index.js)
      light: { c: [0.78, 1.12], d: [1, 1], cd: [0.88, 1.06] },
    },
  },

  // River taxis (boats.js): each scheme is one boat's paint. No people aboard (pass e9).
  boats: {
    schemes: { red: PAINT.red, orange: PAINT.orange, green: PAINT.green },
    // Shared by every boat.
    shade: { inside: SHADE.cabin, glass: GLASS.cabin, deck: WOOD.deck },
  },

  // The State Legislative Assembly building (assembly.js), linear.
  assembly: styled(BUILT.assembly, ASSEMBLY_STYLE),
  kiosk: styled({ gold: BUILT.kioskGold, goldShade: BUILT.kioskGoldShade }, ASSEMBLY_STYLE),

  bridge: BUILT.bridge, // bridge.js, linear
  // The banners hung along the bridge's railings (bridge.js flagGeometry; the user's photos show a
  // row of small Sarawak flags there): top to bottom stripes [colour, share of the height], after the
  // state flag's yellow, red and black (the black kept thin, as on the flag).
  bridgeFlags: [['#f2c21b', 0.45], ['#c8241c', 0.37], ['#1e1a18', 0.18]],

  // The far bank's grass fur (?flora=stylised): the ground under it (grass.js) and its blades (fur.js).
  fur: { ground: PLANT.furGround, short: PLANT.furShort, tall: PLANT.furTall },

  // The outside's own grade, after the tone map (post/watercolour.js FINISH_SHADER), on the
  // outside's pixels while the colour mix is on (scene/mix.js). The room keeps its own
  // (themes/interior.js grade), which is warm (cream paper, brown blacks) and takes 38% of the
  // colour out; the outside's whites lean a little blue, its blacks are a cool dark, and it keeps
  // nearly all its colour (the user, 2026-12-03: less yellow, more blueish, never bleach; each
  // category its own grade). Design choices.
  grade: {
    blackLift: '#16191f',
    paper: '#f4f8ff',
    saturation: 0.95,
    contrast: 1.08, // as the room's
    midLift: 0.86, // as the room's
    blueKeep: 0, // the room's grade needed it to keep the sky blue; this one does not grey it
  },
};
