// How a part moves in the wind, said by the part's maker (a plant, the curtains, the flags, the
// fabrics), not guessed by the wind (scene/wind/). A label sits on a material:
// material.userData.wind = { kind, ...own }. `kind` picks how it moves and its default numbers
// (scene/wind/settings.js WIND_LOOK); `own` are the maker's own numbers, which win over the
// defaults, and the measurements the wind needs (a curtain's rod, a flag's size).

/**
 * The kinds. tree, shrub, palm: whole plants that bend from their base (their wood); treeLeaf,
 * shrubLeaf: leaf cards on them that also turn; palmLeaf: palm fronds that shiver; crown: far
 * crown blobs; vine, vineLeaf: hanging vines and their leaves; grass: the far bank's blades;
 * curtain, valance, cloth, flag, banner: cloth; still: left still on purpose (pots, planters).
 * A plant's parts in the room move as the room's plants (WIND_LOOK.room), whatever their kind.
 */
export const WIND_KINDS = [
  'tree',
  'treeLeaf',
  'crown',
  'shrub',
  'shrubLeaf',
  'palmLeaf',
  'vine',
  'vineLeaf',
  'curtain',
  'grass',
  'palm',
  'valance',
  'cloth',
  'flag',
  'banner',
  'still',
];

/** Labels `material` with how it moves (`kind`, WIND_KINDS) and the maker's own numbers. Returns it. */
export function labelWind(material, kind, own = {}) {
  if (!WIND_KINDS.includes(kind)) throw new Error(`labelWind: unknown kind ${kind}`);
  material.userData.wind = { kind, ...own };
  return material;
}

/** A material's wind label ({ kind, ...own }), or null. */
export const windLabelOf = (material) => material?.userData?.wind ?? null;
