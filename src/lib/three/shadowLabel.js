// How a part casts shadows, said by the part's maker (the room, the fabrics, a plant), not set by
// hand where it is placed: like the wind's labels (windLabel.js). A label sits on an object (a
// mesh, or a group for every mesh under it that has none of its own):
// object.userData.shadow = { lights, cutout }. The shadows (scene/stage/shadows.js) read only the
// labels: they make each part cast for those lights, give its shadow the part's own shape (a
// cut-out texture, a card plant's own shader) and the wind's move (from its wind label), and
// redraw a light's shadows when something it lights moves.

/**
 * The lights that cast shadows (scene/stage/lights.js): sun, the sun through the back windows;
 * sky, the sky through them (the furniture only: one direction cannot go round the window wall
 * the way the whole sky does); side, the sky through the side window.
 */
export const SHADOW_LIGHTS = ['sun', 'sky', 'side'];

/**
 * Labels `object` (a mesh or a group) as casting the shadows of `lights` (SHADOW_LIGHTS; [] for
 * none). `cutout`: a texture whose alpha below a half is a hole in the shadow (the lattice). A
 * part with its own shader (a plant's leaf cards) keeps its shape without one. Returns `object`.
 */
export function labelShadow(object, { lights = ['sun'], cutout = null } = {}) {
  for (const l of lights) if (!SHADOW_LIGHTS.includes(l)) throw new Error(`labelShadow: unknown light ${l}`);
  object.userData.shadow = { lights: [...lights], cutout };
  return object;
}

/** The label that holds for `object`: its own, or the nearest one above it; or null. */
export function shadowLabelOf(object) {
  for (let o = object; o; o = o.parent) if (o.userData?.shadow) return o.userData.shadow;
  return null;
}
