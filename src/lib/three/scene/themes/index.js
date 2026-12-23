// The themes the scene can be shown in, and the one it starts in: ?theme=<name>. Switching
// repaints the wood and swaps the ink, the wash and the shader while the page runs
// (scene/index.js setTheme); only the clay theme, which changes every material, loads the page again.
// Every module imports its theme from here, never from a theme file, so all of them follow the
// pick. To add a theme: make its interior and outside files (copies of interior.js and outside.js
// to start from), and list it in THEMES.

import { INTERIOR_THEME as ORIGINAL_INTERIOR } from './interior.js';
import { INTERIOR_THEME as DETAILED_INTERIOR } from './interiorDetailed.js';
import { OUTSIDE_THEME as ORIGINAL_OUTSIDE } from './outside.js';
import { OIL, ANIME, PRINT, PENCIL, CRAFT } from './styles.js';
import { CLAY } from './clay.js';
import { sceneOptions } from '../../../utils/urlOptions.js';

/**
 * Each theme: its name in the picker, the room's look, the view outside's look, and `clay` (null,
 * or the clay render's settings: the look switched off, see clay.js).
 */
export const THEMES = {
  original: { label: 'Original', interior: ORIGINAL_INTERIOR, outside: ORIGINAL_OUTSIDE, clay: null },
  detailed: { label: 'Watercolour detail', interior: DETAILED_INTERIOR, outside: ORIGINAL_OUTSIDE, clay: null },
  // The same room in another medium (styles.js); `style` names its shader (post/restyle.js).
  oil: { label: 'Oil painting', interior: OIL, outside: ORIGINAL_OUTSIDE, clay: null, style: 'oil' },
  anime: { label: 'Anime', interior: ANIME, outside: ORIGINAL_OUTSIDE, clay: null, style: 'anime' },
  print: { label: 'Block print', interior: PRINT, outside: ORIGINAL_OUTSIDE, clay: null, style: 'print' },
  pencil: { label: 'Pencil sketch', interior: PENCIL, outside: ORIGINAL_OUTSIDE, clay: null, style: 'pencil' },
  songket: { label: 'Songket (woven gold)', interior: CRAFT, outside: ORIGINAL_OUTSIDE, clay: null, style: 'songket' },
  beads: { label: 'Beadwork', interior: CRAFT, outside: ORIGINAL_OUTSIDE, clay: null, style: 'beads' },
  wayang: {
    label: 'Wayang kulit (shadow play)',
    interior: CRAFT,
    outside: ORIGINAL_OUTSIDE,
    clay: null,
    style: 'wayang',
  },
  glass: { label: 'Stained glass', interior: CRAFT, outside: ORIGINAL_OUTSIDE, clay: null, style: 'glass' },
  paper: { label: 'Cut paper', interior: CRAFT, outside: ORIGINAL_OUTSIDE, clay: null, style: 'paper' },
  clay: { label: 'Clay (blank)', interior: ORIGINAL_INTERIOR, outside: ORIGINAL_OUTSIDE, clay: CLAY },
};

export const DEFAULT_THEME = 'original';

/** Whether the page can go from theme `from` to theme `to` without loading again. */
export const switchesLive = (from, to) => !THEMES[from].clay && !THEMES[to].clay;

const ALIASES = { off: 'clay' }; // ?theme=off, the earlier "Theme off" links

/** The theme a URL's query string asks for: a name in THEMES (or an alias), else the default. */
export function themeFromSearch(search) {
  const asked = new URLSearchParams(search).get('theme');
  const name = ALIASES[asked] ?? asked;
  return Object.hasOwn(THEMES, name) ? name : DEFAULT_THEME;
}

// Picked once, when the page loads (no window under Node: tools that import the scene modules
// get the default).
export const THEME_NAME = themeFromSearch(sceneOptions().toString());

const active = THEMES[THEME_NAME];
export const INTERIOR_THEME = active.interior;
export const OUTSIDE_THEME = active.outside;
export const CLAY_LOOK = active.clay;
/** The shader that repaints the finished picture (post/restyle.js), or null. */
export const STYLE = active.style ?? null;
