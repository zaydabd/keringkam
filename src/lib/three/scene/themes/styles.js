// Four more styles of the same room (the user, 2026-12-23: new styles, with the themes there were
// kept): oil paint, anime, block print and pencil. Each is the original with its watercolour wash
// and its ink changed; the medium itself is post/restyle.js, which repaints the finished picture.

import { INTERIOR_THEME as ORIGINAL } from './interior.js';

const DRY = { washVariation: 0, granulation: 0, edgeDarkening: 0, bleed: 0, shadowTintAmount: 0 };
/** The wood's grain thinned to a few marks, for the styles made of flat shapes. */
const FEWER = { blots: 0, streaks: 0.08, lines: 0.3, sheen: 0.1 };
const plain = (board) => ({
  ...board,
  pattern: Object.fromEntries(
    Object.entries(board.pattern)
      .filter(([k]) => k !== 'weathering')
      .map(([k, m]) => [k, k in FEWER ? { ...m, count: Math.round(m.count * FEWER[k]) } : m]),
  ),
});
const textures = {
  ...ORIGINAL.textures,
  planks: Object.fromEntries(Object.entries(ORIGINAL.textures.planks).map(([k, b]) => [k, plain(b)])),
};

/** The original with its paint and ink changed. */
const like = ({ paint = DRY, ink, ...rest }) => ({
  ...ORIGINAL,
  ...rest,
  paint: { ...ORIGINAL.paint, ...paint },
  ink: { ...ORIGINAL.ink, ...ink },
});

export const OIL = like({ ink: { strength: 0.35, seams: 0.6 } }); // paint has edges, not lines
export const ANIME = like({ textures, ink: { strength: 1, split: 0, wobble: 0.3, pressure: 0.15, inkShade: 0.12 } }); // clean, even lines
export const PRINT = like({ textures, ink: { strength: 1, split: 0, wobble: 1.4, inkShade: 0.1, lineWidth: 1.5 } }); // cut lines
export const PENCIL = like({ ink: { strength: 1, split: 0, inkShade: 0.15 } });
/** For the looks that make the room of something else (post/craftLooks.js): no lines of ink, plain boards. */
export const CRAFT = like({ textures, ink: { strength: 0.3, split: 0 } });
