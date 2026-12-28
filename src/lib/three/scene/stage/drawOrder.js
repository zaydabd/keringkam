// The order the solid things of a frame are drawn in: whole ones first, then the cut-outs (the leaves,
// whose shaders throw pixels away). A phone's graphics chip works out what is hidden before it paints,
// but it has to paint a cut-out to know what is left of it: with the walls and trunks already
// down, what they hide of the leaves is never painted. See-through things come after both, as three.js
// has it.

const known = new WeakMap(); // material -> whether it is a cut-out

/** Whether `material` throws pixels away. */
export function isCutOut(material) {
  if (!known.has(material))
    known.set(
      material,
      material.alphaTest > 0 || material.alphaHash || /\bdiscard\b/.test(material.fragmentShader ?? ''),
    );
  return known.get(material);
}

/** For renderer.setOpaqueSort: three.js's own order (painterSortStable), but for the cut-outs last. */
export const solidFirst = (a, b) =>
  a.groupOrder - b.groupOrder ||
  a.renderOrder - b.renderOrder ||
  isCutOut(a.material) - isCutOut(b.material) ||
  a.material.id - b.material.id ||
  a.materialVariant - b.materialVariant ||
  a.z - b.z ||
  a.id - b.id;
