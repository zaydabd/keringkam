// The Effects panel's settings (components/interior/EffectsPanel.svelte): the river in the room
// (scene/flood/), the shader of the theme showing (post/restyle.js), the ink and wash every theme has,
// and the room's light (effects/roomLight.js, house/floorMirror.js). The user, 2026-12-23: "for this
// we need a ui to change things". Every one changes while the page runs; all are kept in this browser.
// Each slider is [start, min, max]; 1 is the look as designed unless it says otherwise.

const STORE = 'keringkam.effects';
const VERSION = 1;

const percent = (v) => `${Math.round(v * 100)}%`;
const times = (v) => (v === 1 ? 'As designed.' : v === 0 ? 'None.' : `${v.toFixed(2).replace(/0$/, '')} times.`);
const slider = (label, [start, min, max], note = times, step = 0.05) => ({ label, start, min, max, step, note });
const toggle = (label, note, start = true) => ({ label, start, note });

/** What the water looks like: how much of each colour it takes away in a metre, and what it shines back (linear). */
export const WATER_COLOURS = {
  jade: { label: 'Jade', chip: '#3f9c8c', loss: [0.2, 0.068, 0.064], glow: [0.022, 0.17, 0.165] },
  river: { label: 'Muddy river', chip: '#a8763e', loss: [0.11, 0.19, 0.36], glow: [0.2, 0.118, 0.045] },
  clear: { label: 'Clear', chip: '#b7dfe3', loss: [0.1, 0.03, 0.022], glow: [0.012, 0.058, 0.07] },
  sea: { label: 'Deep sea', chip: '#1f4f9c', loss: [0.3, 0.11, 0.045], glow: [0.008, 0.062, 0.2] },
  peat: { label: 'Peat swamp', chip: '#4f2a14', loss: [0.13, 0.27, 0.5], glow: [0.09, 0.036, 0.01] },
  bandung: { label: 'Sirap bandung', chip: '#e58aa2', loss: [0.05, 0.2, 0.13], glow: [0.27, 0.095, 0.14] },
};

const heightNote = (m) =>
  `${m.toFixed(2)} m: ${m < 0.2 ? 'round your ankles' : m < 0.5 ? 'up to the seats' : m < 0.9 ? 'over the tables' : m < 1.5 ? 'over your head' : 'to the top of the windows'}.`;

export const FLOOD_SET = {
  height: slider('Height', [2.28, 0.06, 2.28], heightNote, 0.02), // m over the floor (flood/settings.js FLOOD.way's end)
  fill: slider('Time to fill', [24, 6, 60], (s) => `${s} seconds to the top.`, 1), // s
  murk: slider('Murkiness', [1, 0.2, 3]),
  waves: slider('Waves', [1, 0, 3]),
  pace: slider('Water speed', [1, 0.1, 1.5], (v) => (v < 0.5 ? `${percent(v)}, slow motion.` : `${percent(v)}.`)),
  dance: slider('Dancing light', [1, 0, 2]),
  foam: slider('Foam and spray', [1, 0, 1.6]),
  fish: slider(
    'Fish',
    [1, 0, 3],
    (v) => (v ? `${Math.round(6 * v)} big, ${Math.round(48 * v)} small.` : 'None.'),
    0.25,
  ),
  float: slider('Floating furniture', [1, 0, 1], (v) =>
    v ? `${percent(v)} of the way up.` : 'It stays on the floor.',
  ),
  crocodile: toggle('Crocodile', 'Goes by outside when the river is high.'),
  pouring: toggle('Keep it pouring', 'The river stays higher outside when you stop it below the top.'),
};

/** Every restyled theme's sliders. `cloth` starts where each style says (STYLE_SET). */
const forStyle = (cloth, own) => ({
  strength: slider('Strength', [1, 0, 1], (v) =>
    v ? `${percent(v)} of the shader over the plain room.` : 'The plain room.',
  ),
  size: slider('Size', [1, 0.5, 2.5], (v) => `${percent(v)} of the marks as designed.`),
  colour: slider('Colour', [1, 0, 2], (v) => (v ? times(v) : 'Black and white.')),
  cloth: slider("Fabrics' own photos", [cloth, 0, 1], (v) => (v ? `${percent(v)} shows through.` : 'All shader.')),
  ...own,
});
const count = (what) => (v) => `${v} ${what}.`;
/** Each style (post/restyle.js), its sliders: those after the first four are the medium's own, read in its shader by name. */
export const STYLE_SET = {
  oil: forStyle(0.35, {
    relief: slider('Paint thickness', [1, 0, 3]),
    hairs: slider('Brush hairs', [1, 0, 3]),
  }),
  anime: forStyle(0.5, {
    steps: slider('Steps of light', [5, 2, 10], count('flat tones'), 1),
    line: slider('Drawn lines', [1, 0, 2]),
    violet: slider('Violet shade', [1, 0, 2]),
  }),
  print: forStyle(0.8, {
    line: slider('Key block', [1, 0, 1], (v) => (v ? `${percent(v)}, the dark lines.` : 'No lines.')),
    wear: slider('Worn ink', [1, 0, 2]),
  }),
  pencil: forStyle(1, {
    press: slider('Pencil pressure', [1, 0.3, 1.8]),
    crayon: slider('Coloured pencil', [0, 0, 1], (v) => (v ? percent(v) : 'Grey pencil only.')),
  }),
  songket: forStyle(0, {
    gold: slider('Gold thread', [1, 0, 2]),
    sheen: slider('Shimmer', [1, 0, 2]),
  }),
  beads: forStyle(0, {
    shine: slider('Shine', [1, 0, 2.5]),
    through: slider('Light through the glass', [1, 0, 2.5]),
  }),
  wayang: forStyle(0, {
    lamp: slider('Lamp', [1, 0.4, 2]),
    flicker: slider('Flicker', [1, 0, 3]),
    dye: slider('Painted leather', [1, 0, 3]),
  }),
  glass: forStyle(0, {
    lead: slider('Lead', [1, 0, 3]),
    daylight: slider('Daylight behind it', [1, 0.4, 2]),
  }),
  paper: forStyle(0, {
    sheets: slider('Sheets', [5, 2, 10], count('tones of paper'), 1),
    lift: slider('Shadows between them', [1, 0, 2]),
  }),
};

/** The ink and the watercolour wash, on every theme. */
export const PAINT_SET = {
  lines: slider('Ink lines', [1, 0, 2], (v) => (v ? `${percent(v)}${v > 1 ? ', thicker' : ''}.` : 'None.')),
  wash: slider('Watercolour wash', [1, 0, 3]),
};

export const ROOM_SET = {
  bounce: slider('Bounced daylight', [1, 0, 2.5]),
  shine: slider('Shine on wood and glaze', [1, 0, 3]),
  gleam: slider('Sun gleam', [1, 0, 4]),
  relief: slider('Grain and weave', [1, 0, 3]),
  floor: slider('Mirror in the floor', [1, 0, 1.6]),
};

const fill = (set, from) =>
  Object.fromEntries(
    Object.entries(set).map(([k, { start, min, max }]) => {
      const v = from?.[k];
      if (typeof start === 'boolean') return [k, typeof v === 'boolean' ? v : start];
      return [k, Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : start];
    }),
  );

/** Every setting, checked, the missing ones as designed. */
export function normaliseEffects(saved) {
  const colour = saved?.flood?.colour;
  return {
    flood: { ...fill(FLOOD_SET, saved?.flood), colour: Object.hasOwn(WATER_COLOURS, colour ?? '') ? colour : 'jade' },
    styles: Object.fromEntries(
      Object.entries(STYLE_SET).map(([name, set]) => [name, fill(set, saved?.styles?.[name])]),
    ),
    paint: fill(PAINT_SET, saved?.paint),
    room: fill(ROOM_SET, saved?.room),
  };
}
const DESIGNED = normaliseEffects();

/** `effects` with one setting changed. `part`: flood, paint, room or a style's name. */
export function withEffect(effects, part, key, value) {
  const change = (was) => ({ ...was, [key]: value });
  if (part in STYLE_SET) return { ...effects, styles: { ...effects.styles, [part]: change(effects.styles[part]) } };
  return { ...effects, [part]: change(effects[part]) };
}
/** Whether a part (as withEffect) has anything moved from its design, and that part as designed. */
const partOf = (effects, part) => (part in STYLE_SET ? effects.styles[part] : effects[part]);
export const effectChanged = (effects, part) =>
  Object.entries(partOf(DESIGNED, part)).some(([k, v]) => partOf(effects, part)[k] !== v);
export const resetEffect = (effects, part) =>
  part in STYLE_SET
    ? { ...effects, styles: { ...effects.styles, [part]: { ...DESIGNED.styles[part] } } }
    : { ...effects, [part]: { ...DESIGNED[part] } };

/** The current settings with an imported file's over them. */
export const mergeEffects = (current, data) =>
  normaliseEffects({
    flood: { ...current.flood, ...data.flood },
    paint: { ...current.paint, ...data.paint },
    room: { ...current.room, ...data.room },
    styles: Object.fromEntries(
      Object.keys(STYLE_SET).map((name) => [name, { ...current.styles[name], ...data.styles?.[name] }]),
    ),
  });

/** What is saved: only what differs from the design, so a later design shows. */
export function changedEffects(effects) {
  const moved = (is, was) => Object.fromEntries(Object.entries(is).filter(([k, v]) => v !== was[k]));
  return {
    v: VERSION,
    flood: moved(effects.flood, DESIGNED.flood),
    paint: moved(effects.paint, DESIGNED.paint),
    room: moved(effects.room, DESIGNED.room),
    styles: Object.fromEntries(
      Object.entries(effects.styles)
        .map(([name, set]) => [name, moved(set, DESIGNED.styles[name])])
        .filter(([, set]) => Object.keys(set).length),
    ),
  };
}

export function loadEffects() {
  try {
    return normaliseEffects(JSON.parse(localStorage.getItem(STORE) ?? 'null'));
  } catch {
    return normaliseEffects(); // storage blocked or not there (tools under Node)
  }
}

export function saveEffects(effects) {
  try {
    localStorage.setItem(STORE, JSON.stringify(changedEffects(effects)));
  } catch {
    // storage blocked: they last until the page closes
  }
}
